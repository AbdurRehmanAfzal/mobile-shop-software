import datetime as dt
import uuid
from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field

from app.core.permissions import Cap
from app.core.tenancy import DB, Ctx, require_cap
from app.modules.staffpay import service

router = APIRouter(prefix="/api/v1/staff-pay", tags=["staff-pay"])

Read = Annotated[Ctx, Depends(require_cap(Cap.EXPENSES))]  # the same door as writing a salary
Terms = Annotated[Ctx, Depends(require_cap(Cap.MANAGE_STAFF))]


class Row(BaseModel):
    ref: str
    name: str
    role: str | None
    party_id: uuid.UUID | None
    salary: Decimal
    commission_pct: Decimal
    commission_on: str
    bills: int
    sales: Decimal
    profit: Decimal | None
    commission: Decimal
    earned: Decimal
    given: Decimal
    left: Decimal
    present: int
    half: int
    leave: int
    absent: int


class SheetOut(BaseModel):
    month: str
    date_from: dt.date
    date_to: dt.date
    rows: list[Row]
    totals: dict[str, Decimal]


class TermsIn(BaseModel):
    ref: str = Field(min_length=6, max_length=48)
    salary: Decimal = Field(default=Decimal(0), ge=0)
    commission_pct: Decimal = Field(default=Decimal(0), ge=0, le=100)
    commission_on: str = Field(default="sales", pattern="^(sales|profit)$")


@router.get("", response_model=SheetOut)
def sheet(ctx: Read, db: DB, month: str | None = Query(default=None, pattern=r"^\d{4}-\d{2}$")):
    out = service.sheet(db, ctx.shop_id, month)
    if not (
        ctx.can(Cap.VIEW_COST) and ctx.can(Cap.VIEW_PROFIT)
    ):  # ADR-146: profit is the owner's switch
        for r in out["rows"]:
            r["profit"] = None
    return out


@router.put("/terms", status_code=204)
def set_terms(data: TermsIn, ctx: Terms, db: DB):
    service.set_terms(db, ctx.shop_id, ctx.id, data)
