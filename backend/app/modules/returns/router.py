import datetime as dt
import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Query
from fastapi.responses import HTMLResponse

from app.core import access
from app.core.idempotency import IdemKey
from app.core.idempotency import run as idempotent
from app.core.permissions import Cap
from app.core.tenancy import DB, Ctx, require_cap
from app.modules.returns import preview, service
from app.modules.returns.models import ReturnKind
from app.modules.returns.schemas import (
    PurchaseReturnIn,
    ReturnDetailsIn,
    ReturnOut,
    ReturnReplaceIn,
    SaleReturnIn,
)
from app.modules.sales.schemas import VoidIn
from app.modules.shopaudit.router import plain

router = APIRouter(prefix="/api/v1/returns", tags=["returns"])
Transact = Annotated[Ctx, Depends(require_cap(Cap.TRANSACT))]


@router.post("/sale", response_model=ReturnOut, status_code=201)
def sale_return(data: SaleReturnIn, ctx: Transact, db: DB, idem: IdemKey = None):
    if data.preview_token:
        preview.check_token(data.preview_token, preview.sale_token(db, ctx.shop_id, data))
    # owner 2026-11-10: a double tap or a retry never posts it twice
    return idempotent(
        db,
        ctx.shop_id,
        idem,
        "returns",
        lambda: service.to_out(db, service.sale_return(db, ctx.shop_id, ctx.id, data)),
    )


@router.post("/purchase", response_model=ReturnOut, status_code=201)
def purchase_return(data: PurchaseReturnIn, ctx: Transact, db: DB, idem: IdemKey = None):
    if data.preview_token:
        preview.check_token(data.preview_token, preview.purchase_token(db, ctx.shop_id, data))
    # ADR-101: like a customer's return, a double tap or a retry never posts it twice
    return idempotent(
        db,
        ctx.shop_id,
        idem,
        "returns",
        lambda: service.to_out(db, service.purchase_return(db, ctx.shop_id, ctx.id, data)),
    )


# ---- previews (owner 2026-11-18, ADR-102): what it will do, before it is done -------------------
# Each runs the real posting without committing and rolls it back: nothing is written.


@router.post("/sale/preview")
def preview_sale(data: SaleReturnIn, ctx: Transact, db: DB):
    return plain(preview.sale(db, ctx.shop_id, ctx, data))


@router.post("/purchase/preview")
def preview_purchase(data: PurchaseReturnIn, ctx: Transact, db: DB):
    return plain(preview.purchase(db, ctx.shop_id, ctx, data))


@router.get("", response_model=list[ReturnOut])
def list_returns(
    ctx: Ctx,
    db: DB,
    kind: ReturnKind | None = None,
    party_id: uuid.UUID | None = None,
    limit: int = Query(default=100, le=500),
):
    rows = service.list_returns(db, ctx.shop_id, kind=kind, party_id=party_id, limit=limit)
    return [service.to_out(db, r) for r in access.todays(ctx, rows)]  # ADR-146


@router.get("/report")
def report(ctx: Ctx, db: DB, date_from: dt.date | None = None, date_to: dt.date | None = None):
    """owner 2026-11-17 (ADR-097): every return of the period with all its details and the
    totals — customers' returns and returns to suppliers (default: this month)"""
    from app.core.clock import today as shop_today
    from app.core.errors import ValidationFailed
    from app.modules.returns import report as rep
    from app.modules.shopaudit.router import plain

    d_to = date_to or shop_today()
    d_from = date_from or d_to.replace(day=1)
    if d_from > d_to or (d_to - d_from).days > 3700:
        raise ValidationFailed(
            code="bad_period", message_en="Check the dates", message_ur="تاریخیں دیکھیں"
        )
    return plain(rep.report(db, ctx.shop_id, d_from, d_to, ctx.can(Cap.VIEW_COST)))


def _ledger(ctx, db, side, date_from, date_to, party_id, who, brand, model, q) -> dict:
    from app.core.clock import today as shop_today
    from app.core.errors import ValidationFailed
    from app.modules.returns import ledger as led

    if side == "purchase":
        ctx.require(Cap.VIEW_COST)  # what the shop paid: for a login that may see cost
    d_to = date_to or shop_today()
    d_from = access.since(ctx, date_from or d_to.replace(day=1))  # ADR-146
    if d_from > d_to or (d_to - d_from).days > 3700:
        raise ValidationFailed(
            code="bad_period", message_en="Check the dates", message_ur="تاریخیں دیکھیں"
        )
    return led.ledger(
        db,
        ctx.shop_id,
        ctx,
        side,
        d_from,
        d_to,
        party_id=party_id,
        who=who,
        brand=brand,
        model=model,
        q=q,
    )


Side = Annotated[str, Query(pattern="^(sale|purchase)$")]
WhoQ = Annotated[str, Query(pattern="^(all|dealer|customer)$")]
Text80 = Annotated[str | None, Query(max_length=80)]


