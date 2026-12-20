"""The offline Android app's server (ADR-196): `app.android` is what the phone runs. A phone
cannot be run here, so this pins the part that is plain Python: the build's empty database, a
start from it in a new data folder, and that the app's own page may call the server."""

import os
import socket
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

BACKEND = Path(__file__).resolve().parent.parent


def _free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def _env(**extra: str) -> dict[str, str]:
    # a clean environment: the test run's own database and settings must not leak in
    keep = ("PATH", "SYSTEMROOT", "TEMP", "TMP", "HOME", "USERPROFILE", "LOCALAPPDATA", "APPDATA")
    env = {k: v for k, v in os.environ.items() if k.upper() in keep}
    env.update(PYTHONUTF8="1", PYTHONPATH=str(BACKEND), **extra)
    return env


def _get(url: str, **headers: str):
    return urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=5)


def test_the_phone_starts_from_the_builds_empty_database(tmp_path):
    seed = tmp_path / "build" / "empty.db"
    subprocess.run(
        [sys.executable, "-m", "app.android", "seed", str(seed)],
        cwd=BACKEND, env=_env(), check=True, timeout=600,
    )
    assert seed.stat().st_size > 100_000  # every table is in it

    data = tmp_path / "phone"
    port = _free_port()
    proc = subprocess.Popen(
        [sys.executable, "-c", f"from app.android import start; start({str(data)!r})"],
        cwd=BACKEND, env=_env(MOBILESHOP_PORT=str(port), MOBILESHOP_SEED_DB=str(seed)),
    )
    base = f"http://127.0.0.1:{port}"
    try:
        end = time.time() + 180
        while True:
            assert proc.poll() is None, (data / "start-error.txt").read_text(encoding="utf-8")
            try:
                if _get(f"{base}/health").status == 200:
                    break
            except (urllib.error.URLError, OSError):
                assert time.time() < end, "the server did not answer"
                time.sleep(0.5)

        # its own settings and database, in the data folder only
        text = (data / "settings.env").read_text(encoding="utf-8")
        assert "LOCAL_MODE=true" in text and "sqlite:///" in text
        assert (data / "mobileshop.db").stat().st_size >= seed.stat().st_size
        assert not (data / "start-error.txt").exists()

        # the app's page (Capacitor's address) may call it, another site may not
        r = _get(f"{base}/api/v1/public/info", Origin="http://localhost")
        assert r.status == 200
        assert r.headers["access-control-allow-origin"] == "http://localhost"
        other = _get(f"{base}/api/v1/public/info", Origin="http://example.com")
        assert other.headers.get("access-control-allow-origin") is None
    finally:
        proc.kill()
        proc.wait(timeout=30)


def test_a_failed_start_leaves_its_reason_for_the_wait_screen(tmp_path):
    data = tmp_path / "phone"
    r = subprocess.run(
        [sys.executable, "-c", f"from app.android import start; start({str(data)!r})"],
        cwd=BACKEND, check=False,
        env=_env(MOBILESHOP_SEED_DB=str(tmp_path / "none.db"), DATABASE_URL="sqlite:////no/such/folder/x.db"),
        capture_output=True, timeout=300,
    )
    assert r.returncode != 0
    assert "Traceback" in (data / "start-error.txt").read_text(encoding="utf-8")
