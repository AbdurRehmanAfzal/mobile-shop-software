"""Why a figure says what it says (shopkeepers 2026-12-15, ADR-178).

A shopkeeper sees "Cash & bank −15,959,700" and thinks the shop is losing money. Three figures of
the home screen can go below zero and each for its own reason; `explain` takes one apart into
signed steps that add up to exactly the figure on the card, and gives the facts the app needs to
say in plain words whether it is a loss at all and what would put it right:

* ``profit``    — margin on what was sold, less expenses. The only one that speaks of a loss.
* ``in_hand``   — money in less money out in the period. Stock bought is money out, not a loss.
* ``cash_bank`` — the balance of the money accounts now. Real cash cannot be below zero, so a minus
  always means an entry is missing or wrong.

Read-only, from the ledger and the documents, with the same rules as the cards themselves
(`tests/test_why_figures.py` pins that they agree). The server sends facts, never words.
"""

import datetime as dt
import uuid
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.clock import local_date, local_day
from app.core.clock import today as shop_today
from app.db.base import ZERO
from app.modules.ledger.models import CashAccount, LedgerEntry, LedgerGroup
from app.modules.ledger.service import cash_balance, money
from app.modules.reports import accounts, service

FIGURES = ("profit", "in_hand", "cash_bank")
REV = "reversal:"
# what a movement of money was for; one that is not listed is "other"
_STOCK = {
    "purchase",
    "purchase_cost_change",
    "purchase_paid_change",
    "purchase_return",
    "unit_expense",
}
_REPAIR = {"repair", "repair_advance", "repair_bill", "repair_cost", "repair_lab"}


def _reason(doc: str, came: bool) -> str:
    """`came` = the original movement was money in (a reversal is read as its original)"""
    if doc == "invoice":
        return "sales"
    if doc == "payment":
        return "received" if came else "paid_people"
    if doc in _STOCK:
        return "stock"
    if doc in _REPAIR:
        return "repairs"
    if doc in ("sale_return", "exchange_refund"):
        return "returns"
    if doc == "expense":
        return "expenses"
    if doc == "lending":
        return "lending_in" if came else "lending_out"
    if doc == "transfer":
        return "transfer"
    if doc == "owner_money":
        return "owner_money"
    return "other"


def _active(db: Session, shop_id: uuid.UUID) -> list[CashAccount]:
    return list(
        db.scalars(
            select(CashAccount)
            .where(CashAccount.shop_id == shop_id, CashAccount.is_active.is_(True))
            .order_by(CashAccount.is_default.desc(), CashAccount.name)
        ).all()
    )


def _moves(db: Session, shop_id: uuid.UUID, ids: list, span: tuple[dt.date, dt.date] | None):
    """Net money per reason through these accounts. A cancelled entry and its reversal meet in the
    same reason, so what was deleted does not show up twice."""
    stmt = (
        select(
            LedgerGroup.document_type,
            func.coalesce(func.sum(LedgerEntry.debit), 0),
            func.coalesce(func.sum(LedgerEntry.credit), 0),
        )
        .join(LedgerGroup, LedgerGroup.id == LedgerEntry.group_id)
        .where(LedgerEntry.shop_id == shop_id, LedgerEntry.cash_account_id.in_(ids))
        .group_by(LedgerGroup.document_type)
    )
    if span:
        day = local_day(LedgerEntry.at)
        stmt = stmt.where(day >= span[0], day <= span[1])
    out: dict[str, Decimal] = {}
    for doc, dr, cr in db.execute(stmt).all():
        back = doc.startswith(REV)
        base = doc.removeprefix(REV)
        for amount, came in ((money(dr), not back), (-money(cr), back)):
            k = _reason(base, came)
            out[k] = money(out.get(k, ZERO) + amount)
    return out


def _biggest(db: Session, shop_id: uuid.UUID, ids: list, span, limit: int = 6) -> list[dict]:
    """the largest payments out that still stand — where a wrong entry is most worth looking for"""
    stmt = (
        select(LedgerEntry, LedgerGroup, CashAccount)
        .join(LedgerGroup, LedgerGroup.id == LedgerEntry.group_id)
        .join(CashAccount, CashAccount.id == LedgerEntry.cash_account_id)
        .where(
            LedgerEntry.shop_id == shop_id,
            LedgerEntry.cash_account_id.in_(ids),
            LedgerEntry.credit > 0,
            LedgerGroup.reversed_by_group_id.is_(None),
            LedgerGroup.reverses_group_id.is_(None),
            LedgerGroup.document_type != "transfer",
        )
        .order_by(LedgerEntry.credit.desc(), LedgerEntry.at.desc())
        .limit(limit)
    )
    if span:
        day = local_day(LedgerEntry.at)
        stmt = stmt.where(day >= span[0], day <= span[1])
    return [
        {
            "reason": _reason(g.document_type, False),
            "document_type": g.document_type,
            "document_id": g.document_id,
            "text": g.memo or e.memo,
            "date": local_date(e.at),
            "account": a.name,
            "account_ur": a.name_ur or a.name,
            "amount": money(e.credit),
        }
        for e, g, a in db.execute(stmt).all()
    ]


