"""Freezing a customer (owner 2026-12-05, ADR-170): the provider gave a shop its account and the
shopkeeper is not using it. Until he gets in touch, nobody of that shop can sign in or use the app.

Unlike the bin (ADR-054) the customer stays where it was: in the shop lists, the provider's
figures and the night jobs, with every row untouched. Opening it again brings it back exactly as
it was; the days it stood frozen can be given back on the plan's end date."""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import Conflict, Forbidden
from app.db.base import utcnow
from app.modules.audit.service import record_audit
from app.modules.auth import service
from app.modules.auth.models import Shop, User


def _home(db: Session, shop: Shop) -> Shop:
    first = db.scalar(
        select(Shop).where(Shop.organisation_id == shop.organisation_id).order_by(Shop.created_at)
    )
    return first or shop


def freeze(db: Session, admin: User, shop: Shop, *, reason: str | None) -> None:
    org = shop.organisation
    if org.id == admin.organisation_id or any(
        service.is_superuser(u)
        for u in db.scalars(select(User).where(User.organisation_id == org.id))
    ):
        raise Forbidden(
            code="own_shop",
            message_en="Your own shop cannot be frozen",
            message_ur="آپ اپنی دکان منجمد نہیں کر سکتے",
        )
    if not org.is_active:
        raise Conflict(
            code="already_deleted",
            message_en="This shop is in the bin; restore it first",
            message_ur="یہ دکان ڈیلیٹ شدہ میں ہے؛ پہلے بحال کریں",
        )
    if org.frozen_at is not None:
        raise Conflict(
            code="already_frozen",
            message_en="This shop is already frozen",
            message_ur="یہ دکان پہلے ہی منجمد ہے",
        )
    org.frozen_at = utcnow()
    org.frozen_by = admin.id
    org.frozen_reason = (reason or "").strip() or None
    record_audit(
        db,
        shop_id=_home(db, shop).id,
        user_id=admin.id,
        entity="organisation",
        entity_id=org.id,
        action="frozen",
        after={"reason": org.frozen_reason},
    )
    db.commit()


def unfreeze(db: Session, admin: User, shop: Shop, *, give_back_days: bool) -> None:
    org = shop.organisation
    if org.frozen_at is None:
        raise Conflict(
            code="not_frozen",
            message_en="This shop is not frozen",
            message_ur="یہ دکان منجمد نہیں ہے",
        )
    at = org.frozen_at if org.frozen_at.tzinfo else org.frozen_at.replace(tzinfo=utcnow().tzinfo)
    stood = utcnow() - at
    before = {"frozen_at": at.isoformat(), "reason": org.frozen_reason}
    # the time it could not be used does not count against what it paid for
    if give_back_days and org.plan_expires_at is not None:
        org.plan_expires_at = org.plan_expires_at + stood
    org.frozen_at = None
    org.frozen_by = None
    org.frozen_reason = None
    record_audit(
        db,
        shop_id=_home(db, shop).id,
        user_id=admin.id,
        entity="organisation",
        entity_id=org.id,
        action="unfrozen",
        before=before,
        after={"days_given_back": stood.days if give_back_days else 0},
    )
    db.commit()
