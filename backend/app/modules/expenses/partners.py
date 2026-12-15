"""Partners of a shop (ADR-169): who spent what for the shop and who took what for himself.

A partner is only a mark on an expense. The posting of an expense is the same with or without it
(Dr the expense's account — or the owner's drawing — Cr the cash account), so the shop's books do
not change; everything here is read from the expense documents:

* an expense in any category but "owner's drawing" marked with a partner = he spent it for the shop;
* an "owner's drawing" marked with a partner = he took it for himself.

A shop without partners has no rows here and runs exactly as before.
"""

import datetime as dt
import uuid
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.errors import Conflict, Forbidden, NotFound, ValidationFailed
from app.core.permissions import Cap
from app.db.base import ZERO
from app.modules.audit.service import record_audit
from app.modules.auth.models import User
from app.modules.expenses import shares as sharing
from app.modules.expenses.models import Expense, ExpenseCategory, Partner
from app.modules.ledger.models import CashAccount
from app.modules.ledger.service import money
from app.modules.parties.models import Party

DRAWING = "owner_drawing"
HUNDRED = Decimal(100)


def _own(db: Session, shop_id: uuid.UUID, partner_id: uuid.UUID) -> Partner:
    p = db.get(Partner, partner_id)
    if p is None or p.shop_id != shop_id:
        raise NotFound(code="partner_not_found")
    return p


def list_partners(db: Session, shop_id: uuid.UUID, *, everyone: bool = False) -> list[Partner]:
    stmt = select(Partner).where(Partner.shop_id == shop_id)
    if not everyone:
        stmt = stmt.where(Partner.is_active.is_(True))
    return list(db.scalars(stmt.order_by(Partner.created_at, Partner.name)).all())


def _check(db: Session, shop_id: uuid.UUID, name: str, share: Decimal | None, me: Partner | None):
    others = [p for p in list_partners(db, shop_id) if me is None or p.id != me.id]
    if any(p.name.strip().lower() == name.strip().lower() for p in others):
        raise Conflict(
            code="partner_exists",
            message_en="A partner with this name is already there",
            message_ur="اس نام کا پارٹنر پہلے سے موجود ہے",
        )
    total = sum((p.share_pct or ZERO for p in others), ZERO) + (share or ZERO)
    if total > HUNDRED:
        raise ValidationFailed(
            code="share_over_100",
            message_en="The partners' shares add up to more than 100%",
            message_ur="پارٹنروں کے حصے 100 فیصد سے زیادہ ہو رہے ہیں",
        )


def create(db: Session, shop_id: uuid.UUID, ctx, *, name: str, phone, share_pct) -> Partner:
    if not ctx.can(Cap.MANAGE_SETTINGS):
        raise Forbidden()
    _check(db, shop_id, name, share_pct, None)
    p = Partner(shop_id=shop_id, name=name.strip(), phone=phone or None, share_pct=share_pct)
    db.add(p)
    db.flush()
    record_audit(
        db,
        shop_id=shop_id,
        user_id=ctx.id,
        entity="partner",
        entity_id=p.id,
        action="create",
        after={"name": p.name, "share_pct": str(share_pct) if share_pct is not None else None},
    )
    db.commit()
    return p


def update(db: Session, shop_id: uuid.UUID, ctx, partner_id: uuid.UUID, changes: dict) -> Partner:
    if not ctx.can(Cap.MANAGE_SETTINGS):
        raise Forbidden()
    p = _own(db, shop_id, partner_id)
    name = changes.get("name", p.name)
    share = changes.get("share_pct", p.share_pct)
    active = changes.get("is_active", p.is_active)
    if active:
        _check(db, shop_id, name, share, p)
    before = {"name": p.name, "share_pct": str(p.share_pct) if p.share_pct is not None else None}
    p.name, p.share_pct, p.is_active = name.strip(), share, active
    if "phone" in changes:
        p.phone = changes["phone"] or None
    record_audit(
        db,
        shop_id=shop_id,
        user_id=ctx.id,
        entity="partner",
        entity_id=p.id,
        action="update",
        before=before,
        after={k: str(v) if v is not None else None for k, v in changes.items()},
    )
    db.commit()
    return p