def _position(db: Session, shop_id: uuid.UUID) -> dict:
    """what the shop has and owes today, and its profit since the first entry (the balance sheet)"""
    bs = accounts.balance_sheet(db, shop_id, shop_today())

    def pick(rows, test):
        return money(sum((r["amount"] for r in rows if test(r)), ZERO))

    cash = pick(bs["assets"], lambda r: r["group"] == "cash")
    get = pick(bs["assets"], lambda r: r["key"] == "receivable")
    give = pick(bs["liabilities"], lambda r: r["key"] == "payable")
    stock = pick(bs["assets"], lambda r: r["key"] == "inventory")
    net = money(bs["total_assets"] - bs["total_liabilities"])
    return {
        "cash": cash,
        "to_get": get,
        "stock": stock,
        "to_give": give,
        "other": money(net - (cash + get + stock - give)),
        "net": net,
        "profit_ever": pick(bs["owner"], lambda r: r["key"] == "profit"),
    }


def _profit(db: Session, shop_id: uuid.UUID, d_from: dt.date, d_to: dt.date) -> dict:
    from app.modules.expenses.service import list_categories

    p = service.profit_and_loss(db, shop_id, d_from, d_to)
    names = {c["key"]: (c["name"], c["name_ur"]) for c in list_categories(db, shop_id)}
    expenses = [
        {
            "key": k,
            "name": names.get(k, (k.replace("_", " ").capitalize(), None))[0],
            "name_ur": names.get(k, (None, None))[1],
            "amount": v,
        }
        for k, v in sorted(p["expenses"].items(), key=lambda kv: -kv[1])
    ]
    cache: dict = {}
    losses = []
    for ln, day in service._sold_lines(db, shop_id, d_from, d_to):
        made = money(ln.line_total - ln.tax_share - ln.cost)
        if made < ZERO:
            losses.append(
                {
                    "invoice_id": ln.invoice_id,
                    "device_id": ln.device_id,
                    "name": service._line_name(db, ln, cache)[1],
                    "date": day,
                    "sold": money(ln.line_total - ln.tax_share),
                    "cost": money(ln.cost),
                    "loss": -made,
                }
            )
    losses.sort(key=lambda x: -x["loss"])
    return {
        "amount": p["net_profit"],
        "steps": [
            {"key": "net_sales", "amount": p["net_sales"]},
            {"key": "cogs", "amount": -p["cogs"]},
            {"key": "repair_income", "amount": p["repair_income"]},
            {"key": "other_income", "amount": p["other_income"]},
            {"key": "shop_expenses", "amount": -p["total_expenses"]},
        ],
        "margin": p["gross_profit"],
        "expenses": expenses,
        "losses": losses[:6],
        "losses_count": len(losses),
        "losses_total": money(sum((x["loss"] for x in losses), ZERO)),
    }


def explain(
    db: Session,
    shop_id: uuid.UUID,
    figure: str,
    d_from: dt.date,
    d_to: dt.date,
    *,
    can_profit: bool,
    can_position: bool,
) -> dict:
    out: dict = {
        "figure": figure,
        "date_from": d_from,
        "date_to": d_to,
        "margin": None,
        "expenses": [],
        "losses": [],
        "losses_count": 0,
        "losses_total": ZERO,
        "accounts": [],
        "biggest": [],
        "position": None,
    }
    if figure == "profit":
        out |= _profit(db, shop_id, d_from, d_to)
    else:
        active = _active(db, shop_id)
        ids = [a.id for a in active]
        span = (d_from, d_to) if figure == "in_hand" else None
        steps = _moves(db, shop_id, ids, span)
        rows = []
        for a in active:
            rows.append(
                {
                    "id": a.id,
                    "name": a.name,
                    "name_ur": a.name_ur or a.name,
                    "opening": money(a.opening_balance),
                    "balance": cash_balance(db, shop_id, a.id),
                }
            )
        if figure == "cash_bank":
            steps["opening"] = money(sum((r["opening"] for r in rows), ZERO))
        order = (
            "opening",
            "sales",
            "received",
            "owner_money",
            "lending_in",
            "repairs",
            "stock",
            "paid_people",
            "expenses",
            "lending_out",
            "returns",
            "transfer",
            "other",
        )
        out["steps"] = [{"key": k, "amount": steps[k]} for k in order if k in steps]
        out["amount"] = money(sum((s["amount"] for s in out["steps"]), ZERO))
        out["accounts"] = rows
        out["biggest"] = _biggest(db, shop_id, ids, span)
    # a step of nothing says nothing — but "no opening money was ever written" is the answer itself
    out["steps"] = [s for s in out["steps"] if s["amount"] != ZERO or s["key"] == "opening"]
    if can_position:
        out["position"] = _position(db, shop_id)
        if not can_profit:
            out["position"]["profit_ever"] = None
    return out
