"""One expense divided between partners (shopkeepers 2026-12-09, ADR-173).

Rent of 50,000: 30,000 is partner A's and 20,000 partner B's. This is the same mark as ADR-169 —
whose expense it is — written per partner with an amount. It is **not** a posting: the expense is
still Dr its account, Cr the cash account it was paid from, for the whole amount, and the shop's
books are the same with or without the division.

* an expense has either one partner (`expenses.partner_id`), or two or more parts here, or nobody;
* the parts of an expense add up to exactly its amount (the server refuses anything else);
* everything a partner's figures need comes through `parts_of`, so one partner and a division are
  read the same way everywhere.
"""

import uuid
from dataclasses import dataclass
from decimal import Decimal

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core.errors import NotFound, ValidationFailed
from app.db.base import ZERO
from app.modules.expenses.models import Expense, ExpenseShare, Partner
from app.modules.ledger.service import money


@dataclass(frozen=True)
class Part:
    """a partner's part of an expense (or the whole of it, or the part nobody was marked on)"""

    expense: Expense
    partner_id: uuid.UUID | None
    amount: Decimal
    divided: bool  # this expense is divided between partners


def clean(
    db: Session, shop_id: uuid.UUID, amount: Decimal, shares: list | None
) -> list[tuple[uuid.UUID, Decimal]]:
    """The parts as (partner, amount), checked. An empty list = not divided."""
    if not shares:
        return []
    out: list[tuple[uuid.UUID, Decimal]] = []
    seen: set[uuid.UUID] = set()
    for s in shares:
        part = money(s.amount)
        if part <= ZERO:
            raise ValidationFailed(
                code="share_amount",
                message_en="Each partner's part must be more than zero",
                message_ur="ہر پارٹنر کا حصہ صفر سے زیادہ ہونا چاہیے",
            )
        if s.partner_id in seen:
            raise ValidationFailed(
                code="share_twice",
                message_en="A partner is written twice",
                message_ur="ایک پارٹنر دو بار لکھا گیا ہے",
            )
        p = db.get(Partner, s.partner_id)
        if p is None or p.shop_id != shop_id:
            raise NotFound(code="partner_not_found")
        seen.add(s.partner_id)
        out.append((s.partner_id, part))
    if sum((a for _, a in out), ZERO) != money(amount):
        raise ValidationFailed(
            code="shares_total",
            message_en="The partners' parts must add up to the expense's amount",
            message_ur="پارٹنرز کے حصوں کا مجموعہ خرچے کی رقم کے برابر ہونا چاہیے",
        )
    return out


def save(db: Session, exp: Expense, parts: list[tuple[uuid.UUID, Decimal]]) -> None:
    for seq, (partner_id, amount) in enumerate(parts):
        db.add(
            ExpenseShare(
                shop_id=exp.shop_id,
                expense_id=exp.id,
                partner_id=partner_id,
                amount=amount,
                seq=seq,
            )
        )


def by_expense(db: Session, shop_id: uuid.UUID, ids: list[uuid.UUID]) -> dict[uuid.UUID, list]:
    """the parts of these expenses, in the order they were written"""
    out: dict[uuid.UUID, list[ExpenseShare]] = {}
    if not ids:
        return out
    for s in db.scalars(
        select(ExpenseShare)
        .where(ExpenseShare.shop_id == shop_id, ExpenseShare.expense_id.in_(ids))
        .order_by(ExpenseShare.expense_id, ExpenseShare.seq)
    ):
        out.setdefault(s.expense_id, []).append(s)
    return out


def parts_of(db: Session, shop_id: uuid.UUID, expenses: list[Expense]) -> list[Part]:
    """Every expense as its parts: one per partner of a divided expense, otherwise the whole."""
    held = by_expense(db, shop_id, [e.id for e in expenses])
    out: list[Part] = []
    for e in expenses:
        mine = held.get(e.id)
        if mine:
            out.extend(Part(e, s.partner_id, s.amount, True) for s in mine)
        else:
            out.append(Part(e, e.partner_id, e.amount, False))
    return out


def has_partner(partner_id: uuid.UUID):
    """filter: the expenses this partner is marked on, alone or with a part"""
    return or_(
        Expense.partner_id == partner_id,
        Expense.id.in_(
            select(ExpenseShare.expense_id).where(ExpenseShare.partner_id == partner_id)
        ),
    )
