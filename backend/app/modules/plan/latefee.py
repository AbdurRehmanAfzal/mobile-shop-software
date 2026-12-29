"""The late fee (owner 2026-12-21, ADR-200): a shop that lets its package end and does not pay
within the grace days owes a fixed amount on top, once for that ending — and, when the provider
sets one, a fine for every day it stays unpaid after that (ADR-201).

It is no second set of balances: the charge is one `fee_dues` row (invoice `LATE-0001`, no months),
so the fees page, the fee invoice, the renewal invoice and `fees.approve` treat it like any fee
still unpaid — the next payment clears it first. The amount is the provider's
(`billing.schedule.late_fee`, 0 = off). Never for a trial, a one-PC install, a payment waiting to
be checked, or a package that ended before the rule existed (`FROM`).

The fine per day (`billing.schedule.late_fee_per_day`, 0 = off) is no second charge: it raises
that same row, day by day, while the package is still not renewed and no payment waits to be
checked, for `MAX_DAYS` days at most. A renewal moves the package's end, so the row stands as it
was."""

import datetime as dt
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.modules.admin import plans
from app.modules.admin.fees import PENDING, FeeDue, FeePayment, _next_no
from app.modules.audit.service import record_audit
from app.modules.auth.models import Organisation, Shop
from app.modules.public import pricing

PREFIX = "LATE"
SEQ_KEY = "late_fee_seq"
# a package that ended before this day is never charged: its shop was not told of the rule
FROM = dt.date(2026, 12, 21)
# the fine per day stops growing after this many days: a shop that left does not owe without end
MAX_DAYS = 30


def is_late(invoice_no: str | None) -> bool:
    return bool(invoice_no) and invoice_no.startswith(PREFIX + "-")


def amount(sched: dict) -> Decimal:
    try:
        return max(Decimal(0), Decimal(str(sched.get("late_fee", 0) or 0)))
    except ArithmeticError:
        return Decimal(0)


def per_day(sched: dict) -> Decimal:
    try:
        return max(Decimal(0), Decimal(str(sched.get("late_fee_per_day", 0) or 0)))
    except ArithmeticError:
        return Decimal(0)


def first(sched: dict) -> Decimal:
    """what stands on the first late day"""
    return amount(sched) + per_day(sched)


def _ended(org: Organisation) -> dt.date | None:
    exp = org.plan_expires_at
    if exp is None:
        return None
    if exp.tzinfo is None:
        exp = exp.replace(tzinfo=dt.UTC)
    return exp.astimezone(dt.UTC).date()


def applies(org: Organisation, sched: dict) -> bool:
    """would this shop be charged if it let the grace days pass?"""
    ended = _ended(org)
    return (
        first(sched) > 0
        and not settings.local_mode
        and org.plan in pricing.PAID
        and ended is not None
        and ended >= FROM
    )


def charged_on(org: Organisation, sched: dict) -> dt.date | None:
    """the first day the late fee stands: the day after the last grace day"""
    ended = _ended(org)
    if ended is None or not applies(org, sched):
        return None
    return ended + dt.timedelta(days=plans.grace_for(org, sched) + 1)


def due_now(org: Organisation, sched: dict, now: dt.datetime) -> Decimal:
    """the late fee as it stands today: the fixed amount and the fine of each late day so far"""
    on = charged_on(org, sched)
    if on is None:
        return Decimal(0)
    if now.tzinfo is None:
        now = now.replace(tzinfo=dt.UTC)
    days = max(1, (now.astimezone(dt.UTC).date() - on).days + 1)
    return amount(sched) + per_day(sched) * min(days, MAX_DAYS)


def charged(db: Session, org: Organisation) -> FeeDue | None:
    """the late fee already charged for this ending of the package"""
    ended = _ended(org)
    if ended is None:
        return None
    return db.scalar(
        select(FeeDue).where(
            FeeDue.organisation_id == org.id,
            FeeDue.invoice_no.like(PREFIX + "-%"),
            FeeDue.period_to == ended,
        )
    )


def ensure(db: Session, org: Organisation, shop: Shop, sched: dict, now: dt.datetime):
    """Charge it once the grace days are over, and raise it by the day's fine while it stays unpaid.
    Safe to call on every request: one row per ending, and it never goes down."""
    if (
        not applies(org, sched)
        or plans.status_of(org, now, plans.grace_for(org, sched)) != "locked"
    ):
        return None
    row = charged(db, org)
    waiting = db.scalar(
        select(FeePayment.id).where(
            FeePayment.organisation_id == org.id, FeePayment.status == PENDING
        )
    )
    if waiting is not None:  # the shop has paid and waits for the provider: not late
        return row
    owed = due_now(org, sched, now)
    if row is not None:
        if row.voided_at is not None:  # waived by the provider (ADR-208): never charged again
            return row
        if owed > row.amount:  # the fine of the days since (ADR-201)
            before = row.amount
            row.amount = owed
            record_audit(
                db,
                shop_id=shop.id,
                user_id=None,
                entity="fee_due",
                entity_id=row.id,
                action="late_fee_day",
                before={"amount": str(before)},
                after={"invoice_no": row.invoice_no, "amount": str(owed)},
            )
            db.commit()
        return row
    ended = _ended(org)
    row = FeeDue(
        organisation_id=org.id,
        shop_id=shop.id,
        invoice_no=_next_no(db, SEQ_KEY, PREFIX),
        months=0,
        amount=owed,
        period_from=ended,
        period_to=ended,
        note="Late fee: not paid within the grace days",
    )
    db.add(row)
    db.flush()
    record_audit(
        db,
        shop_id=shop.id,
        user_id=None,
        entity="fee_due",
        entity_id=row.id,
        action="late_fee",
        after={"invoice_no": row.invoice_no, "amount": str(row.amount), "ended": str(ended)},
    )
    db.commit()
    return row


def sweep(db: Session, now: dt.datetime) -> int:
    """every shop past its grace days (the scheduler's tick), so the charge does not wait for a login"""
    from app.modules.plan import billing

    sched = billing.schedule(db)
    if first(sched) <= 0 or settings.local_mode:
        return 0
    n = 0
    for org in db.scalars(
        select(Organisation).where(
            Organisation.is_active.is_(True),
            Organisation.plan_expires_at.is_not(None),
            Organisation.deleted_at.is_(None),  # a customer in the bin
            Organisation.frozen_at.is_(None),  # a frozen customer cannot sign in to pay
        )
    ).all():
        if plans.status_of(org, now, plans.grace_for(org, sched)) != "locked":
            continue
        had = charged(db, org) is not None
        if had and per_day(sched) <= 0:
            continue
        shop = db.scalar(
            select(Shop).where(Shop.organisation_id == org.id).order_by(Shop.created_at)
        )
        if shop is not None and ensure(db, org, shop, sched, now) is not None and not had:
            n += 1
    return n
