#!/usr/bin/env bash
# The offline Android app (ADR-196): what the Gradle build needs besides the web app.
# Run from the repo root, with Python 3.12 and the backend installed (pip install -e backend):
#   1. the server's sources and its migrations, as Chaquopy's Python folder of the `offline` flavour
#   2. an empty, fully migrated database (a phone would need minutes for every migration)
#   3. the Android build of pydantic-core
# Everything it writes is ignored by git.
set -euo pipefail

APP=frontend/android/app
PY=$APP/src/offline/python

rm -rf "$PY" "$APP/wheels"
mkdir -p "$PY"
cp -r backend/app "$PY/app"
cp -r backend/alembic "$PY/shop_migrations"
find "$PY" -name __pycache__ -type d -prune -exec rm -rf {} +
# a package, so that Chaquopy extracts it to real files (alembic skips __init__ in versions/)
touch "$PY/shop_migrations/__init__.py" "$PY/shop_migrations/versions/__init__.py"

(cd backend && PYTHONUTF8=1 python -m app.android seed "../$PY/shop_migrations/empty.db")
test -s "$PY/shop_migrations/empty.db"

python frontend/android/offline/fetch_wheels.py "$APP/wheels"
echo "offline sources ready: $(find "$PY" -name '*.py' | wc -l) python files, $(du -h "$PY/shop_migrations/empty.db" | cut -f1) empty database"
