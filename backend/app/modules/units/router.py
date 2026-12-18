import datetime as dt
import uuid
from decimal import Decimal

from fastapi import APIRouter, Query
from fastapi.responses import HTMLResponse, Response
from pydantic import BaseModel, Field

from app.core.permissions import Cap
from app.core.tenancy import DB, Ctx
from app.modules.units import service

router = APIRouter(prefix="/api/v1", tags=["units"])


def _plain(v):
    """Decimals as fixed strings, dates as ISO: the same shape the other money endpoints use."""
    if isinstance(v, Decimal):
        return f"{v:.2f}"
    if isinstance(v, dt.datetime | dt.date):
        return v.isoformat()
    if isinstance(v, uuid.UUID):
        return str(v)
    if isinstance(v, dict):
        return {k: _plain(x) for k, x in v.items()}
    if isinstance(v, list | tuple):
        return [_plain(x) for x in v]
    return v


@router.get("/devices/{device_id}/money")
def device_money(device_id: uuid.UUID, ctx: Ctx, db: DB):
    """One phone's money story: purchase side, sale side, payments, margin, timeline."""
    return _plain(service.device_money(db, ctx.shop_id, device_id, can_cost=ctx.can(Cap.VIEW_COST)))


class ExpenseIn(BaseModel):
    amount: Decimal = Field(gt=0)
    kind: str = Field(max_length=40)  # one of the kinds, or the key of the shop's own category
    pta_approved: bool = False  # with "pta_tax": the phone is PTA approved from now on
    note: str | None = Field(default=None, max_length=200)
    cash_account_id: uuid.UUID | None = None


class UndoIn(BaseModel):
    reason: str = Field(min_length=3, max_length=200)


@router.post("/devices/{device_id}/expenses", status_code=201)
def add_unit_expense(device_id: uuid.UUID, data: ExpenseIn, ctx: Ctx, db: DB):
    """Mock-ups 17 / 20: money spent on the unit after its purchase, added to its cost (owner /
    manager — it is cost)."""
    from app.modules.devices import expenses

    ctx.require(Cap.VIEW_COST)
    ctx.require(Cap.TRANSACT)
    return _plain(
        expenses.add_expense(
            db,
            ctx.shop_id,
            ctx.id,
            device_id,
            amount=data.amount,
            kind=data.kind,
            note=(data.note or "").strip() or None,
            cash_account_id=data.cash_account_id,
            pta_approved=data.pta_approved,
        )
    )


@router.post("/devices/{device_id}/expenses/{group_id}/undo")
def undo_unit_expense(device_id: uuid.UUID, group_id: uuid.UUID, data: UndoIn, ctx: Ctx, db: DB):
    """an expense undone by a reversing entry with a reason, while the unit is still the shop's"""
    from app.modules.devices import expenses

    ctx.require(Cap.VIEW_COST)
    ctx.require(Cap.TRANSACT)
    return _plain(expenses.undo_expense(db, ctx.shop_id, ctx.id, device_id, group_id, data.reason))


@router.get("/devices/{device_id}/ledger-sheet")
def device_ledger_sheet(
    device_id: uuid.UUID,
    ctx: Ctx,
    db: DB,
    format: str = Query(default="html", pattern="^(html|csv)$"),
    lang: str | None = Query(default=None, pattern="^(en|ur)$"),
):
    """Mock-up 20: the unit's own ledger as an A4 sheet (or CSV) — owner / manager only, it is cost."""
    from app.modules.units import ledger

    ctx.require(Cap.VIEW_COST)
    if format == "csv":
        return Response(
            content=ledger.sheet_csv(db, ctx.shop_id, device_id),
            media_type="text/csv; charset=utf-8",
            headers={"Content-Disposition": 'attachment; filename="item-ledger.csv"'},
        )
    return HTMLResponse(ledger.sheet_html(db, ctx.shop_id, device_id, lang))


@router.get("/parties/{party_id}/khata")
def party_khata(party_id: uuid.UUID, ctx: Ctx, db: DB):
    """Mock-up 21: a person's khata beside its statement — their phones and where each is now, by
    brand and model, money by channel, the old balance, the next promised date. Read-only."""
    from app.modules.units import khata

    return _plain(khata.party_khata(db, ctx.shop_id, party_id, can_cost=ctx.can(Cap.VIEW_COST)))


@router.get("/parties/{party_id}/khata-report", response_class=HTMLResponse)
def party_khata_report(
    party_id: uuid.UUID,
    ctx: Ctx,
    db: DB,
    date_from: dt.date | None = None,
    date_to: dt.date | None = None,
    sections: str | None = None,
    profit: bool = False,
    lang: str | None = Query(default=None, pattern="^(en|ur)$"),
    hide: str | None = Query(default=None, max_length=900, pattern=r"^[A-Za-z.,]*$"),
    state: str | None = Query(default=None, max_length=60, pattern=r"^[a-z_,]*$"),
):
    """Mock-up 21: the full ledger report as an A4 page — the period, the sections ticked; cost and
    profit only for those who may see cost. `state` (ADR-186): only the phones in the shop, sold,
    returned, moved or sold to them."""
    from app.modules.units import khata

    return khata.report_html(
        db,
        ctx.shop_id,
        party_id,
        date_from=date_from,
        date_to=date_to,
        sections=sections,
        profit=profit and ctx.can(Cap.VIEW_PROFIT),
        lang=lang,
        can_cost=ctx.can(Cap.VIEW_COST),
        hide=hide,
        state=state,
    )


@router.get("/parties/{party_id}/units")
def party_units(party_id: uuid.UUID, ctx: Ctx, db: DB):
    """Every phone bought from / sold to this person, with what is still owed either way."""
    return _plain(service.party_units(db, ctx.shop_id, party_id, can_cost=ctx.can(Cap.VIEW_COST)))


@router.get("/payments/{payment_id}/receipt", response_class=HTMLResponse)
def payment_receipt(
    payment_id: uuid.UUID,
    ctx: Ctx,
    db: DB,
    format: str = Query(default="thermal", pattern="^(thermal|a4)$"),
    lang: str | None = Query(default=None, pattern="^(en|ur)$"),
    design: str | None = Query(default=None, max_length=20),
):
    return service.payment_receipt_html(db, ctx.shop_id, payment_id, format, lang, design)