@router.get("/ledger")
def returns_ledger(
    ctx: Ctx,
    db: DB,
    side: Side = "sale",
    date_from: dt.date | None = None,
    date_to: dt.date | None = None,
    party_id: uuid.UUID | None = None,
    who: WhoQ = "all",
    brand: Text80 = None,
    model: Text80 = None,
    q: Text80 = None,
):
    """shopkeepers 2026-12-02 (ADR-160): the sale-returns list or the purchase-returns list of a
    period, filtered, with its totals, by brand and model, and by person with the balance now"""
    return plain(_ledger(ctx, db, side, date_from, date_to, party_id, who, brand, model, q))


@router.get("/ledger/sheet")
def returns_ledger_sheet(
    ctx: Ctx,
    db: DB,
    format: Annotated[str, Query(pattern="^(csv|xlsx|pdf)$")] = "pdf",
    lang: Annotated[str | None, Query(pattern="^(en|ur)$")] = None,
    side: Side = "sale",
    date_from: dt.date | None = None,
    date_to: dt.date | None = None,
    party_id: uuid.UUID | None = None,
    who: WhoQ = "all",
    brand: Text80 = None,
    model: Text80 = None,
    q: Text80 = None,
):
    """the same list as a file: the A4 page (pdf), Excel or CSV — whole, or as filtered"""
    from app.modules.exports.router import _file
    from app.modules.returns import ledger as led

    data = _ledger(ctx, db, side, date_from, date_to, party_id, who, brand, model, q)
    head, rows, title = led.sheet(data, lang == "ur")
    return _file(format, ctx, db, lang, f"{side}-returns", head, rows, title=title)


@router.get("/candidates")
def candidates(
    ctx: Transact,
    db: DB,
    mode: Annotated[str, Query(pattern="^(sale|purchase)$")] = "sale",
    q: Annotated[str | None, Query(max_length=80)] = None,
    who: Annotated[str, Query(pattern="^(all|dealer|customer)$")] = "all",
    party_id: uuid.UUID | None = None,
):
    """shopkeepers 2026-12-01 (ADR-158): what can come back — sold lines not yet returned, or
    bought goods still in the shop — for the Return screen's search. The purchases side shows
    costs, so it is for a login that may see cost."""
    from app.modules.returns import candidates as cand

    if mode == "purchase":
        ctx.require(Cap.VIEW_COST)
        return plain(cand.bought(db, ctx.shop_id, q, who, party_id=party_id))
    return plain(
        cand.sold(db, ctx.shop_id, q, who, party_id=party_id, can_cost=ctx.can(Cap.VIEW_COST))
    )


@router.get("/{return_id}", response_model=ReturnOut)
def get(return_id: uuid.UUID, ctx: Ctx, db: DB):
    return service.to_out(db, service.get_return(db, ctx.shop_id, return_id))


@router.get("/{return_id}/receipt", response_class=HTMLResponse)
def receipt(
    return_id: uuid.UUID,
    ctx: Ctx,
    db: DB,
    format: Annotated[str, Query(pattern="^(thermal|a4)$")] = "thermal",
    lang: Annotated[str | None, Query(pattern="^(en|ur)$")] = None,
):
    """owner 2026-12-02 (ADR-161): the return's slip to hand over — 80 mm or A4, in the shop's
    language"""
    from app.modules.returns import slip

    return HTMLResponse(slip.page(db, ctx, return_id, format, lang))


@router.post("/{return_id}/void", response_model=ReturnOut)
def void(return_id: uuid.UUID, data: VoidIn, ctx: Ctx, db: DB, preview_token: str | None = None):
    """owner 2026-11-15 (ADR-090): undo a return entered by mistake"""
    if preview_token:  # ADR-102
        preview.check_token(preview_token, preview.undo_token(db, ctx.shop_id, return_id))
    return service.to_out(db, service.void_return(db, ctx.shop_id, ctx, return_id, data.reason))


@router.patch("/{return_id}", response_model=ReturnOut)
def edit_details(return_id: uuid.UUID, data: ReturnDetailsIn, ctx: Ctx, db: DB):
    """ADR-101: correct the reason / note of a return (owner or manager); nothing else moves"""
    return service.to_out(db, service.edit_details(db, ctx.shop_id, ctx, return_id, data))


@router.post("/{return_id}/replace", response_model=ReturnOut, status_code=201)
def replace(return_id: uuid.UUID, data: ReturnReplaceIn, ctx: Ctx, db: DB, idem: IdemKey = None):
    if data.preview_token:
        preview.check_token(data.preview_token, preview.undo_token(db, ctx.shop_id, return_id))
    """ADR-101: undo a wrong return and enter the right one in one step (owner or manager)"""
    return idempotent(
        db,
        ctx.shop_id,
        idem,
        "returns",
        lambda: service.to_out(db, service.replace_return(db, ctx.shop_id, ctx, return_id, data)),
    )


@router.get("/{return_id}/void-preview")
def preview_undo(return_id: uuid.UUID, ctx: Ctx, db: DB):
    """ADR-102: what undoing this return will put back (owner or manager)"""
    return plain(preview.undo(db, ctx.shop_id, ctx, return_id))


@router.post("/{return_id}/replace/preview")
def preview_replace(return_id: uuid.UUID, data: ReturnReplaceIn, ctx: Ctx, db: DB):
    """ADR-102: what correcting this return will do — the undo and the new entry together"""
    return plain(preview.replace(db, ctx.shop_id, ctx, return_id, data))
