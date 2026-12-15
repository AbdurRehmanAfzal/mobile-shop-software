import datetime as dt
import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Query

from app.core.idempotency import IdemKey
from app.core.idempotency import run as idempotent
from app.core.permissions import Cap
from app.core.tenancy import DB, Ctx, require_cap
from app.modules.expenses import service, shares, stats
from app.modules.expenses.schemas import (
    CategoryCreate,
    CategoryOut,
    CategoryUpdate,
    DayCloseIn,
    DayCloseOut,
    DayPreviewOut,
    DayRecountIn,
    ExpenseCreate,
    ExpenseOut,
    StatsOut,
    VoidIn,
)

router = APIRouter(prefix="/api/v1/expenses", tags=["expenses"])
Exp = Annotated[Ctx, Depends(require_cap(Cap.EXPENSES))]
Reports = Annotated[Ctx, Depends(require_cap(Cap.REPORTS_ALL))]


@router.get("/categories", response_model=list[CategoryOut])
def categories(ctx: Ctx, db: DB):
    return service.list_categories(db, ctx.shop_id)


@router.post("/categories", response_model=CategoryOut, status_code=201)
def create_category(data: CategoryCreate, ctx: Exp, db: DB):
    return service.create_category(db, ctx.shop_id, ctx.id, data)


@router.get("", response_model=list[ExpenseOut])
def list_expenses(
    ctx: Exp,
    db: DB,
    date_from: dt.date | None = None,
    date_to: dt.date | None = None,
    category_id: uuid.UUID | None = None,
    partner_id: uuid.UUID | None = None,
    limit: int = Query(default=100, le=500),
):
    rows = service.list_expenses(
        db,
        ctx.shop_id,
        date_from=date_from,
        date_to=date_to,
        category_id=category_id,
        partner_id=partner_id,
        limit=limit,
    )
    held = shares.by_expense(db, ctx.shop_id, [e.id for e in rows])
    return [service.to_out(db, e, held) for e in rows]


@router.post("", response_model=ExpenseOut, status_code=201)
def create_expense(data: ExpenseCreate, ctx: Exp, db: DB, idem: IdemKey = None):
    return idempotent(
        db,
        ctx.shop_id,
        idem,
        "expenses",
        lambda: service.to_out(db, service.create_expense(db, ctx.shop_id, ctx.id, data)),
    )


@router.get("/stats", response_model=StatsOut)
def expense_stats(
    ctx: Reports,
    db: DB,
    date_from: dt.date | None = None,
    date_to: dt.date | None = None,
    category_id: uuid.UUID | None = None,
    partner_id: uuid.UUID | None = None,
    unmarked: bool = False,
):
    """ADR-173: what was spent in a period, by category, by day and by partner. Read-only."""
    return stats.stats(
        db,
        ctx.shop_id,
        date_from=date_from,
        date_to=date_to,
        category_id=category_id,
        partner_id=partner_id,
        unmarked=unmarked,
    )


@router.get("/day-close/preview", response_model=DayPreviewOut)
def day_preview(
    ctx: Exp, db: DB, cash_account_id: uuid.UUID | None = None, date: dt.date | None = None
):
    return service.day_preview(db, ctx.shop_id, cash_account_id, date)


@router.post("/day-close", response_model=DayCloseOut, status_code=201)
def close_day(data: DayCloseIn, ctx: Exp, db: DB):
    return service.close_day(db, ctx.shop_id, ctx.id, data)


@router.get("/day-close", response_model=list[DayCloseOut])
def day_closes(ctx: Exp, db: DB, limit: int = Query(default=60, le=365)):
    return service.list_day_closes(db, ctx.shop_id, limit)


@router.patch("/day-close/{close_id}", response_model=DayCloseOut)
def recount_day(close_id: uuid.UUID, data: DayRecountIn, ctx: Exp, db: DB):
    """ADR-177: the cash of a closed day was counted wrongly — owner / manager"""
    return service.recount_day(db, ctx.shop_id, ctx, close_id, data.counted, data.notes)


@router.post("/day-close/{close_id}/reopen", status_code=204)
def reopen_day(close_id: uuid.UUID, data: VoidIn, ctx: Exp, db: DB):
    """ADR-177: a day closed by mistake is opened again — owner / manager, with a reason"""
    service.reopen_day(db, ctx.shop_id, ctx, close_id, data.reason)


@router.get("/{expense_id}", response_model=ExpenseOut)
def get_expense(expense_id: uuid.UUID, ctx: Exp, db: DB):
    return service.to_out(db, service.get_expense(db, ctx.shop_id, expense_id))


@router.post("/{expense_id}/void", response_model=ExpenseOut)
def void(expense_id: uuid.UUID, data: VoidIn, ctx: Exp, db: DB):
    return service.to_out(db, service.void_expense(db, ctx.shop_id, ctx, expense_id, data.reason))


@router.patch("/categories/{category_id}", response_model=CategoryOut)
def update_category(category_id: uuid.UUID, data: CategoryUpdate, ctx: Exp, db: DB):
    return service.update_category(db, ctx.shop_id, ctx.id, category_id, data.name)


@router.delete("/categories/{category_id}")
def delete_category(category_id: uuid.UUID, ctx: Exp, db: DB):
    return {"result": service.delete_category(db, ctx.shop_id, ctx.id, category_id)}


@router.put("/{expense_id}", response_model=ExpenseOut)
def edit_expense(expense_id: uuid.UUID, data: ExpenseCreate, ctx: Exp, db: DB):
    return service.to_out(db, service.edit_expense(db, ctx.shop_id, ctx, expense_id, data))
