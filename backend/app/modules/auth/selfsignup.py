"""A shopkeeper opens his own shop with a free trial (owner 2026-11-30, ADR-157).

Off unless SELF_SIGNUP is on. The shop is an ordinary `trial` shop whose plan ends after the
provider's trial days (Super admin → Pricing) with no days of grace; after that the usual soft-lock
and the fee screens apply, and the first approved fee gives the usual grace back.

What keeps it from being abused: a mobile number has one shop ever (`phone_taken`), the number is
proved with a code when SIGNUP_OTP is on, one address opens only a few shops a day, the whole
service opens only so many a day, and the provider is told of every one."""

import datetime as dt

from fastapi import Request
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.errors import AppError
from app.core.ratelimit import FailureLimiter
from app.db.base import utcnow
from app.modules.auth.models import Organisation, Shop, User

# shops opened from one address in a day (kept in memory, like the login limiter)
_per_ip = FailureLimiter(max_failures=3, window_seconds=86_400)


class SignupBusy(AppError):
    status_code = 429
    code = "signup_busy"
    message_en = "A shop cannot be opened from here right now. Message us on WhatsApp and we will open it for you."
    message_ur = (
        "ابھی یہاں سے دکان نہیں کھل سکتی۔ ہمیں واٹس ایپ پر پیغام بھیجیں، ہم آپ کی دکان کھول دیں گے۔"
    )


def is_open() -> bool:
    """never on a one-PC install: its shop has its own trial (ADR-155)"""
    return settings.self_signup and not settings.local_mode


def address(request: Request) -> str:
    """the visitor's address as the proxy in front reports it (Traefik → Caddy → here)"""
    fwd = (request.headers.get("x-forwarded-for") or "").split(",")[0].strip()
    return fwd or (request.client.host if request.client else "") or "unknown"


def trial_days(db: Session) -> int:
    from app.modules.public import pricing

    return int(pricing.get(db)["trial_days"])


def guard(db: Session, ip: str) -> None:
    """before the shop is made: not too many from this address, not too many today"""
    _per_ip.max = max(1, settings.self_signup_per_ip)
    try:
        _per_ip.check(f"signup:{ip}")
    except AppError:
        raise SignupBusy() from None
    start = dt.datetime.combine(utcnow().date(), dt.time.min, tzinfo=dt.UTC)
    today = db.scalar(
        select(func.count(Organisation.id)).where(
            Organisation.signup_source.is_not(None), Organisation.created_at >= start
        )
    )
    if (today or 0) >= settings.self_signup_daily:
        raise SignupBusy()


def start_trial(db: Session, org: Organisation, source: str | None) -> None:
    """on the new organisation, before it is saved"""
    from app.modules.public.visits import clean_source

    org.plan = "trial"
    org.signup_source = clean_source(source)
    days = trial_days(db)
    if days > 0:
        org.plan_expires_at = utcnow() + dt.timedelta(days=days)
        org.grace_days = 0


def opened(db: Session, user: User, shop: Shop, ip: str) -> None:
    """after the shop is made: count it against the address and tell the provider (best effort)"""
    _per_ip.fail(f"signup:{ip}")
    try:
        _tell_provider(db, user, shop)
    except Exception:  # noqa: BLE001 — a message that cannot be queued never undoes a signup
        db.rollback()


def _tell_provider(db: Session, user: User, shop: Shop) -> None:
    from app.modules.admin.access import _home_shop
    from app.modules.notifications import jobs
    from app.modules.notifications.models import Channel
    from app.modules.notifications.service import queue

    to = settings.admin_whatsapp or (min(settings.superusers) if settings.superusers else None)
    admin = (
        db.scalar(select(User).where(User.phone.in_(list(settings.superusers))))
        if settings.superusers
        else None
    )
    home = _home_shop(db, admin) if admin else None
    if not to or home is None:
        return
    org = shop.organisation
    queue(
        db,
        home,
        channel=Channel.WHATSAPP,
        audience="admin",
        recipient=to,
        template_key="trial_signup_admin",
        lang="en",
        ctx={
            "name": user.name,
            "shop": shop.name,
            "city": shop.city or "-",
            "phone": user.phone,
            "source": org.signup_source or "-",
            "until": org.plan_expires_at.date().isoformat() if org.plan_expires_at else "-",
        },
        event_type="trial_signup",
        document_type="shop",
        document_id=shop.id,
    )
    db.commit()
    jobs.dispatch(db)
