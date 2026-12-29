"""Software fees (owner 2026-10-29): the shop owner sees the product owner's payment accounts
(Easypaisa, JazzCash, SadaPay, banks), pays by hand, and reports it with the transaction reference
and a screenshot; the product owner approves (the plan is extended) or rejects. The accounts are
entered in the Super admin screen and kept in the database, never in code or docs."""

import datetime as dt
import uuid
from decimal import Decimal

from sqlalchemy import JSON, Date, DateTime, ForeignKey, Integer, String, Text, Uuid, func, select
from sqlalchemy.orm import Mapped, Session, mapped_column

from app.core.clock import today as shop_today
from app.core.errors import Conflict, NotFound, ValidationFailed
from app.core.periods import day_start
from app.db.base import Base, UUIDPk, utcnow
from app.modules.admin import plans
from app.modules.audit.service import record_audit
from app.modules.auth.models import Organisation, Shop, User
from app.modules.ledger.service import money
from app.modules.notifications import jobs
from app.modules.notifications.models import Channel
from app.modules.notifications.service import lang_for, queue, settings_for

PENDING, APPROVED, REJECTED = "pending", "approved", "rejected"
VOID = "void"  # ADR-205: taken back (withdrawn, deleted or corrected); the row stays
ACCOUNTS_KEY = "payment_accounts"


class PlatformSetting(Base):
    """key → JSON, for the product owner's own settings (payment accounts and the like)"""

    __tablename__ = "platform_settings"

    key: Mapped[str] = mapped_column(String(40), primary_key=True)
    value: Mapped[dict | list | None] = mapped_column(JSON)
    updated_at: Mapped[dt.datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )


class FeePayment(UUIDPk, Base):
    __tablename__ = "fee_payments"

    organisation_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("organisations.id", ondelete="CASCADE"), nullable=False, index=True
    )
    shop_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("shops.id", ondelete="CASCADE"), nullable=False
    )
    amount: Mapped[Decimal] = mapped_column(nullable=False)
    method: Mapped[str] = mapped_column(String(60), nullable=False)
    reference: Mapped[str | None] = mapped_column(String(80))
    proof_path: Mapped[str | None] = mapped_column(String(500))
    months: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    note: Mapped[str | None] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(10), default=PENDING, nullable=False)
    decision_note: Mapped[str | None] = mapped_column(Text)
    created_by: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="SET NULL")
    )
    created_at: Mapped[dt.datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False
    )
    handled_at: Mapped[dt.datetime | None] = mapped_column(DateTime(timezone=True))
    handled_by: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="SET NULL")
    )
    # owner addendum 3: the day the money was sent, and the renewal receipt number (SUB-0001)
    paid_on: Mapped[dt.date | None] = mapped_column(Date)
    receipt_no: Mapped[str | None] = mapped_column(String(12), index=True)
    # owner 2026-11-09 (ADR-053): the part of this payment that cleared fee still unpaid from a
    # package extended on credit; the rest bought `months`. Set when approved, never changed.
    to_dues: Mapped[Decimal] = mapped_column(default=Decimal(0), nullable=False)
    # owner 2026-11-17 (ADR-095): what the shop chose when paying — package, extra modules,
    # add-ons, months, discount and the total, as worked out by the server then. Applied to the
    # shop when the payment is approved; never changed afterwards.
    package_order: Mapped[dict | None] = mapped_column(JSON)
    # owner 2026-12-28 (ADR-205): the days it paid for, what the shop had just before it was
    # approved (so it can be undone), and a payment taken back — kept, never erased
    period_from: Mapped[dt.date | None] = mapped_column(Date)
    period_to: Mapped[dt.date | None] = mapped_column(Date)
    undo: Mapped[dict | None] = mapped_column(JSON)
    voided_at: Mapped[dt.datetime | None] = mapped_column(DateTime(timezone=True))
    voided_by: Mapped[uuid.UUID | None] = mapped_column(Uuid)
    void_reason: Mapped[str | None] = mapped_column(Text)
    replaces_id: Mapped[uuid.UUID | None] = mapped_column(Uuid)


class FeeDue(UUIDPk, Base):
    """A package extended on credit (owner 2026-11-09, ADR-053): the provider gave the months now,
    the customer pays later (agreed by word). What is paid / left is derived from the approved
    payments' `to_dues`, oldest first. Its amount, promised day and note are corrected only while
    nothing was paid against it, a late fee's row (`LATE-…`, ADR-200) is raised by the fine per day
    while it stays unpaid (ADR-201), and a row put in by mistake is waived (`voided_at`, a reason,
    ADR-208) — kept, never deleted, and out of every sum."""

    __tablename__ = "fee_dues"

    organisation_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("organisations.id", ondelete="CASCADE"), nullable=False, index=True
    )
    shop_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("shops.id", ondelete="CASCADE"), nullable=False
    )
    invoice_no: Mapped[str] = mapped_column(String(12), nullable=False, index=True)
    months: Mapped[int] = mapped_column(Integer, nullable=False)
    amount: Mapped[Decimal] = mapped_column(nullable=False)
    period_from: Mapped[dt.date | None] = mapped_column(Date)
    period_to: Mapped[dt.date | None] = mapped_column(Date)
    due_on: Mapped[dt.date | None] = mapped_column(Date)  # the day the customer promised
    note: Mapped[str | None] = mapped_column(
        Text
    )  # the provider's own note, never shown to the shop
    created_by: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="SET NULL")
    )
    created_at: Mapped[dt.datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False
    )
    voided_at: Mapped[dt.datetime | None] = mapped_column(DateTime(timezone=True))
    voided_by: Mapped[uuid.UUID | None] = mapped_column(Uuid)
    void_reason: Mapped[str | None] = mapped_column(Text)