def remove(db: Session, shop_id: uuid.UUID, ctx, partner_id: uuid.UUID) -> str:
    """a partner no expense was ever marked with is deleted; one with history is archived — his
    expenses and his ledger stay"""
    if not ctx.can(Cap.MANAGE_SETTINGS):
        raise Forbidden()
    p = _own(db, shop_id, partner_id)
    used = db.scalar(select(func.count()).select_from(Expense).where(sharing.has_partner(p.id)))
    result = "archive" if used else "delete"
    if used:
        p.is_active = False
    else:
        db.delete(p)
    record_audit(
        db,
        shop_id=shop_id,
        user_id=ctx.id,
        entity="partner",
        entity_id=partner_id,
        action=result,
        after={"name": p.name},
    )
    db.commit()
    return result


def out(p: Partner) -> dict:
    return {
        "id": p.id,
        "name": p.name,
        "phone": p.phone,
        "share_pct": p.share_pct,
        "is_active": p.is_active,
    }


class _Line:
    """an expense as one partner sees it: the document's own fields, his part as the amount"""

    def __init__(self, e: Expense, partner_id, amount: Decimal, divided: bool):
        self.id, self.no, self.date = e.id, e.no, e.date
        self.category_key, self.description = e.category_key, e.description
        self.partner_id, self.amount = partner_id, amount
        self.whole = e.amount if divided else None


def _rows(db: Session, shop_id: uuid.UUID, date_from, date_to, partner_id=None):
    stmt = (
        select(
            Expense,
            ExpenseCategory.name,
            ExpenseCategory.name_ur,
            func.coalesce(Party.name, CashAccount.name),  # ADR-179: from his own pocket
            User.name,
        )
        .join(ExpenseCategory, ExpenseCategory.id == Expense.category_id)
        .outerjoin(CashAccount, CashAccount.id == Expense.cash_account_id)
        .outerjoin(Party, Party.id == Expense.paid_by_party_id)
        .outerjoin(User, User.id == Expense.created_by)
        .where(Expense.shop_id == shop_id, Expense.status != "voided")
    )
    if date_from:
        stmt = stmt.where(Expense.date >= date_from)
    if date_to:
        stmt = stmt.where(Expense.date <= date_to)
    if partner_id:
        stmt = stmt.where(sharing.has_partner(partner_id))
    found = db.execute(stmt.order_by(Expense.date, Expense.created_at)).all()
    # ADR-173: a divided expense is one line per partner, each with his own part
    held = sharing.by_expense(db, shop_id, [r[0].id for r in found])
    out = []
    for e, name, name_ur, account, user in found:
        mine = held.get(e.id)
        for pid, amount in (
            [(s.partner_id, s.amount) for s in mine] if mine else [(e.partner_id, e.amount)]
        ):
            if partner_id is None or pid == partner_id:
                out.append((_Line(e, pid, amount, bool(mine)), name, name_ur, account, user))
    return out


def _cats(rows) -> list[dict]:
    by: dict[str, dict] = {}
    for e, name, name_ur, _acc, _u in rows:
        c = by.setdefault(
            e.category_key,
            {"key": e.category_key, "name": name, "name_ur": name_ur, "amount": ZERO, "count": 0},
        )
        c["amount"] += e.amount
        c["count"] += 1
    return sorted(
        ({**c, "amount": money(c["amount"])} for c in by.values()), key=lambda c: -c["amount"]
    )


