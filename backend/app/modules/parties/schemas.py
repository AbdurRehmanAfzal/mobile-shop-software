import uuid
from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.core.pk import normalise_cnic, normalise_phone
from app.modules.parties.models import PartyKind


class PartyBase(BaseModel):
    name: str = Field(min_length=2, max_length=200)
    name_ur: str | None = Field(default=None, max_length=200)
    phone: str | None = None  # owner 2026-11-10: optional
    alt_phone: str | None = None
    whatsapp: str | None = None
    cnic: str | None = None
    address: str | None = None
    city: str | None = Field(default=None, max_length=100)
    kinds: list[PartyKind] = Field(min_length=1)
    notes: str | None = None
    wholesale: bool = False  # owner addendum 5: dealer price on items
    credit_limit: Decimal | None = Field(default=None, ge=0)  # ADR-193; None = no limit

    @field_validator("phone", "alt_phone", "whatsapp")
    @classmethod
    def _phone(cls, v: str | None) -> str | None:
        return normalise_phone(v) if v else None

    @field_validator("cnic")
    @classmethod
    def _cnic(cls, v: str | None) -> str | None:
        return normalise_cnic(v) if v else None

    @field_validator("kinds")
    @classmethod
    def _kinds(cls, v: list[PartyKind]) -> list[PartyKind]:
        return list(dict.fromkeys(v))  # dedupe, keep order


class PartyCreate(PartyBase):
    pass


class PartyUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=200)
    name_ur: str | None = None
    phone: str | None = None
    alt_phone: str | None = None
    whatsapp: str | None = None
    cnic: str | None = None
    address: str | None = None
    city: str | None = None
    kinds: list[PartyKind] | None = Field(default=None, min_length=1)
    notes: str | None = None
    is_active: bool | None = None
    wholesale: bool | None = None
    credit_limit: Decimal | None = Field(default=None, ge=0)

    @field_validator("phone", "alt_phone", "whatsapp")
    @classmethod
    def _phone(cls, v: str | None) -> str | None:
        return normalise_phone(v) if v else None

    @field_validator("cnic")
    @classmethod
    def _cnic(cls, v: str | None) -> str | None:
        return normalise_cnic(v) if v else None


class PartyOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    name_ur: str | None
    phone: str | None
    alt_phone: str | None
    whatsapp: str | None
    cnic: str | None
    address: str | None
    city: str | None
    photo_path: str | None
    kinds: list[PartyKind]
    notes: str | None
    balance: Decimal | None  # None: a dealer's, for a login without that permission (ADR-146)
    is_active: bool
    wholesale: bool = False
    credit_limit: Decimal | None = None
    created_at: datetime
    updated_at: datetime