RECEIPT_SEQ_KEY = "receipt_seq"
DUE_SEQ_KEY = "fee_due_seq"


def _next_no(db: Session, key: str, prefix: str) -> str:
    row = db.get(PlatformSetting, key)
    n = int((row.value or {}).get("next", 1)) if row and isinstance(row.value, dict) else 1
    if row is None:
        db.add(PlatformSetting(key=key, value={"next": n + 1}))
    else:
        row.value = {"next": n + 1}
    db.flush()
    return f"{prefix}-{n:04d}"


def next_receipt_no(db: Session) -> str:
    """SUB-0001, SUB-0002 … across every shop (the provider's own numbering)."""
    return _next_no(db, RECEIPT_SEQ_KEY, "SUB")


def provider_home(db: Session) -> Shop | None:
    """the product owner's own shop: its outbox carries the provider's messages"""
    from app.core.config import settings
    from app.modules.auth.models import UserShop

    admin = (
        db.scalar(select(User).where(User.phone.in_(list(settings.superusers))))
        if settings.superusers
        else None
    )
    if admin is None:
        return None
    return db.scalar(
        select(Shop)
        .join(UserShop, UserShop.shop_id == Shop.id)
        .where(UserShop.user_id == admin.id)
        .order_by(Shop.created_at)
    )


def notify_admin(db: Session, template_key: str, ctx: dict) -> None:
    """A WhatsApp to the product owner through their own shop's outbox (like shop requests)."""
    from app.core.config import settings

    admin_phone = settings.admin_whatsapp or (
        min(settings.superusers) if settings.superusers else None
    )
    if not admin_phone:
        return
    home = provider_home(db)
    if home is None:
        return
    queue(
        db,
        home,
        channel=Channel.WHATSAPP,
        audience="admin",
        recipient=admin_phone,
        template_key=template_key,
        lang="en",
        ctx=ctx,
        event_type="fee",
        document_type="fee_payment",
        document_id=None,
    )


# ---- the product owner's accounts ------------------------------------------------------------


def accounts(db: Session) -> list[dict]:
    row = db.get(PlatformSetting, ACCOUNTS_KEY)
    return list(row.value or []) if row else []


def set_accounts(db: Session, admin: User, value: list[dict]) -> list[dict]:
    row = db.get(PlatformSetting, ACCOUNTS_KEY)
    if row is None:
        row = PlatformSetting(key=ACCOUNTS_KEY, value=value)
        db.add(row)
    else:
        row.value = value
    db.commit()
    return value


# ---- the shop owner reports a payment ------------------------------------------------------


def report(
    db: Session,
    shop: Shop,
    user: User,
    *,
    amount: Decimal,
    method: str,
    reference: str | None,
    proof_path: str | None,
    months: int,
    note: str | None,
    paid_on: dt.date | None = None,
    order: dict | None = None,
) -> FeePayment:
    row = FeePayment(
        package_order=order,
        paid_on=paid_on,
        organisation_id=shop.organisation_id,
        shop_id=shop.id,
        amount=money(amount),
        method=method,
        reference=reference or None,
        proof_path=proof_path,
        months=months,
        note=note or None,
        created_by=user.id,
    )
    db.add(row)
    record_audit(
        db,
        shop_id=shop.id,
        user_id=user.id,
        entity="fee_payment",
        entity_id=None,
        action="report",
        after={"amount": str(money(amount)), "method": method, "reference": reference},
    )
    db.commit()
    db.refresh(row)
    notify_admin(
        db,
        "fee_submitted_admin",
        {
            "shop": shop.name,
            "amount": f"{row.amount:,.0f}",
            "method": method,
            "reference": reference or "-",
            "months": months,
        },
    )
    db.commit()
    return row


def mine(db: Session, org_id: uuid.UUID, limit: int = 50) -> list[FeePayment]:
    return list(
        db.scalars(
            select(FeePayment)
            .where(FeePayment.organisation_id == org_id)
            .order_by(FeePayment.created_at.desc())
            .limit(limit)
        ).all()
    )


# ---- the product owner decides ---------------------------------------------------------------


def listing(
    db: Session, status: str | None, limit: int = 200, ids: list[uuid.UUID] | None = None
) -> list[dict]:
    stmt = (
        select(FeePayment, Shop.name, Organisation.plan, Organisation.plan_expires_at)
        .join(Shop, Shop.id == FeePayment.shop_id)
        .join(Organisation, Organisation.id == FeePayment.organisation_id)
        .order_by(FeePayment.created_at.desc())
    )
    if status:
        stmt = stmt.where(FeePayment.status == status)
    if ids is not None:
        stmt = stmt.where(FeePayment.id.in_(ids))
    out = []
    found = db.execute(stmt.limit(limit)).all()
    owed = dues_left_by_org(db, list({p.organisation_id for p, *_ in found}))
    for p, shop_name, plan, expires in found:
        out.append(
            {
                "id": p.id,
                "shop_id": p.shop_id,
                "shop_name": shop_name,
                "plan": plan,
                "plan_expires_at": expires,
                "amount": p.amount,
                "method": p.method,
                "reference": p.reference,
                "proof_path": p.proof_path,
                "months": p.months,
                "note": p.note,
                "status": p.status,
                "decision_note": p.decision_note,
                "created_at": p.created_at,
                "handled_at": p.handled_at,
                "paid_on": p.paid_on,
                "receipt_no": p.receipt_no,
                "to_dues": p.to_dues,
                "order": p.package_order,
                **_extra(db, p),
                # what this shop still owes from packages given on credit (cleared first)
                "fee_due": owed.get(p.organisation_id, Decimal(0)),
            }
        )
    return out