def summary(
    db: Session, shop_id: uuid.UUID, date_from: dt.date | None, date_to: dt.date | None
) -> dict:
    """each partner's spending for the shop and what he took, with the expenses nobody was marked on"""
    partners = list_partners(db, shop_id, everyone=True)
    rows = _rows(db, shop_id, date_from, date_to)
    mine: dict[uuid.UUID | None, list] = {}
    for r in rows:
        mine.setdefault(r[0].partner_id, []).append(r)

    def figures(rs) -> dict:
        spent = sum((r[0].amount for r in rs if r[0].category_key != DRAWING), ZERO)
        took = sum((r[0].amount for r in rs if r[0].category_key == DRAWING), ZERO)
        months: dict[str, dict] = {}
        for r in rs:
            m = months.setdefault(r[0].date.strftime("%Y-%m"), {"spent": ZERO, "took": ZERO})
            m["took" if r[0].category_key == DRAWING else "spent"] += r[0].amount
        return {
            "spent": money(spent),
            "took": money(took),
            "total": money(spent + took),
            "count": len(rs),
            "last_date": max((r[0].date for r in rs), default=None),
            "by_category": _cats([r for r in rs if r[0].category_key != DRAWING])[:6],
            "months": [
                {"month": k, "spent": money(v["spent"]), "took": money(v["took"])}
                for k, v in sorted(months.items())
            ],
        }

    out_rows = [{**out(p), **figures(mine.get(p.id, []))} for p in partners]
    out_rows = [r for r in out_rows if r["is_active"] or r["count"]]
    # what each should have taken by his share, when the active partners' shares make 100%
    active = [r for r in out_rows if r["is_active"]]
    shares = sum((r["share_pct"] or ZERO for r in active), ZERO)
    agreed = bool(active) and all(r["share_pct"] is not None for r in active) and shares == HUNDRED
    took_all = sum((r["took"] for r in active), ZERO)
    for r in out_rows:
        fair = money(took_all * r["share_pct"] / HUNDRED) if agreed and r["is_active"] else None
        r["fair_took"] = fair
        r["took_over"] = money(r["took"] - fair) if fair is not None else None
    marked = [r for pid, rs in mine.items() if pid is not None for r in rs]
    return {
        "partners": out_rows,
        "shares_agreed": agreed,
        "unmarked": figures(mine.get(None, [])),
        "totals": figures(marked),
    }


def ledger(
    db: Session,
    shop_id: uuid.UUID,
    partner_id: uuid.UUID,
    date_from: dt.date | None,
    date_to: dt.date | None,
) -> dict:
    """one partner's lines, oldest first, with what he has spent and taken up to each line"""
    p = _own(db, shop_id, partner_id)
    rows = _rows(db, shop_id, date_from, date_to, partner_id)
    spent = took = ZERO
    lines = []
    for e, name, name_ur, account, user in rows:
        kind = "took" if e.category_key == DRAWING else "spent"
        if kind == "took":
            took += e.amount
        else:
            spent += e.amount
        lines.append(
            {
                "id": e.id,
                "no": e.no,
                "date": e.date,
                "kind": kind,
                "category": name,
                "category_ur": name_ur,
                "description": e.description,
                "account": account,
                "entered_by": user,
                "amount": money(e.amount),
                "whole": money(e.whole) if e.whole is not None else None,
                "spent_so_far": money(spent),
                "took_so_far": money(took),
            }
        )
    return {
        "partner": out(p),
        "rows": lines,
        "spent": money(spent),
        "took": money(took),
        "total": money(spent + took),
        "by_category": _cats([r for r in rows if r[0].category_key != DRAWING]),
    }


WORDS = {"spent": "Spent for the shop", "took": "Took for himself"}


def sheet(data: dict) -> tuple[list[str], list[list]]:
    head = ["Date", "No", "What", "Category", "Details", "Paid from", "Amount", "Entered by"]
    return head, [
        [
            r["date"].isoformat(),
            r["no"],
            WORDS[r["kind"]],
            r["category"],
            (r["description"] or "")
            + (f" (his part of {r['whole']})" if r.get("whole") is not None else ""),
            r["account"] or "",
            r["amount"],
            r["entered_by"] or "",
        ]
        for r in data["rows"]
    ]
