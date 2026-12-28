"""A WhatsApp by itself before a package ends (owner 2026-12-28, ADR-204): when a shop's package
has a week left (`billing.schedule.auto_wa_days`, 0 = off) — or a trial / demo has two days left
(`auto_wa_trial_days`) — the shop's owner gets the renewal invoice's own words (ADR-197) once.

It is no second message of its own: the text is `renewal_invoice.message`, so the figures are
`order.quote`'s and the warnings are the invoice's. The message waits in the provider's own outbox
(his shop's Messages, like the "new shop request" ones): with the WhatsApp Cloud API set on the
server it goes out by itself (`jobs.dispatch`, template key `plan_ending`), without it the provider
sends it from there with one tap.

Once per ending: `job_runs` holds one row per shop and the day the package ends, so a renewal (a new
end) gets its own message next time. Never on a one-PC install, for a customer in the bin or frozen,
the provider's own shop, a shop with a payment waiting to be checked, or before 10 in the morning
(Pakistan's time)."""

import datetime as dt
import logging
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.modules.admin import plans
from app.modules.admin.fees import PENDING, FeePayment, provider_home
from app.modules.auth.models import Organisation, Shop, User
from app.modules.notifications.models import Channel, JobRun, Message, MessageStatus
from app.modules.notifications.service import wa_link

log = logging.getLogger("notifications")

JOB = "plan_end_wa"
TEMPLATE = "plan_ending"
EVENT = "plan_ending"
HOUR = 10
TZ = ZoneInfo("Asia/Karachi")


def days_for(org: Organisation, sched: dict) -> int:
    key = "auto_wa_trial_days" if org.plan == "trial" else "auto_wa_days"
    try:
        return max(0, int(sched.get(key) or 0))
    except (TypeError, ValueError):
        return 0


def _ends(org: Organisation) -> dt.date:
    exp = org.plan_expires_at
    if exp.tzinfo is None:
        exp = exp.replace(tzinfo=dt.UTC)
    return exp.astimezone(dt.UTC).date()


def _provider_orgs(db: Session) -> set:
    if not settings.superusers:
        return set()
    return set(
        db.scalars(
            select(User.organisation_id).where(User.phone.in_(list(settings.superusers)))
        ).all()
    )


def due(db: Session, now: dt.datetime, sched: dict) -> list[tuple[Organisation, Shop, int]]:
    """the shops that should get the message now (and have not had it for this ending)"""
    mine = _provider_orgs(db)
    out = []
    for org in db.scalars(
        select(Organisation).where(
            Organisation.is_active.is_(True),
            Organisation.deleted_at.is_(None),
            Organisation.frozen_at.is_(None),
            Organisation.plan_expires_at.is_not(None),
        )
    ).all():
        if org.id in mine:
            continue
        days = days_for(org, sched)
        left = plans.days_left(org, now)
        if not days or left is None or left < 0 or left > days:
            continue
        waiting = db.scalar(
            select(FeePayment.id).where(
                FeePayment.organisation_id == org.id, FeePayment.status == PENDING
            )
        )
        if waiting is not None:  # he has paid and waits for the provider
            continue
        shop = db.scalar(
            select(Shop).where(Shop.organisation_id == org.id).order_by(Shop.created_at)
        )
        if shop is None:
            continue
        done = db.scalar(
            select(JobRun.id).where(
                JobRun.shop_id == shop.id, JobRun.job == JOB, JobRun.day == _ends(org)
            )
        )
        if done is None:
            out.append((org, shop, left))
    return out


def sweep(db: Session, now: dt.datetime) -> int:
    """the scheduler's tick: queue the message for every shop that is due"""
    if settings.local_mode:
        return 0
    from app.modules.plan import billing

    sched = billing.schedule(db)
    if not (int(sched.get("auto_wa_days") or 0) or int(sched.get("auto_wa_trial_days") or 0)):
        return 0
    if now.tzinfo is None:
        now = now.replace(tzinfo=dt.UTC)
    if now.astimezone(TZ).hour < HOUR:
        return 0
    home = provider_home(db)
    if home is None:
        return 0
    from app.core.errors import AppError
    from app.modules.plan import renewal_invoice

    n = 0
    for org, shop, _left in due(db, now, sched):
        try:
            msg = renewal_invoice.message(db, shop)
        except AppError:
            continue
        if not msg["phone"]:
            continue
        db.add(JobRun(shop_id=shop.id, job=JOB, day=_ends(org), result="queued"))
        try:
            db.flush()
        except IntegrityError:  # a second worker took it
            db.rollback()
            continue
        db.add(
            Message(
                shop_id=home.id,
                channel=Channel.WHATSAPP,
                audience="customer",
                recipient=msg["phone"],
                template_key=TEMPLATE,
                lang=msg["lang"],
                body=msg["text"],
                link=wa_link(msg["phone"], msg["text"]),
                event_type=EVENT,
                document_type="organisation",
                document_id=org.id,
                status=MessageStatus.QUEUED,
                provider="wa_link",
            )
        )
        db.commit()
        n += 1
    return n


def overview(db: Session, now: dt.datetime) -> dict:
    """for the control room: who gets it next and what went out lately"""
    from app.modules.plan import billing

    sched = billing.schedule(db)
    soon = []
    mine = _provider_orgs(db)
    for org in db.scalars(
        select(Organisation)
        .where(
            Organisation.is_active.is_(True),
            Organisation.deleted_at.is_(None),
            Organisation.frozen_at.is_(None),
            Organisation.plan_expires_at.is_not(None),
        )
        .order_by(Organisation.plan_expires_at)
    ).all():
        left = plans.days_left(org, now)
        days = days_for(org, sched)
        if org.id in mine or not days or left is None or left < 0 or left > days + 7:
            continue
        shop = db.scalar(
            select(Shop).where(Shop.organisation_id == org.id).order_by(Shop.created_at)
        )
        if shop is None:
            continue
        sent = db.scalar(
            select(JobRun.ran_at).where(
                JobRun.shop_id == shop.id, JobRun.job == JOB, JobRun.day == _ends(org)
            )
        )
        soon.append(
            {
                "shop_id": str(shop.id),
                "shop": shop.name,
                "plan": org.plan,
                "days_left": left,
                "on": (_ends(org) - dt.timedelta(days=days)).isoformat(),
                "queued_at": sent,
            }
        )
    home = provider_home(db)
    recent = []
    if home is not None:
        names = {}
        for m in db.scalars(
            select(Message)
            .where(Message.shop_id == home.id, Message.event_type == EVENT)
            .order_by(Message.created_at.desc())
            .limit(50)
        ).all():
            if m.document_id not in names:
                s = db.scalar(
                    select(Shop.name)
                    .where(Shop.organisation_id == m.document_id)
                    .order_by(Shop.created_at)
                )
                names[m.document_id] = s
            recent.append(
                {
                    "id": str(m.id),
                    "shop": names[m.document_id],
                    "to": m.recipient,
                    "status": m.status,
                    "error": m.error,
                    "link": m.link,
                    "at": m.created_at,
                    "sent_at": m.sent_at,
                }
            )
    from app.modules.notifications import provider

    return {
        "days": int(sched.get("auto_wa_days") or 0),
        "trial_days": int(sched.get("auto_wa_trial_days") or 0),
        "auto": provider.configured(),
        "has_home": home is not None,
        "soon": soon,
        "recent": recent,
    }