def _extra(db: Session, p: FeePayment) -> dict:
    """ADR-205: the period, a payment taken back, the one it corrected, whether undo can restore"""
    old = db.get(FeePayment, p.replaces_id) if p.replaces_id else None
    return {
        "period_from": p.period_from,
        "period_to": p.period_to,
        "voided_at": p.voided_at,
        "void_reason": p.void_reason,
        "replaces_no": old.receipt_no if old else None,
        "undo_block": undo_check(db, p),
    }


def for_org(db: Session, org_id: uuid.UUID) -> list[dict]:
    """every payment of one customer, newest first, as the provider's list shows them"""
    ids = list(
        db.scalars(
            select(FeePayment.id)
            .where(FeePayment.organisation_id == org_id)
            .order_by(FeePayment.created_at.desc())
        ).all()
    )
    return listing(db, None, ids=ids) if ids else []


def _get(db: Session, payment_id: uuid.UUID) -> FeePayment:
    p = db.get(FeePayment, payment_id)
    if p is None:
        raise NotFound()
    if p.status != PENDING:
        raise Conflict(
            code="already_decided",
            message_en="This payment was already decided",
            message_ur="اس ادائیگی کا فیصلہ ہو چکا ہے",
        )
    return p


def approve(
    db: Session,
    admin: User,
    payment_id: uuid.UUID,
    months: int | None,
    *,
    to_dues: Decimal | None = None,
    apply_order: bool = True,
    until: dt.date | None = None,
) -> FeePayment:
    """Marks it received. It first clears fee still unpaid from a package extended on credit
    (ADR-053; `to_dues`, all it can by default), then extends the plan by `months` — the reported
    months by default, none when the whole payment went to the unpaid fee."""
    p = _get(db, payment_id)
    org = db.get(Organisation, p.organisation_id)
    owed = dues_left(db, org.id)
    cap = min(p.amount, owed)
    part = cap if to_dues is None else max(Decimal(0), min(money(to_dues), cap))
    if months is not None:
        n = months
    else:
        n = (p.months or 1) if p.amount - part > 0 else 0
    order = p.package_order if apply_order and n else None
    # ADR-205: what the shop had just before, so this approval can be taken back exactly
    before = _plan_state(org)
    old_end = org.plan_expires_at
    if old_end is not None and old_end.tzinfo is None:
        old_end = old_end.replace(tzinfo=dt.UTC)
    if order:
        # the package, modules and monthly fee the shop chose and paid for (ADR-095)
        from app.modules.plan import order as orders

        orders.apply(db, org, order, by=admin.id, months=n)
    elif n:
        plans.set_plan(
            db,
            org,
            by=admin.id,
            plan=None,
            expires_on=None,
            clear_expiry=False,
            extend_months=n,
            monthly_fee=None,
            note=None,
        )
    if until is not None:
        # the provider typed the end date himself (a correction, ADR-205)
        org.plan_expires_at = dt.datetime.combine(until, dt.time(23, 59), tzinfo=dt.UTC)
    if (n or until is not None) and org.plan_expires_at is not None:
        # an end date is the last day paid for (23:59 of it): the period starts the day after the
        # old end, or today when the package had already ended
        running = old_end is not None and old_end > utcnow()
        p.period_from = (old_end.date() + dt.timedelta(days=1)) if running else shop_today()
        p.period_to = org.plan_expires_at.date()
    p.undo = {
        **before,
        "after_expires": org.plan_expires_at.isoformat() if org.plan_expires_at else None,
    }
    p.to_dues = money(part)
    p.status = APPROVED
    p.months = n
    p.handled_at = utcnow()
    p.handled_by = admin.id
    p.receipt_no = p.receipt_no or next_receipt_no(db)
    if org.plan_started_at is None:
        org.plan_started_at = utcnow()
        if org.signup_source is not None and org.grace_days == 0:
            org.grace_days = None  # ADR-157: the free trial had no grace; a paid plan has the usual
    from app.modules.plan.reminders import clear_for_org

    clear_for_org(db, org.id)
    record_audit(
        db,
        shop_id=p.shop_id,
        user_id=admin.id,
        entity="fee_payment",
        entity_id=p.id,
        action="verify",
        after={
            "amount": str(p.amount),
            "months": n,
            "to_dues": str(p.to_dues),
            "receipt_no": p.receipt_no,
            "until": str(org.plan_expires_at),
            **({"plan": org.plan, "modules": order.get("extras", [])} if order else {}),
        },
    )
    db.commit()
    # tell the owner on WhatsApp (queued; sent by the Cloud API when set, else by hand)
    shop = db.get(Shop, p.shop_id)
    s = settings_for(shop)
    owner = db.scalar(
        select(User)
        .where(User.organisation_id == org.id, User.role == "owner")
        .order_by(User.created_at)
    )
    to = s.owner_whatsapp or (owner.phone if owner else None)
    if to:
        exp = org.plan_expires_at.strftime("%d-%m-%Y") if org.plan_expires_at else "-"
        queue(
            db,
            shop,
            channel=Channel.WHATSAPP,
            audience="owner",
            recipient=to,
            template_key="fee_received",
            lang=lang_for(shop, s),
            ctx={
                "shop": shop.name,
                "amount": f"{p.amount:,.0f}",
                "months": n,
                "until": exp,
                "receipt": p.receipt_no or "",
            },
            event_type="fee",
            document_type="fee_payment",
            document_id=p.id,
        )
        db.commit()
        jobs.dispatch(db)
    db.refresh(p)
    return p


