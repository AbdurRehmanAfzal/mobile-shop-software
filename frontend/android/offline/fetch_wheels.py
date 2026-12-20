"""The offline Android app (ADR-196): the one native package that has no Android build on PyPI or
on Chaquopy's index. pydantic-core is fetched from Flet's index of Android builds, checked against
its sha256, and repacked so Chaquopy's importer finds the module:

  - `_pydantic_core.cpython-312.so` becomes `_pydantic_core.so` (Chaquopy's own wheels name their
    modules that way; a plain `.so` is a suffix every Python accepts)
  - the folder of type stubs that has the module's own name is left out
  - RECORD is written again for the files as they now are

    python fetch_wheels.py <folder>      # the folder pip is given with --find-links

A new version: change the three lines of a wheel below and `pydantic` / `pydantic-core` in
backend/requirements-android.txt together (pydantic names the one core version it works with)."""

from __future__ import annotations

import base64
import hashlib
import io
import sys
import urllib.request
import zipfile
from pathlib import Path

WHEELS = [
    {
        "name": "pydantic_core-2.50.4-1-cp312-cp312-android_24_arm64_v8a.whl",
        "url": "https://pypi.flet.dev/-/ver_1q3mQX/pydantic_core-2.50.4-1-cp312-cp312-android_24_arm64_v8a.whl",
        "sha256": "7995dfc72a4f248dd87caabd2f799082c5649a2689683b4a9df08b6bab3d44c3",
    },
    {  # the emulator the workflow tries the app on
        "name": "pydantic_core-2.50.4-1-cp312-cp312-android_24_x86_64.whl",
        "url": "https://pypi.flet.dev/-/ver_1MS8QG/pydantic_core-2.50.4-1-cp312-cp312-android_24_x86_64.whl",
        "sha256": "83fbae509f40e6d1ce0b245ae9f65bea0bb39122c7cea5cda98f2a41a87f2713",
    },
]
RENAME = {"pydantic_core/_pydantic_core.cpython-312.so": "pydantic_core/_pydantic_core.so"}
DROP = ("pydantic_core/_pydantic_core/",)


def repack(raw: bytes) -> bytes:
    """The wheel with the module renamed and the stubs left out, and a RECORD that is true again:
    Chaquopy reads every line of it (path, sha256, size) after pip installed the wheel."""
    out = io.BytesIO()
    lines: list[str] = []
    record = ""
    with zipfile.ZipFile(io.BytesIO(raw)) as src, zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as dst:
        for item in src.infolist():
            if item.filename.startswith(DROP) or item.is_dir():
                continue
            if item.filename.endswith(".dist-info/RECORD"):
                record = item.filename
                continue
            name = RENAME.get(item.filename, item.filename)
            data = src.read(item)
            dst.writestr(name, data)
            digest = base64.urlsafe_b64encode(hashlib.sha256(data).digest()).rstrip(b"=").decode()
            lines.append(f"{name},sha256={digest},{len(data)}")
        if not record:
            raise SystemExit("the wheel has no RECORD")
        lines.append(f"{record},,")
        dst.writestr(record, "\n".join(lines) + "\n")
    return out.getvalue()


def main(folder: str) -> None:
    dest = Path(folder)
    dest.mkdir(parents=True, exist_ok=True)
    for w in WHEELS:
        req = urllib.request.Request(w["url"], headers={"User-Agent": "pip"})
        with urllib.request.urlopen(req, timeout=120) as r:
            raw = r.read()
        got = hashlib.sha256(raw).hexdigest()
        if got != w["sha256"]:
            raise SystemExit(f"{w['name']}: sha256 is {got}, expected {w['sha256']}")
        packed = repack(raw)
        names = zipfile.ZipFile(io.BytesIO(packed)).namelist()
        if not all(new in names for new in RENAME.values()):
            raise SystemExit(f"{w['name']}: the native module was not where it was expected")
        (dest / w["name"]).write_bytes(packed)
        print(f"{w['name']}: ok ({len(packed)} bytes)")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "wheels")
