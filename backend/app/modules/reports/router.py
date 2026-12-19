import datetime as dt
from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, Depends, Query

from app.core import access
from app.core.clock import today as shop_today
from app.core.errors import ValidationFailed
from app.core.permissions import Cap
from app.core.tenancy import DB, Ctx, require_cap
from app.modules.reports import accounts, service, why
from app.modules.reports.schemas import WhyOut

router = APIRouter(prefix="/api/v1/reports", tags=["reports"])
Reports = Annotated[Ctx, Depends(require_cap(Cap.REPORTS_ALL))]


def _money(v):
    """Serialise Decimals as "1234.00" strings like every other endpoint."""
    if isinstance(v, Decimal):
        return f"{v:.2f}"
    if isinstance(v, dict):
        return {k: _money(x) for k, x in v.items()}
    if isinstance(v, list):
        return [_money(x) for x in v]
    return v


def _range(date_from: dt.date | None, date_to: dt.date | None) -> tuple[dt.date, dt.date]:
    today = shop_today()
    d_from, d_to = date_from or today.replace(day=1), date_to or today
    _check_range(d_from, d_to)
    return d_from, d_to


def _check_range(d_from: dt.date, d_to: dt.date) -> None:
    if d_from > d_to:
        raise ValidationFailed(
            code="bad_date_range",
            message_en="The 'from' date must be on or before the 'to' date",
            message_ur="شروع کی تاریخ آخری تاریخ سے پہلے ہونی چاہیے",
        )


@router.get("/overview/export")
def overview_export(
    ctx: Reports,
    db: DB,
    date_from: dt.date | None = None,
    date_to: dt.date | None = None,
    format: Annotated[str, Query(pattern="^(pdf|xlsx)$")] = "pdf",
    lang: Annotated[str | None, Query(pattern="^(en|ur|roman)$")] = None,
):
    """owner 2026-11-15 (ADR-084): the business overview as a detailed A4 report / Excel"""
    from app.modules.reports.overview_report import render

    today = shop_today()
    d_from = date_from or today
    d_to = date_to or d_from
    _check_range(d_from, d_to)
    return render(db, ctx, d_from, d_to, ctx.can(Cap.VIEW_COST), format, lang == "ur")


@router.get("/overview")
def overview(
    ctx: Reports, db: DB, date_from: dt.date | None = None, date_to: dt.date | None = None
):
    """owner 2026-11-14 (ADR-076): the business overview — every figure of the period on one
    screen (default: today), with this month's sales / expenses alongside; read-only"""
    from app.modules.reports.overview import overview as build

    today = shop_today()
    d_from = date_from or today
    d_to = date_to or d_from
    _check_range(d_from, d_to)
    return _money(build(db, ctx.shop_id, d_from, d_to, ctx.can(Cap.VIEW_COST)))


@router.get("/dashboard")
def dashboard(ctx: Ctx, db: DB):
    out = service.dashboard(db, ctx.shop_id, ctx.can(Cap.VIEW_COST))
    return _money(access.no_profit(ctx, out))  # ADR-146


@router.get("/trends")
def trends(ctx: Ctx, db: DB, days: Annotated[int, Query()] = 7):
    """owner 2026-11-17 (ADR-096): day-by-day sales, purchases, profit / loss and to get / to
    give for the graphs on the home screen and the business overview; 7 or 30 days"""
    from app.modules.reports import trends as tr

    if days not in tr.RANGES:
        raise ValidationFailed(
            code="bad_range", message_en="Choose 7 or 30 days", message_ur="7 یا 30 دن چنیں"
        )
    out = tr.trends(db, ctx.shop_id, days, ctx.can(Cap.VIEW_COST))
    for r in out["rows"]:
        r["date"] = r["date"].isoformat()
    out["date_from"], out["date_to"] = out["date_from"].isoformat(), out["date_to"].isoformat()
    return _money(access.no_profit(ctx, out))  # ADR-146


@router.get("/price-changes")
def price_changes(
    ctx: Annotated[Ctx, Depends(require_cap(Cap.REPORTS_ALL))],
    db: DB,
    date_from: dt.date | None = None,
    date_to: dt.date | None = None,
):
    """Owner 2026-10-30: asking-price changes and sales under the asking price, by person."""
    d_from, d_to = _range(date_from, date_to)
    return _money(service.price_changes(db, ctx.shop_id, d_from, d_to, ctx.can(Cap.VIEW_COST)))


@router.get("/profit-loss")
def profit_loss(
    ctx: Reports, db: DB, date_from: dt.date | None = None, date_to: dt.date | None = None
):
    return _money(service.profit_and_loss(db, ctx.shop_id, *_range(date_from, date_to)))


@router.get("/why", response_model=WhyOut)
def why_figure(
    ctx: Reports,
    db: DB,
    figure: Annotated[str, Query(pattern="^(profit|in_hand|cash_bank)$")],
    date_from: dt.date | None = None,
    date_to: dt.date | None = None,
):
    """ADR-178: how a figure of the home screen was made, in steps that add up to it — so a minus
    is understood and put right. `cash_bank` is the balance now; the dates are for the others."""
    ctx.require(Cap.VIEW_COST)
    if figure == "profit":
        ctx.require(Cap.VIEW_PROFIT)
    today = shop_today()
    d_from = date_from or today
    d_to = date_to or d_from
    _check_range(d_from, d_to)
    return why.explain(
        db,
        ctx.shop_id,
        figure,
        d_from,
        d_to,
        can_profit=ctx.can(Cap.VIEW_PROFIT),
        can_position=ctx.can(Cap.VIEW_LEDGER) and ctx.can(Cap.VIEW_DEALER_TOTALS),
    )