def reject(db: Session, admin: User, payment_id: uuid.UUID, note: str | None) -> FeePayment:
    p = _get(db, payment_id)
    p.status = REJECTED
    p.decision_note = note
    p.handled_at = utcnow()
    p.handled_by = admin.id
    record_audit(
        db,
        shop_id=p.shop_id,
        user_id=admin.id,
        entity="fee_payment",
        entity_id=p.id,
        action="reject",
        after={"note": note},
    )
    db.commit()
    db.refresh(p)
    return p


def parts_words(parts, amount, reference, note) -> tuple[str, str | None, str | None]:
    """ADR-211 (owner 2026-12-30): a fee paid in several ways is one payment whose "how" says
    them — "Cash 2,000 + Meezan Bank 3,000". Nothing moves in any account (a fee payment never
    posts), so this is words only; the parts must add up to exactly the amount. A long one keeps
    the ways in `method` (60 letters) and the whole of it at the front of the note."""
    if money(sum((Decimal(x.amount) for x in parts), Decimal(0))) != money(amount):
        raise ValidationFailed(
            code="parts_total",
            message_en="The ways of paying do not add up to the amount",
            message_ur="ادائیگی کے حصے کل رقم کے برابر نہیں",
        )
    full = " + ".join(f"{x.way.strip()} {money(x.amount):,.0f}" for x in parts)
    refs = [x.reference.strip() for x in parts if x.reference and x.reference.strip()]
    ref = " / ".join([*([reference] if reference else []), *refs])[:80] or None
    if len(full) <= 60:
        return full, ref, note
    ways = " + ".join(x.way.strip() for x in parts)[:60]
    return ways, ref, (f"{full}. {note}" if note else full)[:300]


def record_manual(
    db: Session,
    shop: Shop,
    *,
    by: User,
    amount: Decimal,
    method: str,
    months: int,
    reference: str | None,
    paid_on: dt.date | None,
    note: str | None,
    to_dues: Decimal | None = None,
    order: dict | None = None,
    until: dt.date | None = None,
    replaces: uuid.UUID | None = None,
) -> FeePayment:
    """A payment the provider received by hand (cash, a transfer seen in the bank app) or a
    renewal code: logged as approved and the plan extended in one step. It clears unpaid fee
    first (all it can, unless `to_dues` says otherwise; a renewal code passes 0)."""
    row = FeePayment(
        replaces_id=replaces,
        organisation_id=shop.organisation_id,
        shop_id=shop.id,
        amount=money(amount),
        method=method,
        reference=reference or None,
        months=months,
        note=note or None,
        paid_on=paid_on,
        created_by=by.id,
        package_order=order,
    )
    db.add(row)
    db.flush()
    return approve(db, by, row.id, months, to_dues=to_dues, until=until)


# ---- a payment corrected, taken back, changed while it waits (owner 2026-12-28, ADR-205) -------

# what an edit may change on any payment: words that move no money and no date of the package
FACTS = ("method", "reference", "paid_on", "note")


def _plan_state(org: Organisation) -> dict:
    """what an approval changes on the shop, as plain JSON"""
    return {
        "plan": org.plan,
        "monthly_fee": str(org.monthly_fee) if org.monthly_fee is not None else None,
        "modules": list(org.modules) if org.modules is not None else None,
        "fee_deal": dict(org.fee_deal) if org.fee_deal else None,
        "expires": org.plan_expires_at.isoformat() if org.plan_expires_at else None,
        "started": org.plan_started_at.isoformat() if org.plan_started_at else None,
    }


def _at(v: str | None) -> dt.datetime | None:
    if not v:
        return None
    t = dt.datetime.fromisoformat(v)
    return t if t.tzinfo else t.replace(tzinfo=dt.UTC)


def _same_end(a: dt.datetime | None, b: dt.datetime | None) -> bool:
    if a is None or b is None:
        return a is b
    a = a if a.tzinfo else a.replace(tzinfo=dt.UTC)
    b = b if b.tzinfo else b.replace(tzinfo=dt.UTC)
    return abs((a - b).total_seconds()) < 1


def undo_check(db: Session, p: FeePayment) -> str | None:
    """Why this approved payment cannot give the shop back what it had (None = it can): the
    package was changed after it (another payment, months given on credit, a date set by hand),
    or the payment is from before undo was kept. Its money can still be taken back alone."""
    if p.status != APPROVED:
        return None
    if not isinstance(p.undo, dict):
        return "old"
    org = db.get(Organisation, p.organisation_id)
    if not _same_end(org.plan_expires_at, _at(p.undo.get("after_expires"))):
        return "changed"
    return None


def _not_void(p: FeePayment) -> None:
    if p.status == VOID:
        raise Conflict(
            code="fee_void",
            message_en="This payment was already taken back",
            message_ur="یہ ادائیگی پہلے ہی واپس لی جا چکی ہے",
        )


