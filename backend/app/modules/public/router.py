"""What the landing page needs without a login (owner 2026-10-29): plans, prices, modules, the
product owner's payment accounts, and the "open a shop for me" request that reaches the product
owner's dashboard and WhatsApp."""

import datetime as dt
import uuid
from decimal import Decimal

from fastapi import APIRouter, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy import DateTime, ForeignKey, String, Text, Uuid, select
from sqlalchemy.orm import Mapped, mapped_column

from app.core.config import settings
from app.core.pk import normalise_phone
from app.core.ratelimit import login_limiter
from app.core.tenancy import DB
from app.db.base import Base, UUIDPk, utcnow
from app.modules.admin import fees, modules
from app.modules.admin.access import _home_shop
from app.modules.auth.models import User
from app.modules.notifications import jobs, provider
from app.modules.notifications.models import Channel
from app.modules.notifications.service import queue
from app.modules.public import visits as _visits

router = APIRouter(prefix="/api/v1/public", tags=["public"])


class ShopRequest(UUIDPk, Base):
    """A shopkeeper asking for a shop from the landing page."""

    __tablename__ = "shop_requests"

    name: Mapped[str] = mapped_column(String(200), nullable=False)
    shop_name: Mapped[str] = mapped_column(String(200), nullable=False)
    city: Mapped[str | None] = mapped_column(String(100))
    phone: Mapped[str] = mapped_column(String(20), nullable=False)
    plan: Mapped[str] = mapped_column(String(20), nullable=False)
    note: Mapped[str | None] = mapped_column(Text)
    # ADR-156: the channel the visitor came from and the public page the form was on
    source: Mapped[str | None] = mapped_column(String(40))
    landing: Mapped[str | None] = mapped_column(String(80))
    created_at: Mapped[dt.datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False
    )
    handled_at: Mapped[dt.datetime | None] = mapped_column(DateTime(timezone=True))
    handled_by: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="SET NULL")
    )


class RequestIn(BaseModel):
    name: str = Field(min_length=2, max_length=200)
    shop_name: str = Field(min_length=2, max_length=200)
    city: str | None = Field(default=None, max_length=100)
    phone: str
    plan: str = Field(default="trial", pattern="^(trial|basic|pro|chain)$")
    note: str | None = Field(default=None, max_length=500)
    source: str | None = Field(default=None, max_length=80)
    landing: str | None = Field(default=None, max_length=120)


class VisitIn(BaseModel):
    path: str = Field(default="", max_length=120)
    source: str | None = Field(default=None, max_length=80)


@router.post("/visit", status_code=204)
def visit(data: VisitIn, request: Request, db: DB):
    """ADR-156: one more visit to a public page from a source. Nothing about the visitor is kept;
    a crawler and a one-PC install are not counted."""
    if not settings.local_mode and not _visits.is_bot(request.headers.get("user-agent")):
        _visits.record(db, data.path, data.source, utcnow().date())
    return Response(status_code=204)


@router.get("/info")
def info(db: DB):
    """plans with prices and modules, module names, the accounts to pay into, the contact"""
    from app.modules.public import pricing

    pr = pricing.get(db)
    price = lambda k: int(pr["prices"].get(k, 0))
    return {
        "plans": [
            {
                "key": k,
                "price": price(k),
                "yearly_price": price(k) * pr["yearly_paid_months"],
                "setup_fee": int(pr["setup_fee"].get(k, 0)),
                "modules": v,
            }
            for k, v in modules.PLAN_DEFAULTS.items()
        ],
        "trial_days": pr["trial_days"],
        "yearly_paid_months": pr["yearly_paid_months"],
        "addons": pr["addons"],
        "modules": modules.MODULES,
        "accounts": fees.accounts(db),
        "whatsapp": settings.admin_whatsapp
        or (min(settings.superusers) if settings.superusers else None),
        "signup_otp": settings.signup_otp,
        # ADR-157: the site offers "open your own shop" only when this is true
        "self_signup": settings.self_signup and not settings.local_mode,
        "otp_available": settings.otp_dev_echo or provider.configured(),
    }