@router.get("/cash-flow")
def cash_flow(
    ctx: Reports, db: DB, date_from: dt.date | None = None, date_to: dt.date | None = None
):
    return _money(service.cash_flow(db, ctx.shop_id, *_range(date_from, date_to)))


@router.get("/trial-balance")
def trial_balance(ctx: Reports, db: DB, as_of: dt.date | None = None):
    """every account's balance on the debit or credit side, at the end of `as_of` (default today)"""
    return _money(accounts.trial_balance(db, ctx.shop_id, as_of or shop_today()))


@router.get("/chart-of-accounts")
def chart_of_accounts(ctx: Reports, db: DB, as_of: dt.date | None = None):
    """owner 2026-11-18 (ADR-104): every account the shop has with its balance — the trial
    balance's own lines; each opens into its general ledger"""
    from app.modules.reports import general_ledger as gl

    return _money(gl.accounts(db, ctx.shop_id, as_of or shop_today()))


@router.get("/general-ledger")
def general_ledger(
    ctx: Reports,
    db: DB,
    account: Annotated[str, Query(min_length=2, max_length=80)],
    date_from: dt.date | None = None,
    date_to: dt.date | None = None,
    offset: Annotated[int, Query(ge=0)] = 0,
    limit: Annotated[int, Query(ge=1, le=1000)] = 200,
):
    """owner 2026-11-18 (ADR-104): every line of one account in the period (default: this month),
    with the balance before, the running balance and the totals"""
    from app.modules.reports import general_ledger as gl

    d_to = date_to or shop_today()
    d_from = date_from or d_to.replace(day=1)
    _check_range(d_from, d_to)
    out = gl.ledger(db, ctx.shop_id, account, d_from, d_to, offset=offset, limit=limit)
    for r in out["rows"]:
        r["date"] = r["date"].isoformat() if r["date"] else None
        r["at"] = r["at"].isoformat() if r.get("at") else None
        r["group_id"] = str(r["group_id"]) if r["group_id"] else None
    out["date_from"], out["date_to"] = out["date_from"].isoformat(), out["date_to"].isoformat()
    return _money(out)


@router.get("/balance-sheet")
def balance_sheet(ctx: Reports, db: DB, as_of: dt.date | None = None):
    """what the shop has, what it owes and the owner's share, at the end of `as_of`"""
    return _money(accounts.balance_sheet(db, ctx.shop_id, as_of or shop_today()))


@router.get("/tax")
def tax(ctx: Reports, db: DB, date_from: dt.date | None = None, date_to: dt.date | None = None):
    return _money(service.tax_report(db, ctx.shop_id, *_range(date_from, date_to)))


@router.get("/stock-ageing")
def stock_ageing(ctx: Reports, db: DB):
    return _money(service.stock_ageing(db, ctx.shop_id, ctx.can(Cap.VIEW_COST)))


@router.get("/stock-by-type")
def stock_by_type(ctx: Ctx, db: DB):
    """owner addendum 6: in-stock units per type (count, cost, asking value, used with unchecked lock)"""
    from app.modules.devices.types import stock_by_type as _sbt

    return _money(_sbt(db, ctx.shop_id, ctx.can(Cap.VIEW_COST)))


@router.get("/stock-summary")
def stock_summary(ctx: Ctx, db: DB, category: str | None = None):
    """Stock worth by brand and model (cost for owner/manager, asking price for others).
    ADR-131: `category` keeps the brands to one type of device; `kinds` / `items` feed the cards."""
    return _money(service.stock_summary(db, ctx.shop_id, ctx.can(Cap.VIEW_COST), category=category))


@router.get("/warranty-ending")
def warranty_ending(ctx: Ctx, db: DB, days: int = Query(default=7, ge=1, le=90)):
    """ADR-195: warranties given to customers that end in the next days, and stock whose own
    warranty is running out"""
    from app.modules.reports import warranty

    return warranty.ending(db, ctx.shop_id, days)


@router.get("/day")
def day(
    ctx: Ctx,
    db: DB,
    date: dt.date | None = None,
    date_from: dt.date | None = None,
    date_to: dt.date | None = None,
):
    """Hisaab of a day (`date`, default today) or a period (`date_from`..`date_to`: week, month,
    from-to); profit only with VIEW_COST."""
    d_from = date_from or date or shop_today()
    if not ctx.can(Cap.VIEW_COST):
        # owner 2026-11-13 (ADR-072): a salesman sees today's hisaab only
        d_from, date_to = shop_today(), None
    _check_range(d_from, date_to or d_from)
    out = service.day_report(db, ctx.shop_id, d_from, ctx.can(Cap.VIEW_COST), date_to or d_from)
    return _money(access.no_profit(ctx, out))  # ADR-146


@router.get("/top-sellers")
def top_sellers(
    ctx: Reports, db: DB, date_from: dt.date | None = None, date_to: dt.date | None = None
):
    """What sold the most (phones by model, other items by name); profit with VIEW_COST."""
    return _money(
        service.top_sellers(db, ctx.shop_id, *_range(date_from, date_to), ctx.can(Cap.VIEW_COST))
    )


@router.get("/forecast")
def forecast(ctx: Reports, db: DB):
    """Next 7 days' expected sales and how long each model's stock lasts (an estimate)."""
    return _money(service.forecast(db, ctx.shop_id, shop_today()))
