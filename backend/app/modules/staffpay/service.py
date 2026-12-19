"""The month's salary sheet (ADR-194): for each staff member the agreed salary, the commission on
the bills they made, what was already given (salary and advance expenses) and what is left.

Everything is derived — from `staff_terms`, the sale bills, the expenses and the attendance. The
sheet posts nothing: paying is the ordinary salary expense on that person."""

import datetime as dt
import uuid
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.clock import today as shop_today
from app.core.errors import ValidationFailed
from app.db.base import ZERO
from app.modules.attendance.models import Attendance
from app.modules.audit.service import record_audit
from app.modules.expenses import staff
from app.modules.expenses.models import Expense
from app.modules.ledger.service import money
from app.modules.sales.models import Invoice, InvoiceStatus
from app.modules.staffpay.models import BASES, StaffTerms


def month_of(text: str | None) -> tuple[dt.date, dt.date]:
    """'2026-12' → its first and last day; nothing → this month"""
    first = shop_today().replace(day=1)
    if text:
        try:
            y, m = (int(x) for x in text.split("-"))
            first = dt.date(y, m, 1)
        except (ValueError, TypeError) as e:
            raise ValidationFailed(code="bad_month") from e
    nxt = (first.replace(day=28) + dt.timedelta(days=4)).replace(day=1)
    return first, nxt - dt.timedelta(days=1)


def _terms(db: Session, shop_id: uuid.UUID) -> dict[str, StaffTerms]:
    rows = db.scalars(select(StaffTerms).where(StaffTerms.shop_id == shop_id)).all()
    return {t.ref: t for t in rows}


def sheet(db: Session, shop_id: uuid.UUID, month: str | None) -> dict:
    first, last = month_of(month)
    people = staff.people(db, shop_id)
    terms = _terms(db, shop_id)
    sold: dict[uuid.UUID, tuple[Decimal, Decimal, int]] = {}
    for uid, total, cost, n in db.execute(
        select(
            Invoice.created_by,
            func.coalesce(func.sum(Invoice.total - Invoice.returned_total), 0),
            func.coalesce(func.sum(Invoice.cost_total), 0),
            func.count(Invoice.id),
        )
        .where(
            Invoice.shop_id == shop_id,
            Invoice.status != InvoiceStatus.VOID,
            Invoice.date >= first,
            Invoice.date <= last,
        )
        .group_by(Invoice.created_by)
    ).all():
        if uid is not None:
            sold[uid] = (money(total), money(cost), n)
    given: dict[str, Decimal] = {}
    for uid, pid, total in db.execute(
        select(Expense.staff_user_id, Expense.party_id, func.sum(Expense.amount))
        .where(
            Expense.shop_id == shop_id,
            Expense.status != "voided",
            Expense.category_key.in_(staff.PAY_KEYS),
            Expense.date >= first,
            Expense.date <= last,
        )
        .group_by(Expense.staff_user_id, Expense.party_id)
    ).all():
        ref = f"user:{uid}" if uid is not None else f"party:{pid}" if pid is not None else None
        if ref:
            given[ref] = given.get(ref, ZERO) + money(total)
    days: dict[uuid.UUID, dict[str, int]] = {}
    for uid, status, n in db.execute(
        select(Attendance.user_id, Attendance.status, func.count(Attendance.id))
        .where(Attendance.shop_id == shop_id, Attendance.day >= first, Attendance.day <= last)
        .group_by(Attendance.user_id, Attendance.status)
    ).all():
        days.setdefault(uid, {})[status] = n

    rows = []
    for p in people:
        t = terms.get(p["ref"])
        uid = uuid.UUID(p["ref"][5:]) if p["ref"].startswith("user:") else None
        sales, cost, bills = sold.get(uid, (ZERO, ZERO, 0)) if uid else (ZERO, ZERO, 0)
        profit = money(max(sales - cost, ZERO))
        pct = t.commission_pct if t else ZERO
        on = t.commission_on if t else "sales"
        commission = money((profit if on == "profit" else sales) * pct / 100)
        salary = money(t.salary) if t else ZERO
        got = given.get(p["ref"], ZERO)
        att = days.get(uid, {}) if uid else {}
        rows.append(
            {
                "ref": p["ref"],
                "name": p["name"],
                "role": p["role"],
                "party_id": p["party_id"],
                "salary": salary,
                "commission_pct": pct,
                "commission_on": on,
                "bills": bills,
                "sales": sales,
                "profit": profit,
                "commission": commission,
                "earned": money(salary + commission),
                "given": money(got),
                "left": money(salary + commission - got),
                "present": att.get("present", 0),
                "half": att.get("half", 0),
                "leave": att.get("leave", 0),
                "absent": att.get("absent", 0),
            }
        )
    add = lambda k: money(sum((r[k] for r in rows), ZERO))
    return {
        "month": first.strftime("%Y-%m"),
        "date_from": first,
        "date_to": last,
        "rows": rows,
        "totals": {k: add(k) for k in ("salary", "commission", "earned", "given", "left")},
    }


def set_terms(db: Session, shop_id: uuid.UUID, user_id: uuid.UUID, data) -> None:
    user, party = staff.resolve(db, shop_id, data.ref)  # refuses the owner and a stranger
    ref = f"user:{user.id}" if user is not None else f"party:{party.id}"
    if data.commission_on not in BASES:
        raise ValidationFailed(code="bad_commission_base")
    t = db.scalar(select(StaffTerms).where(StaffTerms.shop_id == shop_id, StaffTerms.ref == ref))
    before = (
        {"salary": str(t.salary), "pct": str(t.commission_pct), "on": t.commission_on}
        if t
        else None
    )
    if t is None:
        t = StaffTerms(shop_id=shop_id, ref=ref)
        db.add(t)
    t.salary, t.commission_pct, t.commission_on = (
        money(data.salary),
        Decimal(data.commission_pct).quantize(Decimal("0.01")),
        data.commission_on,
    )
    db.flush()
    record_audit(
        db,
        shop_id=shop_id,
        user_id=user_id,
        entity="staff_terms",
        entity_id=t.id,
        action="update" if before else "create",
        before=before,
        after={"salary": str(t.salary), "pct": str(t.commission_pct), "on": t.commission_on},
    )
    db.commit()
