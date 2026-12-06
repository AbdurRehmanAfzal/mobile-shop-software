"""The whole software's backup in the control room (owner 2026-12-06, ADR-172).

The nightly backup is the server's own job (`deploy/backup.sh`: `pg_dump` of the whole database and
the uploaded files, 14 days kept, an encrypted copy off the server). This module does not replace
it. It lets the provider *see* those files, download one, and take a database backup now:

* the nightly folder is mounted read-only into the app (`BACKUPS_DIR`); nothing here writes to it;
* "now" writes one database file into `<UPLOAD_DIR>/_provider/backups/` with the database's own
  tool (`pg_dump`, the same format the nightly job makes; a file copy on SQLite) and keeps the
  newest `KEEP_MANUAL`;
* only names this module listed can be downloaded.

Every file holds every shop's data and the sign-in hashes: super admin only, each download audited.
"""

import datetime as dt
import logging
import os
import re
import shutil
import sqlite3
import subprocess
import uuid
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.errors import Conflict, NotFound
from app.modules.audit.service import record_audit
from app.modules.auth.models import Shop, User

KEEP_MANUAL = 3
STALE_HOURS = 26  # the nightly job runs once a day; later than this, it did not run
NAME = re.compile(r"^(db|uploads)-[0-9]{8}-[0-9]{4,6}(-now)?\.(dump|tgz|db)$")
DUMP_TIMEOUT = 900


def _nightly() -> Path | None:
    d = (settings.backups_dir or "").strip()
    p = Path(d).resolve() if d else None
    return p if p and p.is_dir() else None


def _manual() -> Path:
    p = Path(settings.upload_dir).resolve() / "_provider" / "backups"
    p.mkdir(parents=True, exist_ok=True)
    return p


def _engine() -> str:
    return "sqlite" if settings.database_url.startswith("sqlite") else "postgres"


def _can_make() -> bool:
    return _engine() == "sqlite" or shutil.which("pg_dump") is not None


def _files() -> list[dict]:
    out = []
    for source, folder in (("nightly", _nightly()), ("manual", _manual())):
        if folder is None:
            continue
        for f in folder.iterdir():
            if not f.is_file() or not NAME.match(f.name):
                continue
            st = f.stat()
            out.append(
                {
                    "name": f.name,
                    "kind": "uploads" if f.name.startswith("uploads-") else "db",
                    "source": source,
                    "size": st.st_size,
                    "at": dt.datetime.fromtimestamp(st.st_mtime, tz=dt.UTC),
                }
            )
    return sorted(out, key=lambda x: x["at"], reverse=True)


def listing() -> dict:
    files = _files()
    dbs = [f for f in files if f["kind"] == "db" and f["size"] > 0]
    last = dbs[0]["at"] if dbs else None
    hours = None if last is None else int((dt.datetime.now(dt.UTC) - last).total_seconds() // 3600)
    nightly = [f for f in dbs if f["source"] == "nightly"]
    return {
        "files": files,
        "last_db_at": last,
        "hours_since": hours,
        "stale": hours is None or hours >= STALE_HOURS,
        "nightly_seen": _nightly() is not None,
        "nightly_last_at": nightly[0]["at"] if nightly else None,
        "can_make": _can_make(),
    }


def _home(db: Session, admin: User) -> Shop | None:
    return db.scalar(select(Shop).where(Shop.organisation_id == admin.organisation_id).limit(1))


def _audit(db: Session, admin: User, action: str, after: dict) -> None:
    home = _home(db, admin)
    if home is not None:
        record_audit(
            db,
            shop_id=home.id,
            user_id=admin.id,
            entity="software",
            entity_id=None,
            action=action,
            after=after,
        )
        db.commit()


def _dump_postgres(dest: Path) -> None:
    url = make_url(settings.database_url)
    cmd = ["pg_dump", "--format=custom", "--no-password", f"--file={dest}"]
    if url.host:
        cmd.append(f"--host={url.host}")
    if url.port:
        cmd.append(f"--port={url.port}")
    if url.username:
        cmd.append(f"--username={url.username}")
    cmd.append(f"--dbname={url.database}")
    env = {**os.environ, "PGPASSWORD": url.password or ""}  # never on the command line
    # a fixed program, no shell, nothing the user typed
    done = subprocess.run(cmd, env=env, capture_output=True, timeout=DUMP_TIMEOUT, check=False)
    if done.returncode != 0:
        raise RuntimeError(f"pg_dump exit {done.returncode}")


def _dump_sqlite(dest: Path) -> None:
    src_path = make_url(settings.database_url).database
    src = sqlite3.connect(src_path)
    try:
        dst = sqlite3.connect(dest)
        try:
            src.backup(dst)
        finally:
            dst.close()
    finally:
        src.close()


def make(db: Session, admin: User) -> dict:
    """A backup of the whole database, now. The uploaded files are in the nightly backup only."""
    if not _can_make():
        raise Conflict(
            code="backup_tool_missing",
            message_en="This server cannot take a backup from here; the nightly backup still runs",
            message_ur="یہ سرور یہاں سے بیک اپ نہیں لے سکتا؛ رات کا بیک اپ پھر بھی چلتا ہے",
        )
    stamp = dt.datetime.now(dt.UTC).strftime("%Y%m%d-%H%M%S")
    sqlite = _engine() == "sqlite"
    dest = _manual() / f"db-{stamp}-now.{'db' if sqlite else 'dump'}"
    tmp = dest.with_name(f".{uuid.uuid4().hex}.part")
    try:
        (_dump_sqlite if sqlite else _dump_postgres)(tmp)
        if not tmp.is_file() or tmp.stat().st_size == 0:
            raise RuntimeError("empty backup")
        tmp.replace(dest)
    except Exception as e:
        tmp.unlink(missing_ok=True)
        # the cause stays in the server's log; the app gets plain words
        logging.getLogger(__name__).exception("backup now failed")
        raise Conflict(
            code="backup_failed",
            message_en="The backup could not be made. Nothing was changed; the nightly backup is not affected.",
            message_ur="بیک اپ نہیں بن سکا۔ کچھ نہیں بدلا؛ رات کے بیک اپ پر کوئی اثر نہیں۔",
        ) from e
    mine = sorted(
        (f for f in _manual().iterdir() if f.is_file() and NAME.match(f.name)),
        key=lambda f: f.stat().st_mtime,
        reverse=True,
    )
    for old in mine[KEEP_MANUAL:]:
        old.unlink(missing_ok=True)
    _audit(db, admin, "software_backup_made", {"file": dest.name, "bytes": dest.stat().st_size})
    return listing()


def file_of(db: Session, admin: User, name: str) -> Path:
    """The file to send — only one this module lists."""
    if not NAME.match(name):
        raise NotFound(code="file_not_found")
    for folder in (_nightly(), _manual()):
        if folder is None:
            continue
        p = (folder / name).resolve()
        if p.parent == folder and p.is_file():
            _audit(db, admin, "software_backup_downloaded", {"file": name})
            return p
    raise NotFound(code="file_not_found")
