"""Mobile Shop inside the offline Android app (owner 2026-12-20, ADR-196): the same backend with
SQLite, started by the app itself on the phone. No internet needed, like the one-PC program
(`app/local.py`) — here the screen is the app's own and the server only answers it.

The app's Java side (`pk.mobileshop.offline.LocalServer`) starts Python once per process and calls
`start(<the app's private data folder>)`, which does not return while the server runs.

    python -m app.android seed <file>   # the build: an empty, fully migrated database for the APK

Data lives in the app's private storage (database, uploads, settings); an update of the app never
touches it, removing the app or clearing its data deletes it."""

from __future__ import annotations

import os
import secrets
import shutil
import sys
import threading
import traceback
from pathlib import Path

HOST = "127.0.0.1"  # this phone only: nothing on the Wi-Fi can reach the shop's books
PORT = int(os.environ.get("MOBILESHOP_PORT", "18787"))
# where the app's own pages come from (Capacitor's address inside the APK)
ORIGINS = ["http://localhost", "https://localhost", "capacitor://localhost"]
ERROR_FILE = "start-error.txt"  # the app's wait screen shows this when the server did not start


def migrations_dir() -> Path:
    """The alembic folder: inside the APK it is the extracted `shop_migrations` package (the
    build's copy of backend/alembic), in the repo it is backend/alembic."""
    try:
        import shop_migrations
    except ImportError:
        return Path(__file__).resolve().parent.parent / "alembic"
    return Path(shop_migrations.__file__).resolve().parent


def load_settings(data: Path) -> None:
    """`settings.env` in the data folder, written once (its own random secret), read into the
    environment before the app's config is imported."""
    (data / "uploads").mkdir(parents=True, exist_ok=True)
    env_file = data / "settings.env"
    if not env_file.exists():
        env_file.write_text(
            "\n".join(
                [
                    "# Mobile Shop (this phone). Lines starting with # are notes.",
                    "APP_ENV=prod",
                    f"SECRET_KEY={secrets.token_urlsafe(48)}",
                    f"DATABASE_URL=sqlite:///{(data / 'mobileshop.db').as_posix()}",
                    f"UPLOAD_DIR={(data / 'uploads').as_posix()}",
                    "PUBLIC_SIGNUP=true",
                    "LOCAL_MODE=true",
                    "SCHEDULER_ENABLED=true",
                    "WEBAUTHN_RP_ID=localhost",
                    "CORS_ORIGINS=[" + ",".join(f'"{o}"' for o in ORIGINS) + "]",
                    "",
                ]
            ),
            encoding="utf-8",
        )
    for line in env_file.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        os.environ.setdefault(k.strip(), v.strip())
    os.environ.setdefault("PYTHONUTF8", "1")


def migrate(url: str) -> None:
    from alembic.config import Config

    from alembic import command

    cfg = Config()
    cfg.set_main_option("script_location", str(migrations_dir()))
    cfg.set_main_option("sqlalchemy.url", url)
    command.upgrade(cfg, "head")


def prepare_database(data: Path) -> None:
    """A new install starts from the empty database the build made (running every migration on a
    phone takes minutes); then the migrations run, which on that copy is only a look, and on an
    updated app brings the shop's own database up to date."""
    db = data / "mobileshop.db"
    seed = Path(os.environ.get("MOBILESHOP_SEED_DB") or migrations_dir() / "empty.db")
    if not db.exists() and seed.is_file():
        part = data / "mobileshop.db.part"
        shutil.copyfile(seed, part)
        part.replace(db)  # never a half-copied database under the real name
    migrate(os.environ["DATABASE_URL"])


def serve() -> None:
    import uvicorn

    from app.main import app  # imported here, after settings.env is in the environment

    uvicorn.run(app, host=HOST, port=PORT, log_level="warning")


def start(data_dir: str) -> None:
    """Called by the app once per process. Runs the server until the process ends; a failure is
    written to `start-error.txt` in the data folder (the wait screen reads it) and raised."""
    data = Path(data_dir)
    data.mkdir(parents=True, exist_ok=True)
    error = data / ERROR_FILE
    try:
        error.unlink(missing_ok=True)
        load_settings(data)
        prepare_database(data)
        # not on the thread that started Python: uvicorn then leaves the process's signals alone
        failed: list[str] = []

        def run() -> None:
            try:
                serve()
            except BaseException:  # noqa: BLE001 - the wait screen is the only place to see it
                failed.append(traceback.format_exc())

        t = threading.Thread(target=run, name="mobileshop-uvicorn", daemon=True)
        t.start()
        t.join()
        raise RuntimeError(failed[0] if failed else "the server stopped")
    except BaseException:
        error.write_text(traceback.format_exc(), encoding="utf-8")
        raise


def seed(dest: str) -> None:
    """The build's step: every migration into a new SQLite file, shipped inside the APK."""
    path = Path(dest).resolve()
    path.parent.mkdir(parents=True, exist_ok=True)
    path.unlink(missing_ok=True)
    url = f"sqlite:///{path.as_posix()}"
    # the migrations read the app's settings: point them at the new file before any import
    os.environ["DATABASE_URL"] = url
    migrate(url)


if __name__ == "__main__":
    if len(sys.argv) == 3 and sys.argv[1] == "seed":
        seed(sys.argv[2])
    else:
        raise SystemExit("usage: python -m app.android seed <file>")