def _restore(db: Session, org: Organisation, snap: dict, by: uuid.UUID) -> None:
    """the shop's package as it was just before the payment was approved"""
    after = _plan_state(org)
    org.plan = snap.get("plan") or org.plan
    org.monthly_fee = Decimal(snap["monthly_fee"]) if snap.get("monthly_fee") else org.monthly_fee
    org.modules = snap.get("modules")
    org.fee_deal = snap.get("fee_deal")
    org.plan_expires_at = _at(snap.get("expires"))
    org.plan_started_at = _at(snap.get("started"))
    shop = db.scalar(select(Shop).where(Shop.organisation_id == org.id).order_by(Shop.created_at))
    record_audit(
        db,
        shop_id=shop.id,
        user_id=by,
        entity="organisation",
        entity_id=org.id,
        action="plan_undo",
        before=after,
        after=_plan_state(org),
    )


def void(
    db: Session,
    admin: User,
    payment_id: uuid.UUID,
    *,
    reason: str,
    keep_plan: bool = False,
    commit: bool = True,
) -> FeePayment:
    """The provider takes a payment back. A waiting or refused one is only marked; an approved
    one also gives the shop back the package, fee, modules and end date it had before — unless
    the package was changed after it (`undo_check`), when only its money is taken back if the
    provider says so (`keep_plan`) and the end date is his to set. The row is kept as "void"."""
    p = db.get(FeePayment, payment_id)
    if p is None:
        raise NotFound()
    _not_void(p)
    org = db.get(Organisation, p.organisation_id)
    restored = False
    if p.status == APPROVED and not keep_plan:
        why = undo_check(db, p)
        if why:
            raise Conflict(
                code=f"fee_undo_{why}",
                message_en=(
                    "The package was changed after this payment (another payment, months on "
                    "credit or a date set by hand). Take back only its money and set the end "
                    "date yourself, or undo the later change first."
                    if why == "changed"
                    else "This payment is from before undo was kept. Take back only its money "
                    "and set the end date yourself."
                ),
                message_ur=(
                    "اس ادائیگی کے بعد پیکج بدلا گیا۔ صرف رقم واپس لیں اور آخری تاریخ خود لکھیں،"
                    " یا پہلے بعد والی تبدیلی واپس لیں۔"
                    if why == "changed"
                    else "یہ پرانی ادائیگی ہے۔ صرف رقم واپس لیں اور آخری تاریخ خود لکھیں۔"
                ),
            )
        _restore(db, org, p.undo, admin.id)
        restored = True
    was = p.status
    p.status = VOID
    p.voided_at = utcnow()
    p.voided_by = admin.id
    p.void_reason = reason.strip()
    record_audit(
        db,
        shop_id=p.shop_id,
        user_id=admin.id,
        entity="fee_payment",
        entity_id=p.id,
        action="void",
        before={"status": was, "amount": str(p.amount), "receipt_no": p.receipt_no},
        after={"reason": p.void_reason, "plan_restored": restored},
    )
    if commit:
        db.commit()
        db.refresh(p)
    return p


def edit(db: Session, admin: User, payment_id: uuid.UUID, changes: dict) -> FeePayment:
    """The provider fixes a payment's words (how it was paid, the reference, the day, the note) —
    on any payment, as nothing moves. While it waits he may change the amount, the months and the
    order too (the shop's own change, ADR-205). Money of an approved payment is a correction."""
    p = db.get(FeePayment, payment_id)
    if p is None:
        raise NotFound()
    _not_void(p)
    allowed = set(FACTS) | ({"amount", "months", "package_order"} if p.status == PENDING else set())
    wrong = set(changes) - allowed
    if wrong:
        raise Conflict(
            code="fee_edit_money",
            message_en="An approved payment's amount or months are changed with Correct",
            message_ur="منظور شدہ ادائیگی کی رقم یا مہینے 'درست کریں' سے بدلیں",
        )
    _change(db, p, changes, admin.id)
    db.commit()
    db.refresh(p)
    return p


def _change(db: Session, p: FeePayment, changes: dict, by: uuid.UUID) -> None:
    before = {k: _plain(getattr(p, k)) for k in changes}
    for k, v in changes.items():
        if k == "amount":
            v = money(v)
        elif k in ("method", "reference", "note") and isinstance(v, str):
            v = v.strip() or (None if k != "method" else p.method)
        setattr(p, k, v)
    record_audit(
        db,
        shop_id=p.shop_id,
        user_id=by,
        entity="fee_payment",
        entity_id=p.id,
        action="edit",
        before=before,
        after={k: _plain(getattr(p, k)) for k in changes},
    )


def _plain(v):
    if isinstance(v, Decimal | dt.date | uuid.UUID):
        return str(v)
    return v


def _mine_waiting(db: Session, shop: Shop, payment_id: uuid.UUID) -> FeePayment:
    p = db.get(FeePayment, payment_id)
    if p is None or p.organisation_id != shop.organisation_id:
        raise NotFound()
    if p.status != PENDING:
        raise Conflict(
            code="already_decided",
            message_en="This payment was already checked. Ask the provider to change it.",
            message_ur="اس ادائیگی کی جانچ ہو چکی ہے۔ تبدیلی کے لیے فراہم کنندہ سے کہیں۔",
        )
    return p


def shop_change(
    db: Session, shop: Shop, user: User, payment_id: uuid.UUID, changes: dict
) -> FeePayment:
    """the shop changes its own payment while it waits: the package, the months, the amount"""
    p = _mine_waiting(db, shop, payment_id)
    _change(db, p, changes, user.id)
    db.commit()
    db.refresh(p)
    notify_admin(
        db,
        "fee_submitted_admin",
        {
            "shop": shop.name,
            "amount": f"{p.amount:,.0f}",
            "method": p.method,
            "reference": p.reference or "-",
            "months": p.months,
        },
    )
    db.commit()
    return p