@router.post("/shop-requests", status_code=201)
def request_shop(data: RequestIn, db: DB):
    try:
        phone = normalise_phone(data.phone)
    except ValueError:
        from app.core.errors import ValidationFailed

        raise ValidationFailed(
            "bad_phone", "Enter a valid Pakistani mobile number", "درست پاکستانی موبائل نمبر لکھیں"
        ) from None
    key = f"shop-request:{phone}"
    login_limiter.check(key)
    login_limiter.fail(key)
    req = ShopRequest(
        name=data.name.strip(),
        shop_name=data.shop_name.strip(),
        city=(data.city or "").strip() or None,
        phone=phone,
        plan=data.plan,
        note=(data.note or "").strip() or None,
        source=_visits.clean_source(data.source) if data.source else None,
        landing=_visits.clean_path(data.landing) if data.landing else None,
    )
    db.add(req)
    db.flush()
    # the product owner hears about it on WhatsApp (queued through their own shop's outbox)
    admin_phone = settings.admin_whatsapp or (
        min(settings.superusers) if settings.superusers else None
    )
    admin = (
        db.scalar(select(User).where(User.phone.in_(list(settings.superusers))))
        if settings.superusers
        else None
    )
    home = _home_shop(db, admin) if admin else None
    if admin_phone and home is not None:
        queue(
            db,
            home,
            channel=Channel.WHATSAPP,
            audience="admin",
            recipient=admin_phone,
            template_key="shop_request_admin",
            lang="en",
            ctx={
                "name": req.name,
                "shop": req.shop_name,
                "city": req.city or "-",
                "phone": req.phone,
                "plan": req.plan,
            },
            event_type="shop_request",
            document_type="shop_request",
            document_id=req.id,
        )
    db.commit()
    jobs.dispatch(db)
    return {"id": str(req.id), "ok": True}


# ---- provider console (docs/28): the magic link that shows a license key, and the heartbeat --------


@router.get("/repair/{token}")
def repair_status(token: str, db: DB):
    """The customer's repair status page (docs/35 §5 item 5): read-only, from a signed link."""
    from app.modules.repairs import status_link

    return {
        k: (f"{v:.2f}" if isinstance(v, Decimal) else v)
        for k, v in status_link.public_view(db, status_link.job_for(db, token)).items()
    }


@router.get("/bill/{token}")
def bill_check(token: str, db: DB):
    """The page the bill's QR opens (owner 2026-11-07): the bill, read-only, from a signed link."""
    from app.modules.sales import bill_link

    return {
        k: (f"{v:.2f}" if isinstance(v, Decimal) else v)
        for k, v in bill_link.public_view(db, bill_link.invoice_for(db, token)).items()
    }


@router.get("/key/{token}")
def show_key(token: str, db: DB):
    """A shopkeeper who lost the renewal key opens the link sent on WhatsApp / SMS: the key, its
    months and the steps. Valid 7 days; every open is counted."""
    from app.modules.admin import licenses
    from app.modules.auth.models import Shop

    k = licenses.by_token(db, token)
    k.view_count += 1
    k.last_viewed_at = utcnow()
    shop = db.get(Shop, k.shop_id)
    db.commit()
    return {
        "shop": shop.name if shop else "",
        "months": k.months,
        "code": k.code,
        "status": k.status,
        "issued_at": k.issued_at,
        "expires_at": k.view_expires_at,
    }


class HeartbeatIn(BaseModel):
    org_id: uuid.UUID
    install_id: str = Field(min_length=4, max_length=64)
    version: str | None = Field(default=None, max_length=40)
    plan_expires_at: dt.datetime | None = None
    redeemed: list[str] = Field(default_factory=list, max_length=200)


@router.post("/heartbeat")
def heartbeat(data: HeartbeatIn, db: DB):
    """A one-PC install with internet says it is alive (docs/28): the provider sees it as an offline
    customer with its last-seen time and version; keys it redeemed are marked used. The answer
    lists keys the provider revoked."""
    from app.modules.admin import licenses
    from app.modules.auth.models import Organisation

    org = db.get(Organisation, data.org_id)
    if org is None:
        return {"ok": False}
    org.deployment = "local"
    org.install_last_seen_at = utcnow()
    org.install_version = data.version
    for nonce in data.redeemed:
        licenses.mark_redeemed(db, nonce, "local")
    revoked = [
        k.nonce
        for k in db.scalars(
            select(licenses.LicenseKey).where(
                licenses.LicenseKey.organisation_id == org.id,
                licenses.LicenseKey.status == licenses.REVOKED,
            )
        ).all()
    ]
    db.commit()
    return {"ok": True, "revoked": revoked}
