"""Privacy & security: the owner's PIN and what it locks (owner 2026-11-27, ADR-147)."""

from fastapi import APIRouter, Request
from pydantic import BaseModel, Field

from app.core.tenancy import DB, Ctx
from app.modules.privacy import service

router = APIRouter(prefix="/api/v1/privacy", tags=["privacy"])
PIN = r"^\d{4,8}$"


class PinIn(BaseModel):
    pin: str = Field(pattern=PIN)
    current_pin: str | None = Field(default=None, max_length=8)


class CurrentIn(BaseModel):
    pin: str = Field(min_length=1, max_length=8)


class AreasIn(BaseModel):
    pin: str = Field(min_length=1, max_length=8)
    areas: dict[str, bool] | None = None
    timeout_min: int | None = None
    managers: bool | None = None  # lock managers' logins too


@router.get("")
def state(ctx: Ctx, db: DB, request: Request):
    return service.state(db, ctx, request)


@router.put("/pin")
def set_pin(data: PinIn, ctx: Ctx, db: DB, request: Request):
    service.set_pin(db, ctx, data.pin, data.current_pin)
    return service.state(db, ctx, request)


@router.post("/pin/remove")
def remove_pin(data: CurrentIn, ctx: Ctx, db: DB, request: Request):
    service.remove_pin(db, ctx, data.pin)
    return service.state(db, ctx, request)


@router.put("/areas")
def set_areas(data: AreasIn, ctx: Ctx, db: DB, request: Request):
    service.set_areas(db, ctx, data.pin, data.areas, data.timeout_min, data.managers)
    return service.state(db, ctx, request)


@router.post("/unlock")
def unlock(data: CurrentIn, ctx: Ctx, db: DB):
    return service.unlock(db, ctx, data.pin)


# ---- a forgotten PIN (ADR-148) ------------------------------------------------------------------


class ResetIn(BaseModel):
    code: str = Field(min_length=4, max_length=12)
    pin: str = Field(pattern=PIN)


@router.post("/forgot")
def forgot(ctx: Ctx, db: DB):
    """asks the provider for a reset; the provider checks who is asking outside the app"""
    return service.forgot(db, ctx)


@router.post("/reset")
def reset(data: ResetIn, ctx: Ctx, db: DB, request: Request):
    service.reset_pin(db, ctx, data.code, data.pin)
    return service.state(db, ctx, request)
