import datetime as dt
import uuid
from typing import Annotated

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from app.core.permissions import Cap
from app.core.tenancy import DB, Ctx, require_cap
from app.modules.cashdays import entries, service
from app.modules.cashdays.schemas import (
    CloseIn,
    DayOut,
    DaysOut,
    NotebookIn,
    OldDuesIn,
    OldDuesOut,
    OldDuesResult,
    OpeningIn,
    OpeningOut,
    OwnerMoneyEdit,
    OwnerMoneyIn,
    OwnerMoneyOut,
)

router = APIRouter(prefix="/api/v1/cash-days", tags=["cash-days"])

# the same doors as the account books (read), the day close (write) and the accounts (settings)
Read = Annotated[Ctx, Depends(require_cap(Cap.VIEW_COST))]
Write = Annotated[Ctx, Depends(require_cap(Cap.EXPENSES))]
Void = Annotated[Ctx, Depends(require_cap(Cap.VOID))]
Settings = Annotated[Ctx, Depends(require_cap(Cap.MANAGE_SETTINGS))]


class ReasonIn(BaseModel):
    reason: str = Field(min_length=3, max_length=300)


@router.get("", response_model=DaysOut)
def days(
    ctx: Read,
    db: DB,
    date_from: dt.date | None = None,
    date_to: dt.date | None = None,
    account_id: uuid.UUID | None = None,
):
    """without `date_from`: since the shop's first day here"""
    return service.days(db, ctx.shop_id, date_from, date_to, account_id)


@router.get("/day/{date}", response_model=DayOut)
def day(date: dt.date, ctx: Read, db: DB):
    return service.day(db, ctx.shop_id, date)


@router.post("/close", response_model=DayOut)
def close(data: CloseIn, ctx: Write, db: DB):
    return service.close(db, ctx.shop_id, ctx, data)


@router.post("/day/{date}/reopen", status_code=204)
def reopen(date: dt.date, data: ReasonIn, ctx: Void, db: DB):
    service.reopen(db, ctx.shop_id, ctx, date, data.reason)


@router.get("/opening", response_model=OpeningOut)
def openings(ctx: Read, db: DB):
    return entries.openings(db, ctx.shop_id)


@router.put("/opening", response_model=OpeningOut)
def set_openings(data: OpeningIn, ctx: Settings, db: DB):
    return entries.set_openings(db, ctx.shop_id, ctx.id, data)


@router.put("/notebook/{date}", response_model=DayOut)
def write_notebook(date: dt.date, data: NotebookIn, ctx: Write, db: DB):
    return entries.write_notebook(db, ctx.shop_id, ctx.id, date, data)


@router.post("/notebook/{date}/delete", status_code=204)
def drop_notebook(date: dt.date, data: ReasonIn, ctx: Void, db: DB):
    entries.drop_notebook(db, ctx.shop_id, ctx.id, date, data.reason)


@router.post("/owner-money", status_code=201)
def owner_money(data: OwnerMoneyIn, ctx: Settings, db: DB):
    return entries.owner_money(db, ctx.shop_id, ctx.id, data)


@router.get("/owner-money/{group_id}", response_model=OwnerMoneyOut)
def one_owner_money(group_id: uuid.UUID, ctx: Settings, db: DB):
    return entries.owner_money_out(db, ctx.shop_id, group_id)


@router.put("/owner-money/{group_id}", response_model=OwnerMoneyOut)
def edit_owner_money(group_id: uuid.UUID, data: OwnerMoneyEdit, ctx: Settings, db: DB):
    """ADR-191: correct the owner's own money — the old entry is taken back, the right one posted"""
    return entries.edit_owner_money(db, ctx.shop_id, ctx.id, group_id, data)


@router.get("/old-dues", response_model=OldDuesOut)
def old_dues(ctx: Read, db: DB):
    return entries.old_dues(db, ctx.shop_id)


@router.post("/old-dues/preview", response_model=OldDuesResult)
def old_dues_preview(data: OldDuesIn, ctx: Void, db: DB):
    return entries.move_old_dues(db, ctx.shop_id, ctx, data.payment_ids, commit=False)


@router.post("/old-dues", response_model=OldDuesResult)
def move_old_dues(data: OldDuesIn, ctx: Void, db: DB):
    return entries.move_old_dues(db, ctx.shop_id, ctx, data.payment_ids, commit=True)
