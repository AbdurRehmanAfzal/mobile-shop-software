import datetime as dt
import uuid
from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field

from app.core.permissions import Cap
from app.core.tenancy import DB, Ctx, require_cap
from app.modules.porders import service

router = APIRouter(prefix="/api/v1/purchase-orders", tags=["purchase-orders"])

# an order holds buying rates: the same door as a purchase bill's cost
Cost = Annotated[Ctx, Depends(require_cap(Cap.VIEW_COST))]


class LineIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    qty: int = Field(ge=1, le=100000)
    rate: Decimal = Field(default=Decimal(0), ge=0)


class OrderIn(BaseModel):
    party_id: uuid.UUID
    date: dt.date | None = None
    expected_date: dt.date | None = None
    lines: list[LineIn] = Field(min_length=1, max_length=200)
    notes: str | None = Field(default=None, max_length=500)


class LineOut(BaseModel):
    name: str
    qty: int
    rate: Decimal


class OrderOut(BaseModel):
    id: uuid.UUID
    no: str
    party_id: uuid.UUID
    party: str
    party_phone: str | None
    date: dt.date
    expected_date: dt.date | None
    lines: list[LineOut]
    pieces: int
    total: Decimal
    notes: str | None
    status: str
    late: bool
    purchase_id: uuid.UUID | None
    purchase_no: str | None
    closed_at: dt.datetime | None
    closed_by: str | None
    close_reason: str | None
    created_by: str | None


class OrdersOut(BaseModel):
    rows: list[OrderOut]
    open: int
    received: int
    cancelled: int
    open_total: Decimal


class ReceiveIn(BaseModel):
    purchase_id: uuid.UUID | None = None


class ReasonIn(BaseModel):
    reason: str = Field(min_length=3, max_length=300)


class BillOut(BaseModel):
    id: uuid.UUID
    no: str
    date: dt.date
    total: Decimal


@router.get("", response_model=OrdersOut)
def orders(
    ctx: Cost,
    db: DB,
    status: str | None = Query(default=None, pattern="^(open|received|cancelled)$"),
    party_id: uuid.UUID | None = None,
    q: str | None = Query(default=None, max_length=60),
    limit: int = Query(default=200, ge=1, le=500),
):
    return service.listing(db, ctx.shop_id, status=status, party_id=party_id, q=q, limit=limit)


@router.post("", response_model=OrderOut, status_code=201)
def create(data: OrderIn, ctx: Cost, db: DB):
    return service.out(db, service.create(db, ctx.shop_id, ctx.id, data))


@router.get("/{order_id}", response_model=OrderOut)
def one(order_id: uuid.UUID, ctx: Cost, db: DB):
    return service.out(db, service.get(db, ctx.shop_id, order_id))


@router.put("/{order_id}", response_model=OrderOut)
def update(order_id: uuid.UUID, data: OrderIn, ctx: Cost, db: DB):
    return service.out(db, service.update(db, ctx.shop_id, ctx.id, order_id, data))


@router.get("/{order_id}/bills", response_model=list[BillOut])
def bills(order_id: uuid.UUID, ctx: Cost, db: DB):
    return service.bills_of(db, ctx.shop_id, order_id)


@router.post("/{order_id}/receive", response_model=OrderOut)
def receive(order_id: uuid.UUID, data: ReceiveIn, ctx: Cost, db: DB):
    return service.out(db, service.receive(db, ctx.shop_id, ctx.id, order_id, data.purchase_id))


@router.post("/{order_id}/cancel", response_model=OrderOut)
def cancel(order_id: uuid.UUID, data: ReasonIn, ctx: Cost, db: DB):
    return service.out(db, service.cancel(db, ctx.shop_id, ctx.id, order_id, data.reason))


@router.post("/{order_id}/reopen", response_model=OrderOut)
def reopen(order_id: uuid.UUID, ctx: Cost, db: DB):
    return service.out(db, service.reopen(db, ctx.shop_id, ctx.id, order_id))
