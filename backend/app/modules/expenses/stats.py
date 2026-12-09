"""The expenses' figures (shopkeepers 2026-12-09, ADR-173): how much was spent in a period, on what,
on which days, and whose it was.

Read-only and derived from the expense documents (cancelled ones left out) — never a second set of
balances. What a partner took for himself ("owner's drawing") is shown apart from what was spent
for the shop, as on the partners' page (ADR-169). A divided expense counts each partner's part.
"""

import datetime as dt
import uuid
from decimal import Decimal

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core.clock import today as shop_today
from app.db.base import ZERO
from app.modules.expenses import shares
from app.modules.expenses.models import Expense, ExpenseCategory, Partner
from app.modules.ledger.service import money

DRAWING = "owner_drawing"
HUNDRED = Decimal(100)
DAYS_SHOWN = 62  # a longer period is shown by month only


def _pct(part: Decimal, whole: Decimal) -> Decimal:
    return (part * HUNDRED / whole).quantize(Decimal("0.1")) if whole else Decimal("0.0")


def _parts(
    db: Session,
    shop_id: uuid.UUID,
    date_from: dt.date,
    date_to: dt.date,
    category_id: uuid.UUID | None,
    partner_id: uuid.UUID | None,
    unmarked: bool,
) -> list[shares.Part]:
    stmt = select(Expense).where(
        Expense.shop_id == shop_id,
        Expense.status != "voided",
        Expense.date >= date_from,
        Expense.date <= date_to,
    )
    if category_id:
        stmt = stmt.where(Expense.category_id == category_id)
    if partner_id:
        stmt = stmt.where(shares.has_partner(partner_id))
    rows = list(db.scalars(stmt.order_by(Expense.date, Expense.created_at)).all())
    parts = shares.parts_of(db, shop_id, rows)
    if partner_id:
        parts = [p for p in parts if p.partner_id == partner_id]
    elif unmarked:
        parts = [p for p in parts if p.partner_id is None]
    return parts


def _sums(parts: list[shares.Part]) -> dict:
    spent = sum((p.amount for p in parts if p.expense.category_key != DRAWING), ZERO)
    took = sum((p.amount for p in parts if p.expense.category_key == DRAWING), ZERO)
    return {
        "spent": money(spent),
        "took": money(took),
        "count": len({p.expense.id for p in parts}),
    }


def stats(
    db: Session,
    shop_id: uuid.UUID,
    *,
    date_from: dt.date | None,
    date_to: dt.date | None,
    category_id: uuid.UUID | None = None,
    partner_id: uuid.UUID | None = None,
    unmarked: bool = False,
) -> dict:
    today = shop_today()
    date_to = date_to or today
    date_from = date_from or date_to.replace(day=1)
    if date_from > date_to:
        date_from, date_to = date_to, date_from
    days = (date_to - date_from).days + 1

    def get(a: dt.date, b: dt.date) -> list[shares.Part]:
        return _parts(db, shop_id, a, b, category_id, partner_id, unmarked)

    parts = get(date_from, date_to)
    spent_parts = [p for p in parts if p.expense.category_key != DRAWING]
    total = _sums(parts)

    # the usual periods, whatever dates are chosen (the same category / partner)
    month_start = today.replace(day=1)
    last_end = month_start - dt.timedelta(days=1)
    week_start = today - dt.timedelta(days=today.weekday())
    quick = {
        "today": _sums(get(today, today)),
        "yesterday": _sums(get(today - dt.timedelta(days=1), today - dt.timedelta(days=1))),
        "this_week": _sums(get(week_start, today)),
        "this_month": _sums(get(month_start, today)),
        "last_month": _sums(get(last_end.replace(day=1), last_end)),
    }

    cats = {
        c.id: c
        for c in db.scalars(
            select(ExpenseCategory).where(
                or_(ExpenseCategory.shop_id.is_(None), ExpenseCategory.shop_id == shop_id)
            )
        )
    }
    by_cat: dict[uuid.UUID, dict] = {}
    for p in spent_parts:
        c = cats.get(p.expense.category_id)
        d = by_cat.setdefault(
            p.expense.category_id,
            {
                "category_id": p.expense.category_id,
                "key": p.expense.category_key,
                "name": c.name if c else p.expense.category_key,
                "name_ur": c.name_ur if c else None,
                "amount": ZERO,
                "ids": set(),
            },
        )
        d["amount"] += p.amount
        d["ids"].add(p.expense.id)
    by_category = sorted(
        (
            {
                **{k: v for k, v in d.items() if k != "ids"},
                "amount": money(d["amount"]),
                "count": len(d["ids"]),
                "pct": _pct(d["amount"], total["spent"]),
            }
            for d in by_cat.values()
        ),
        key=lambda d: (-d["amount"], d["name"]),
    )

    partners = list(db.scalars(select(Partner).where(Partner.shop_id == shop_id)))
    by_partner: list[dict] = []
    if partners:
        names = {p.id: p.name for p in partners}
        held: dict[uuid.UUID | None, list[shares.Part]] = {}
        for p in parts:
            held.setdefault(p.partner_id, []).append(p)
        for pid, mine in held.items():
            s = _sums(mine)
            by_partner.append(
                {
                    "partner_id": pid,
                    "name": names.get(pid) if pid else None,
                    "spent": s["spent"],
                    "took": s["took"],
                    "count": s["count"],
                    "pct": _pct(s["spent"], total["spent"]),
                }
            )
        by_partner.sort(key=lambda d: (d["partner_id"] is None, -d["spent"], d["name"] or ""))

    per_day: dict[dt.date, dict] = {}
    per_month: dict[str, dict] = {}
    for p in spent_parts:
        for held_by, key in ((per_day, p.expense.date), (per_month, f"{p.expense.date:%Y-%m}")):
            d = held_by.setdefault(key, {"amount": ZERO, "ids": set()})
            d["amount"] += p.amount
            d["ids"].add(p.expense.id)
    by_day = [
        {"date": k, "amount": money(v["amount"]), "count": len(v["ids"])}
        for k, v in sorted(per_day.items())
    ]
    by_month = [
        {"month": k, "amount": money(v["amount"]), "count": len(v["ids"])}
        for k, v in sorted(per_month.items())
    ]
    top_day = max(by_day, key=lambda d: d["amount"], default=None)

    # the biggest entries: a divided expense as one line, unless one partner's parts are asked for
    if partner_id or unmarked:
        big = [(p.expense, p.amount, p.divided) for p in spent_parts]
    else:
        seen: dict[uuid.UUID, tuple] = {}
        for p in spent_parts:
            seen[p.expense.id] = (p.expense, p.expense.amount, False)
        big = list(seen.values())
    big.sort(key=lambda b: (-b[1], b[0].date))
    return {
        "date_from": date_from,
        "date_to": date_to,
        "days": days,
        "today": today,
        "spent": total["spent"],
        "took": total["took"],
        "count": total["count"],
        "per_day": money(total["spent"] / days),
        "quick": quick,
        "by_category": by_category,
        "by_partner": by_partner,
        "has_partners": bool(partners),
        "by_day": by_day if days <= DAYS_SHOWN else [],
        "by_month": by_month,
        "top_day": top_day,
        "biggest": [
            {
                "id": e.id,
                "no": e.no,
                "date": e.date,
                "category": (c.name if (c := cats.get(e.category_id)) else ""),
                "category_ur": (c.name_ur if (c := cats.get(e.category_id)) else None),
                "description": e.description,
                "amount": money(amount),
                "divided": divided,
                "whole": money(e.amount),
            }
            for e, amount, divided in big[:5]
        ],
    }