def shop_withdraw(db: Session, shop: Shop, user: User, payment_id: uuid.UUID) -> FeePayment:
    """the shop takes back a payment it reported, before the provider checked it"""
    p = _mine_waiting(db, shop, payment_id)
    p.status = VOID
    p.voided_at = utcnow()
    p.voided_by = user.id
    p.void_reason = "withdrawn by the shop"
    record_audit(
        db,
        shop_id=shop.id,
        user_id=user.id,
        entity="fee_payment",
        entity_id=p.id,
        action="withdraw",
        before={"status": PENDING, "amount": str(p.amount)},
    )
    db.commit()
    db.refresh(p)
    return p


def correct(
    db: Session,
    admin: User,
    payment_id: uuid.UUID,
    *,
    reason: str,
    amount: Decimal,
    months: int,
    method: str | None,
    reference: str | None,
    paid_on: dt.date | None,
    note: str | None,
    order: dict | None,
    until: dt.date | None,
    keep_plan: bool = False,
) -> FeePayment:
    """An approved payment entered wrong: it is taken back (`void`, the shop's package as it was
    before) and entered again as it should have been, with its own receipt that names the old one.
    The old row stays, marked void with the reason."""
    old = db.get(FeePayment, payment_id)
    if old is None:
        raise NotFound()
    _not_void(old)
    if old.status != APPROVED:
        raise Conflict(
            code="fee_correct_waiting",
            message_en="Only an approved payment is corrected. Change or refuse one that waits.",
            message_ur="صرف منظور شدہ ادائیگی درست ہوتی ہے۔",
        )
    void(
        db, admin, old.id, reason=f"corrected: {reason.strip()}", keep_plan=keep_plan, commit=False
    )
    shop = db.get(Shop, old.shop_id)
    new = record_manual(
        db,
        shop,
        by=admin,
        amount=amount,
        method=method or old.method,
        months=months,
        reference=reference if reference is not None else old.reference,
        paid_on=paid_on or old.paid_on,
        note=note if note is not None else old.note,
        order=order if order is not None else old.package_order,
        until=until,
        replaces=old.id,
    )
    return new


def summary(db: Session, p: FeePayment) -> dict:
    """What a payment paid for, in the shop's own figures: what the package costs at its list
    price, what the shop saved (special price, sale, the discount for years), what was paid, and
    the days it covers. Read from the payment's own order (the server's quote of that day) and its
    period; nothing is priced again here. Used by the thank-you and the receipt."""
    from app.modules.public import pricing

    org = db.get(Organisation, p.organisation_id)
    o = p.package_order if isinstance(p.package_order, dict) else None
    d = lambda v: money(Decimal(str(v or 0)))
    to_dues = d(p.to_dues)
    if o:
        total = d(o.get("total"))
        actual = d(o.get("recurring")) + d(o.get("once")) + d(o.get("saved"))
        # the provider may take less than the quote (his own discount): the package total is what
        # was taken for it, so the page never shows a total that the amount does not match
        took = money(max(Decimal(0), p.amount - to_dues))
        total = min(total, took)
        plan = o.get("plan") or org.plan
    else:
        plan = org.plan
        prices = pricing.get(db).get("prices", {})
        actual = d(prices.get(plan)) * (p.months or 0)
        total = money(max(Decimal(0), p.amount - to_dues))
        actual = max(actual, total)
    saved = money(max(Decimal(0), actual - total))
    end = p.period_to or (org.plan_expires_at.date() if org.plan_expires_at else None)
    return {
        "plan": plan,
        "months": p.months,
        "amount": p.amount,
        "actual": actual,
        "saved": saved,
        "total": total,
        "to_dues": to_dues,
        "discount_pct": int(o.get("discount_pct") or 0) if o else 0,
        "from": p.period_from,
        "to": end,
        # the next fee is due the day after the last day paid for
        "next": (end + dt.timedelta(days=1)) if end else None,
        "receipt_no": p.receipt_no,
    }


# ---- a package extended on credit (ADR-053) --------------------------------------------------


def _day(t: dt.datetime | None) -> dt.date | None:
    return t.date() if t else None


def extend_on_credit(
    db: Session,
    admin: User,
    shop: Shop,
    *,
    months: int,
    amount: Decimal,
    due_on: dt.date | None,
    note: str | None,
) -> FeeDue:
    """The provider extends the package now and the customer pays later (agreed by word). The
    shop never sees a "credit" option; it sees the fee as unpaid on its fees page and invoice."""
    org = shop.organisation
    start = _day(org.plan_expires_at)
    if start is None or start < shop_today():
        start = shop_today()  # an expired plan restarts from today, as set_plan does
    # added before set_plan, which commits: the extension and its unpaid fee are saved together
    due = FeeDue(
        organisation_id=org.id,
        shop_id=shop.id,
        invoice_no=_next_no(db, DUE_SEQ_KEY, "FEE"),
        months=months,
        amount=money(amount),
        period_from=start,
        due_on=due_on,
        note=note or None,
        created_by=admin.id,
    )
    db.add(due)
    plans.set_plan(
        db,
        org,
        by=admin.id,
        plan=None,
        expires_on=None,
        clear_expiry=False,
        extend_months=months,
        monthly_fee=None,
        note=None,
    )
    due.period_to = _day(org.plan_expires_at)
    if org.plan_started_at is None:
        org.plan_started_at = utcnow()
    from app.modules.plan.reminders import clear_for_org

    clear_for_org(db, org.id)
    db.flush()
    record_audit(
        db,
        shop_id=shop.id,
        user_id=admin.id,
        entity="fee_due",
        entity_id=due.id,
        action="extend_on_credit",
        after={
            "invoice_no": due.invoice_no,
            "months": months,
            "amount": str(due.amount),
            "due_on": str(due_on) if due_on else None,
            "until": str(org.plan_expires_at),
        },
    )
    db.commit()
    db.refresh(due)
    return due


