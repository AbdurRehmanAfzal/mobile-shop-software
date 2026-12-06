"""ADR-172: the whole software's backup in the control room — the nightly files are listed and
downloadable, one can be taken now, and only the provider may do any of it."""

import datetime as dt
import os
import sqlite3

import pytest

from app.modules.admin import backups
from tests.test_plan_reminders import _admin

ADM = "/api/v1/admin"


@pytest.fixture()
def dirs(tmp_path, monkeypatch):
    night = tmp_path / "night"
    night.mkdir()
    monkeypatch.setattr("app.core.config.settings.upload_dir", str(tmp_path / "uploads"))
    monkeypatch.setattr("app.core.config.settings.backups_dir", str(night))
    return night


def _old(path, hours):
    t = (dt.datetime.now(dt.UTC) - dt.timedelta(hours=hours)).timestamp()
    os.utime(path, (t, t))


def test_nightly_files_are_listed_and_downloaded(client, owner, dirs, monkeypatch):
    admin = _admin(client, monkeypatch)
    assert owner.get(f"{ADM}/backups").status_code == 403
    assert owner.post(f"{ADM}/backups").status_code == 403

    # no backup at all: said plainly
    r = admin.get(f"{ADM}/backups").json()
    assert r["files"] == [] and r["stale"] is True and r["last_db_at"] is None
    assert r["nightly_seen"] is True

    (dirs / "db-20261205-0230.dump").write_bytes(b"PGDMP-old")
    (dirs / "uploads-20261205-0230.tgz").write_bytes(b"tar")
    (dirs / "db-20261206-0230.dump").write_bytes(b"PGDMP-new")
    (dirs / "notes.txt").write_bytes(b"not a backup")
    _old(dirs / "db-20261205-0230.dump", 30)
    _old(dirs / "uploads-20261205-0230.tgz", 30)
    _old(dirs / "db-20261206-0230.dump", 5)

    r = admin.get(f"{ADM}/backups").json()
    assert r["files"][0]["name"] == "db-20261206-0230.dump"
    assert all(f["source"] == "nightly" for f in r["files"]) and len(r["files"]) == 3
    assert r["stale"] is False and r["hours_since"] == 5

    got = admin.get(f"{ADM}/backups/db-20261206-0230.dump")
    assert got.status_code == 200 and got.content == b"PGDMP-new"
    assert owner.get(f"{ADM}/backups/db-20261206-0230.dump").status_code == 403
    # only a listed backup file, never another path
    for bad in (
        "notes.txt",
        "..%2Fnotes.txt",
        "db-20261206-0230.dump.bak",
        "db-99999999-0000.dump",
    ):
        assert admin.get(f"{ADM}/backups/{bad}").status_code == 404

    # the nightly job did not run for more than a day
    _old(dirs / "db-20261206-0230.dump", 27)
    r = admin.get(f"{ADM}/backups").json()
    assert r["stale"] is True and r["hours_since"] == 27


def test_back_up_now_on_sqlite(client, owner, dirs, tmp_path, monkeypatch):
    admin = _admin(client, monkeypatch)
    # a small database of its own to copy (the test engine is in memory)
    src = tmp_path / "live.db"
    con = sqlite3.connect(src)
    con.execute("create table shops (name text)")
    con.execute("insert into shops values ('Ali Mobiles')")
    con.commit()
    con.close()
    monkeypatch.setattr("app.core.config.settings.database_url", f"sqlite:///{src.as_posix()}")

    names = []
    for _ in range(backups.KEEP_MANUAL + 1):
        r = admin.post(f"{ADM}/backups")
        assert r.status_code == 200, r.text
        names.append(r.json()["files"][0]["name"])
    out = admin.get(f"{ADM}/backups").json()
    manual = [f for f in out["files"] if f["source"] == "manual"]
    assert 1 <= len(manual) <= backups.KEEP_MANUAL and out["stale"] is False
    assert all(f["kind"] == "db" and f["name"].endswith("-now.db") for f in manual)

    blob = admin.get(f"{ADM}/backups/{manual[0]['name']}").content
    copy = tmp_path / "copy.db"
    copy.write_bytes(blob)
    con = sqlite3.connect(copy)
    assert con.execute("select name from shops").fetchall() == [("Ali Mobiles",)]
    con.close()


def test_back_up_now_on_postgres_calls_pg_dump_without_the_password(
    client, owner, dirs, monkeypatch
):
    admin = _admin(client, monkeypatch)
    monkeypatch.setattr(
        "app.core.config.settings.database_url",
        "postgresql+psycopg://mobileshop:s3cret-pw@db:5432/mobileshop",
    )
    monkeypatch.setattr(backups.shutil, "which", lambda _: None)
    r = admin.post(f"{ADM}/backups")
    assert r.json()["error"]["code"] == "backup_tool_missing"
    assert admin.get(f"{ADM}/backups").json()["can_make"] is False

    seen = {}

    class Done:
        returncode = 0

    def run(cmd, env, **kw):
        seen["cmd"], seen["pw"] = cmd, env.get("PGPASSWORD")
        target = next(a for a in cmd if a.startswith("--file=")).removeprefix("--file=")
        with open(target, "wb") as f:
            f.write(b"PGDMP")
        return Done()

    monkeypatch.setattr(backups.shutil, "which", lambda _: "/usr/bin/pg_dump")
    monkeypatch.setattr(backups.subprocess, "run", run)
    r = admin.post(f"{ADM}/backups")
    assert r.status_code == 200, r.text
    assert r.json()["files"][0]["name"].endswith("-now.dump")
    assert seen["cmd"][0] == "pg_dump" and "--format=custom" in seen["cmd"]
    assert "--host=db" in seen["cmd"] and "--username=mobileshop" in seen["cmd"]
    assert "--dbname=mobileshop" in seen["cmd"] and seen["pw"] == "s3cret-pw"
    assert not any("s3cret-pw" in a for a in seen["cmd"])

    # a failing tool: plain words, no file left behind, nothing about the cause
    class Failed:
        returncode = 1

    monkeypatch.setattr(backups.subprocess, "run", lambda *a, **k: Failed())
    before = len(admin.get(f"{ADM}/backups").json()["files"])
    r = admin.post(f"{ADM}/backups")
    assert r.json()["error"]["code"] == "backup_failed"
    assert "pg_dump" not in r.text and "s3cret" not in r.text
    assert len(admin.get(f"{ADM}/backups").json()["files"]) == before
