"""The provider's own profile (owner 2026-12-20, ADR-199): the company (name, tagline, logo, email,
numbers, address, websites), the person behind it and the services it offers — typed once in the
control room and printed on what the provider sends a shop (the renewal invoice, the login card).

Kept in `platform_settings` (key `provider_profile`); the logo is one file under
`<UPLOAD_DIR>/_provider/brand/`. A line left empty falls back to the built-in one, so papers never
come out blank. Nothing here is a secret and nothing here is a login."""

import base64
import copy
import re
from pathlib import Path

from pydantic import BaseModel, EmailStr, Field, field_validator
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.errors import ValidationFailed
from app.modules.admin.fees import PlatformSetting

KEY = "provider_profile"
LANGS = ("en", "ur", "roman")
LOGO_MAX = 600 * 1024
LOGO_TYPES = {"image/png": "png", "image/jpeg": "jpg", "image/webp": "webp"}
SITE = re.compile(r"^[A-Za-z0-9.-]+\.[A-Za-z]{2,}(/[A-Za-z0-9._/-]*)?$")

DEFAULTS: dict = {
    "name": "OOP Solutions",
    "tagline": "",
    "email": "oopsolutions786@gmail.com",
    "phone": "+92 334 1500888",
    "whatsapp": "",
    "address": "",
    "sites": ["oopsolutions.com", "mobileshop.oopsolutions.com", "oopsolutions.com/pos"],
    "person": {"name": "", "title": "", "phone": "", "email": ""},
    # per language; an empty list means the built-in lines of the paper that prints them
    "services": {"en": [], "ur": [], "roman": []},
}


def _site(v: str) -> str:
    return re.sub(r"^https?://", "", v.strip(), flags=re.IGNORECASE).rstrip("/")


class PersonIn(BaseModel):
    name: str = Field(default="", max_length=80)
    title: str = Field(default="", max_length=80)
    phone: str = Field(default="", max_length=30)
    email: EmailStr | str = Field(default="", max_length=120)

    @field_validator("email")
    @classmethod
    def _email(cls, v):
        return str(v).strip()


class ProfileIn(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    tagline: str = Field(default="", max_length=120)
    email: EmailStr
    phone: str = Field(min_length=5, max_length=30)
    whatsapp: str = Field(default="", max_length=30)
    address: str = Field(default="", max_length=200)
    sites: list[str] = Field(default_factory=list, max_length=6)
    person: PersonIn = Field(default_factory=PersonIn)
    services: dict[str, list[str]] = Field(default_factory=dict)

    @field_validator("sites")
    @classmethod
    def _sites(cls, v):
        out = []
        for raw in v:
            s = _site(raw)
            if not s:
                continue
            if not SITE.match(s):
                raise ValueError(f"not a website address: {raw[:60]}")
            out.append(s)
        return out

    @field_validator("services")
    @classmethod
    def _services(cls, v):
        out = {}
        for lang in LANGS:
            lines = [str(x).strip()[:80] for x in (v.get(lang) or []) if str(x).strip()]
            out[lang] = lines[:8]
        return out

    @field_validator("person")
    @classmethod
    def _person_email(cls, v: PersonIn):
        if v.email and not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", v.email):
            raise ValueError("not an email address")
        return v


def get(db: Session) -> dict:
    row = db.get(PlatformSetting, KEY)
    out = copy.deepcopy(DEFAULTS)
    own = row.value if row and isinstance(row.value, dict) else {}
    for k, v in own.items():
        if k not in out:
            continue
        if isinstance(out[k], dict) and isinstance(v, dict):
            out[k].update({kk: vv for kk, vv in v.items() if kk in out[k]})
        else:
            out[k] = v
    return out


def set_(db: Session, data: ProfileIn) -> dict:
    value = data.model_dump()
    value["email"] = str(value["email"])
    row = db.get(PlatformSetting, KEY)
    if row is None:
        db.add(PlatformSetting(key=KEY, value=value))
    else:
        row.value = value
    db.commit()
    return get(db)


def brand(db: Session) -> dict:
    """what a paper prints: the profile, with the built-in line wherever one was left empty, and
    the logo inlined"""
    p = get(db)
    for k in ("name", "email", "phone"):
        p[k] = p[k] or DEFAULTS[k]
    p["sites"] = p["sites"] or list(DEFAULTS["sites"])
    p["logo"] = logo_data_uri()
    return p


# ---- the logo -------------------------------------------------------------------------------


def _dir() -> Path:
    return Path(settings.upload_dir).resolve() / "_provider" / "brand"


def _logo_file() -> Path | None:
    d = _dir()
    if not d.is_dir():
        return None
    for ext in LOGO_TYPES.values():
        f = d / f"logo.{ext}"
        if f.is_file():
            return f
    return None


def logo_data_uri() -> str | None:
    f = _logo_file()
    if f is None:
        return None
    mime = next(m for m, ext in LOGO_TYPES.items() if ext == f.suffix.lstrip("."))
    return f"data:{mime};base64,{base64.b64encode(f.read_bytes()).decode()}"


def save_logo(content_type: str, data: bytes) -> None:
    ext = LOGO_TYPES.get(content_type)
    if ext is None:
        raise ValidationFailed(
            code="file_type",
            message_en="The logo must be a PNG, JPG or WEBP picture",
            message_ur="لوگو PNG، JPG یا WEBP تصویر ہونا چاہیے",
        )
    if not data or len(data) > LOGO_MAX:
        raise ValidationFailed(
            code="file_too_large",
            message_en="The logo must be under 600 KB",
            message_ur="لوگو 600 KB سے چھوٹا ہونا چاہیے",
        )
    d = _dir()
    d.mkdir(parents=True, exist_ok=True)
    part = d / f"logo.{ext}.part"
    part.write_bytes(data)
    remove_logo()
    part.replace(d / f"logo.{ext}")


def remove_logo() -> None:
    while (f := _logo_file()) is not None:
        f.unlink()