def _paid_to_dues(db: Session, org_id: uuid.UUID) -> Decimal:
    v = db.scalar(
        select(func.coalesce(func.sum(FeePayment.to_dues), 0)).where(
            FeePayment.organisation_id == org_id, FeePayment.status == APPROVED
        )
    )
    return money(Decimal(str(v or 0)))


def dues_left(db: Session, org_id: uuid.UUID) -> Decimal:
    owed = db.scalar(
        select(func.coalesce(func.sum(FeeDue.amount), 0)).where(
            FeeDue.organisation_id == org_id, FeeDue.voided_at.is_(None)
        )
    )
    return money(max(Decimal(0), money(Decimal(str(owed or 0))) - _paid_to_dues(db, org_id)))


def dues_left_by_org(db: Session, org_ids: list[uuid.UUID]) -> dict[uuid.UUID, Decimal]:
    """unpaid fee per organisation in two grouped queries (the admin shop list)"""
    if not org_ids:
        return {}
    owed = dict(
        db.execute(
            select(FeeDue.organisation_id, func.sum(FeeDue.amount))
            .where(FeeDue.organisation_id.in_(org_ids), FeeDue.voided_at.is_(None))
            .group_by(FeeDue.organisation_id)
        ).all()
    )
    paid = (
        dict(
            db.execute(
                select(FeePayment.organisation_id, func.sum(FeePayment.to_dues))
                .where(
                    FeePayment.organisation_id.in_(list(owed)),
                    FeePayment.status == APPROVED,
                )
                .group_by(FeePayment.organisation_id)
            ).all()
        )
        if owed
        else {}
    )
    return {
        o: money(
            max(Decimal(0), money(Decimal(str(v or 0))) - money(Decimal(str(paid.get(o) or 0))))
        )
        for o, v in owed.items()
    }


def dues(db: Session, org_id: uuid.UUID, *, for_provider: bool) -> dict:
    """Every package given on credit, oldest first, with what was paid against it (the approved
    payments' `to_dues`, applied oldest first) and what is left: unpaid / partial / paid. The
    provider's note goes only to the provider. A waived row (ADR-208) is in no sum; the provider
    sees it as "void" with its reason, the shop does not see it."""
    rows = list(
        db.scalars(
            select(FeeDue)
            .where(FeeDue.organisation_id == org_id)
            .order_by(FeeDue.created_at, FeeDue.invoice_no)
        ).all()
    )
    pool = _paid_to_dues(db, org_id)
    total = paid_total = Decimal(0)
    out_rows = []
    for d in rows:
        if d.voided_at is not None:
            if for_provider:
                out_rows.append(_void_row(d))
            continue
        paid = min(pool, d.amount)
        pool -= paid
        left = d.amount - paid
        total += d.amount
        paid_total += paid
        row = {
            "id": d.id,
            "invoice_no": d.invoice_no,
            # "late": the late fee of a package not renewed within the grace days (ADR-200)
            "kind": "late" if d.invoice_no.startswith("LATE-") else "package",
            "months": d.months,
            "amount": d.amount,
            "paid": money(paid),
            "left": money(left),
            "status": "paid" if left <= 0 else ("partial" if paid > 0 else "unpaid"),
            "period_from": d.period_from,
            "period_to": d.period_to,
            "due_on": d.due_on,
            "overdue": bool(left > 0 and d.due_on and d.due_on < shop_today()),
            "created_at": d.created_at,
        }
        if for_provider:
            row["note"] = d.note
        out_rows.append(row)
    return {
        "rows": out_rows,
        "total": money(total),
        "paid": money(paid_total),
        "left": money(total - paid_total),
    }


def _void_row(d: FeeDue) -> dict:
    return {
        "id": d.id,
        "invoice_no": d.invoice_no,
        "kind": "late" if d.invoice_no.startswith("LATE-") else "package",
        "months": d.months,
        "amount": d.amount,
        "paid": money(Decimal(0)),
        "left": money(Decimal(0)),
        "status": "void",
        "period_from": d.period_from,
        "period_to": d.period_to,
        "due_on": d.due_on,
        "overdue": False,
        "created_at": d.created_at,
        "note": d.note,
        "void_reason": d.void_reason,
        "voided_at": d.voided_at,
    }


def _due(db: Session, org_id: uuid.UUID, due_id: uuid.UUID) -> FeeDue:
    d = db.get(FeeDue, due_id)
    if d is None or d.organisation_id != org_id:
        raise NotFound()
    if d.voided_at is not None:
        raise Conflict(
            code="fee_due_void",
            message_en="This fee was already waived",
            message_ur="یہ فیس پہلے ہی معاف کی جا چکی ہے",
        )
    return d


