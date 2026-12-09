"""Partners of a shop and their ledgers (ADR-169)."""

import datetime as dt
import uuid
from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from app.core.permissions import Cap
from app.core.tenancy import DB, Ctx, require_cap
from app.modules.expenses import partners

router = APIRouter(prefix="/api/v1/partners", tags=["partners"])
Exp = Annotated[Ctx, Depends(require_cap(Cap.EXPENSES))]
Reports = Annotated[Ctx, Depends(require_cap(Cap.REPORTS_ALL))]
Share = Annotated[Decimal | None, Field(default=None, ge=0, le=100, max_digits=5, decimal_places=2)]


class PartnerIn(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    share_pct: Share


class PartnerUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=80)
    share_pct: Share
    is_active: bool | None = None


class PartnerOut(BaseModel):
    id: uuid.UUID
    name: str
    phone: str | None
    share_pct: Decimal | None
    is_active: bool


class CatOut(BaseModel):
    key: str
    name: str
    name_ur: str | None
    amount: Decimal
    count: int


class MonthOut(BaseModel):
    month: str
    spent: Decimal
    took: Decimal


class Figures(BaseModel):
    spent: Decimal
    took: Decimal
    total: Decimal
    count: int
    last_date: dt.date | None
    by_category: list[CatOut]
    months: list[MonthOut]


class PartnerFigures(PartnerOut, Figures):
    fair_took: Decimal | None
    took_over: Decimal | None


class SummaryOut(BaseModel):
    partners: list[PartnerFigures]
    shares_agreed: bool
    unmarked: Figures
    totals: Figures


class LineOut(BaseModel):
    id: uuid.UUID
    no: str
    date: dt.date
    kind: str
    category: str
    category_ur: str | None
    description: str | None
    account: str | None
    entered_by: str | None
    amount: Decimal
    whole: Decimal | None = None  # ADR-173: his part of a divided expense of this amount
    spent_so_far: Decimal
    took_so_far: Decimal


class LedgerOut(BaseModel):
    partner: PartnerOut
    rows: list[LineOut]
    spent: Decimal
    took: Decimal
    total: Decimal
    by_category: list[CatOut]


@router.get("", response_model=list[PartnerOut])
def list_partners(ctx: Exp, db: DB, everyone: bool = False):
    return [partners.out(p) for p in partners.list_partners(db, ctx.shop_id, everyone=everyone)]


@router.post("", response_model=PartnerOut, status_code=201)
def create_partner(data: PartnerIn, ctx: Exp, db: DB):
    return partners.out(
        partners.create(db, ctx.shop_id, ctx, name=data.name, phone=None, share_pct=data.share_pct)
    )


@router.get("/summary", response_model=SummaryOut)
def summary(ctx: Reports, db: DB, date_from: dt.date | None = None, date_to: dt.date | None = None):
    return partners.summary(db, ctx.shop_id, date_from, date_to)


@router.get("/{partner_id}/ledger", response_model=LedgerOut)
def ledger(
    partner_id: uuid.UUID,
    ctx: Reports,
    db: DB,
    date_from: dt.date | None = None,
    date_to: dt.date | None = None,
):
    return partners.ledger(db, ctx.shop_id, partner_id, date_from, date_to)


@router.patch("/{partner_id}", response_model=PartnerOut)
def update_partner(partner_id: uuid.UUID, data: PartnerUpdate, ctx: Exp, db: DB):
    changes = data.model_dump(exclude_unset=True)
    for k in ("name", "is_active"):
        if changes.get(k, 1) is None:
            changes.pop(k)
    return partners.out(partners.update(db, ctx.shop_id, ctx, partner_id, changes))


@router.delete("/{partner_id}")
def delete_partner(partner_id: uuid.UUID, ctx: Exp, db: DB):
    return {"result": partners.remove(db, ctx.shop_id, ctx, partner_id)}