def _paid_on(db: Session, d: FeeDue) -> Decimal:
    """what the approved payments put against this row (the same oldest-first share as `dues`)"""
    row = next(
        (r for r in dues(db, d.organisation_id, for_provider=True)["rows"] if r["id"] == d.id), None
    )
    return money(Decimal(str(row["paid"]))) if row else Decimal(0)


def _due_state(d: FeeDue) -> dict:
    return {
        "invoice_no": d.invoice_no,
        "amount": str(d.amount),
        "due_on": str(d.due_on) if d.due_on else None,
        "note": d.note,
    }


def edit_due(
    db: Session, admin: User, org_id: uuid.UUID, due_id: uuid.UUID, changes: dict
) -> FeeDue:
    """Correct an unpaid fee typed wrong (owner 2026-12-29, ADR-208): its amount (not below what
    was paid against it; a late fee's amount is the fine's, waive it instead), the promised day and
    the provider's note. Nothing else moves: the months it gave stay."""
    d = _due(db, org_id, due_id)
    before = _due_state(d)
    if "amount" in changes and changes["amount"] is not None:
        if d.invoice_no.startswith("LATE-"):
            raise Conflict(
                code="fee_due_late",
                message_en="A late fee is set by the fine; waive it instead",
                message_ur="لیٹ فیس جرمانے سے بنتی ہے؛ اسے معاف کریں",
            )
        amount = money(Decimal(str(changes["amount"])))
        if amount <= 0 or amount < _paid_on(db, d):
            raise Conflict(
                code="fee_due_below_paid",
                message_en="The amount cannot be less than what was already paid against it",
                message_ur="رقم اس سے کم نہیں ہو سکتی جو اس میں ادا ہو چکی",
            )
        d.amount = amount
    if "due_on" in changes:
        d.due_on = changes["due_on"]
    if "note" in changes:
        d.note = (changes["note"] or "").strip() or None
    db.flush()
    record_audit(
        db,
        shop_id=d.shop_id,
        user_id=admin.id,
        entity="fee_due",
        entity_id=d.id,
        action="edit",
        before=before,
        after=_due_state(d),
    )
    db.commit()
    db.refresh(d)
    return d


def void_due(
    db: Session,
    admin: User,
    org_id: uuid.UUID,
    due_id: uuid.UUID,
    *,
    reason: str,
    take_back_months: bool,
) -> FeeDue:
    """Waive an unpaid fee put in by mistake (ADR-208): the row stays, marked with who, when and
    why, and leaves every sum, the shop's fees page and its invoice. Nothing paid against it may
    be waived (undo that payment first). Months given on credit are taken back only when asked and
    only while the package still ends where this credit left it; otherwise the end stays and is
    the provider's to set on the plan."""
    d = _due(db, org_id, due_id)
    if _paid_on(db, d) > 0:
        raise Conflict(
            code="fee_due_paid",
            message_en="Something was paid against this fee; undo that payment first",
            message_ur="اس فیس میں کچھ ادا ہو چکا ہے؛ پہلے وہ ادائیگی واپس لیں",
        )
    org = db.get(Organisation, org_id)
    moved = None
    if take_back_months and d.months and d.period_from and d.period_to:
        if _day(org.plan_expires_at) != d.period_to:
            raise Conflict(
                code="fee_due_moved",
                message_en="The package's end changed after this credit; waive the fee only and set the end on the plan",
                message_ur="اس کے بعد پیکیج کی آخری تاریخ بدل گئی؛ صرف فیس معاف کریں اور تاریخ پلان میں رکھیں",
            )
        moved = {"before": str(org.plan_expires_at)}
        org.plan_expires_at = dt.datetime.combine(d.period_from, dt.time(23, 59), tzinfo=dt.UTC)
        moved["after"] = str(org.plan_expires_at)
    d.voided_at = utcnow()
    d.voided_by = admin.id
    d.void_reason = reason.strip()
    db.flush()
    record_audit(
        db,
        shop_id=d.shop_id,
        user_id=admin.id,
        entity="fee_due",
        entity_id=d.id,
        action="void",
        before=_due_state(d),
        after={"reason": d.void_reason, "plan_end": moved},
    )
    if moved:
        from app.modules.plan.reminders import clear_for_org

        clear_for_org(db, org.id)
    db.commit()
    db.refresh(d)
    return d


def stats(db: Session) -> dict:
    """pending count and this month's approved total, for the dashboard"""
    first = shop_today().replace(day=1)
    pending = db.scalar(select(func.count(FeePayment.id)).where(FeePayment.status == PENDING))
    month = db.scalar(
        select(func.coalesce(func.sum(FeePayment.amount), 0)).where(
            FeePayment.status == APPROVED,
            FeePayment.handled_at
            >= day_start(first),  # the shop's month, not UTC's (00:00–05:00 PKT on the 1st)
        )
    )
    return {
        "pending": pending or 0,
        "month_total": money(Decimal(str(month or 0))),
        "month": first.strftime("%Y-%m"),
    }


def out(p: FeePayment) -> dict:
    return {
        "id": p.id,
        "amount": p.amount,
        "method": p.method,
        "reference": p.reference,
        "proof_path": p.proof_path,
        "months": p.months,
        "note": p.note,
        "status": p.status,
        "decision_note": p.decision_note,
        "created_at": p.created_at,
        "handled_at": p.handled_at,
        "paid_on": p.paid_on,
        "receipt_no": p.receipt_no,
        "to_dues": p.to_dues,
        "order": p.package_order,
        "period_from": p.period_from,
        "period_to": p.period_to,
        "voided_at": p.voided_at,
        "void_reason": p.void_reason,
    }
