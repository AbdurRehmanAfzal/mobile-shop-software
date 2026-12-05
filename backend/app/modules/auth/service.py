import datetime as dt
import uuid
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.errors import Conflict, Forbidden, NotFound, Unauthorized, ValidationFailed
from app.core.permissions import Role, clean_access
from app.core.ratelimit import login_limiter
from app.core.security import create_token, decode_token, hash_password, hash_pin, verify_password
from app.db.base import utcnow
from app.modules.audit.service import record_audit
from app.modules.auth.models import Organisation, Shop, User, UserShop
from app.modules.auth.schemas import (
    ShopCreate,
    ShopUpdate,
    SignupRequest,
    StaffCreate,
    StaffUpdate,
    TokenPair,
)
from app.modules.ledger.service import ensure_default_cash_account


def _tokens(
    user: User, db: Session | None = None, method: str | None = None, sid=None
) -> TokenPair:
    # owner 2026-11-14 (ADR-074): a new sign-in starts a login session; the tokens carry its id
    if sid is None and db is not None and method:
        from app.modules.logins import service as logins
        from app.modules.security import service as security

        # owner 2026-11-15 (ADR-080): staff login hours / approved devices, when switched on
        device = security.guard_login(db, user, method)
        sid = logins.start(db, user, method, device)
    return TokenPair(
        access_token=create_token(user.id, user.organisation_id, "access", sid),
        refresh_token=create_token(user.id, user.organisation_id, "refresh", sid),
    )


def phone_taken(db: Session, phone: str) -> bool:
    return db.scalar(select(User.id).where(User.phone == phone)) is not None


def is_superuser(user: User) -> bool:
    """The product owner: may create shops for customers (super admin module)."""
    from app.core.config import settings

    return user.phone in settings.superusers


def signup(db: Session, data: SignupRequest, ip: str = "") -> tuple[User, TokenPair]:
    """A shop opened without the provider: with SELF_SIGNUP a shopkeeper's own shop on a free
    trial (ADR-157), with PUBLIC_SIGNUP the throwaway shops of dev / tests. Otherwise shops are
    created by the product owner through the super admin module."""
    from app.core.config import settings
    from app.modules.auth import selfsignup

    if selfsignup.is_open():
        selfsignup.guard(db, ip)
        user = create_shop_with_owner(db, data, trial_from=data.source or "direct")
        shop = db.scalar(select(Shop).where(Shop.organisation_id == user.organisation_id))
        tokens = _tokens(user, db, "signup")
        selfsignup.opened(db, user, shop, ip)
        return user, tokens
    if not settings.public_signup:
        raise Forbidden(
            code="signup_closed",
            message_en="New shops are opened by OOP Solutions. Please contact us.",
            message_ur="نئی دکان OOP Solutions کھولتا ہے۔ براہ کرم ہم سے رابطہ کریں۔",
        )
    user = create_shop_with_owner(db, data)
    return user, _tokens(user, db, "signup")


def create_shop_with_owner(
    db: Session,
    data: SignupRequest,
    created_by: uuid.UUID | None = None,
    trial_from: str | None = None,
) -> User:
    """A new customer: organisation, shop, its owner login and default cash account.
    `trial_from` (ADR-157): the owner opened it himself from this channel — a free trial."""
    if phone_taken(db, data.phone):
        raise Conflict(
            code="phone_taken",
            message_en="This phone number is already registered",
            message_ur="یہ فون نمبر پہلے سے رجسٹرڈ ہے",
        )
    org = Organisation(name=data.shop_name)
    if trial_from is not None and not settings.local_mode:
        from app.modules.auth import selfsignup

        selfsignup.start_trial(db, org, trial_from)
    if settings.local_mode:  # the one-PC install: every module
        org.plan = "chain"
        if settings.local_trial_days > 0:
            # ADR-155: a trial, then read-only until the provider's key is typed in. No days of
            # grace on top of a trial — the first key gives the usual grace back (plan.redeem).
            org.plan_expires_at = utcnow() + dt.timedelta(days=settings.local_trial_days)
            org.grace_days = 0
    shop = Shop(
        organisation=org,
        name=data.shop_name,
        name_ur=data.shop_name_ur,
        city=data.city,
        phone=data.phone,
        default_locale=data.locale,
    )
    user = User(
        organisation=org,
        name=data.owner_name,
        phone=data.phone,
        email=str(data.email) if data.email else None,
        password_hash=hash_password(data.password),
        role=Role.OWNER,
        locale=data.locale,
        last_login_at=None if created_by else utcnow(),
    )
    db.add_all([org, shop, user])
    db.flush()
    db.add(UserShop(user_id=user.id, shop_id=shop.id))
    ensure_default_cash_account(db, shop.id)
    record_audit(
        db,
        shop_id=shop.id,
        user_id=created_by or user.id,
        entity="shop",
        entity_id=shop.id,
        action="create",
    )
    db.commit()
    return user


def login(db: Session, phone: str, password: str) -> tuple[User, TokenPair]:
    return _login(db, phone, password, use_pin=False)


def login_with_pin(db: Session, phone: str, pin: str) -> tuple[User, TokenPair]:
    return _login(db, phone, pin, use_pin=True)


def _login(db: Session, phone: str, secret: str, *, use_pin: bool) -> tuple[User, TokenPair]:
    key = f"{'pin' if use_pin else 'pw'}:{phone}"
    login_limiter.check(key)
    user = db.scalar(select(User).where(User.phone == phone))
    hashed = (user.pin_hash if use_pin else user.password_hash) if user else None
    if user is None or not verify_password(secret, hashed):
        login_limiter.fail(key)
        raise Unauthorized(
            code="bad_pin" if use_pin else "bad_credentials",
            message_en="Wrong PIN" if use_pin else "Wrong phone number or password",
            message_ur="غلط پن" if use_pin else "فون نمبر یا پاس ورڈ غلط ہے",
        )
    if not user.is_active:
        raise Unauthorized(
            code="user_inactive", message_en="Account disabled", message_ur="اکاؤنٹ بند ہے"
        )
    assert_org_open(db, user)
    login_limiter.reset(key)
    user.last_login_at = utcnow()
    db.commit()
    return user, _tokens(user, db, "pin" if use_pin else "password")


def assert_org_open(db: Session, user: User) -> None:
    """a customer the super admin moved to the bin (ADR-054) cannot sign in or use the app; the
    product owner's own organisation is never in the bin"""
    org = db.get(Organisation, user.organisation_id)
    if org is not None and not org.is_active:
        raise Unauthorized(
            code="shop_closed",
            message_en="This shop has been closed. Please contact support.",
            message_ur="یہ دکان بند کر دی گئی ہے۔ سپورٹ سے رابطہ کریں۔",
        )
    # ADR-170: frozen by the provider until the shop gets in touch
    if org is not None and org.frozen_at is not None:
        raise Unauthorized(
            code="shop_frozen",
            message_en="This account is paused. Please contact the software provider to open it again.",
            message_ur="یہ اکاؤنٹ روک دیا گیا ہے۔ دوبارہ کھلوانے کے لیے سافٹ ویئر فراہم کنندہ سے رابطہ کریں۔",
        )


def set_own_pin(db: Session, user: User, password: str, pin: str | None) -> None:
    if not verify_password(password, user.password_hash):
        raise Unauthorized(
            code="bad_credentials", message_en="Wrong password", message_ur="غلط پاس ورڈ"
        )
    had = bool(user.pin_hash)
    user.pin_hash = hash_pin(pin) if pin else None
    from app.modules.credentials import service as creds  # ADR-088: the history, never the PIN

    creds.log(
        db, user, "pin", "removed" if not pin else "changed" if had else "set", user.id, "self"
    )
    db.commit()


def refresh(db: Session, refresh_token: str) -> tuple[User, TokenPair]:
    payload = decode_token(refresh_token, "refresh")
    user = db.get(User, uuid.UUID(payload["sub"]))
    if user is None or not user.is_active:
        raise Unauthorized(code="user_inactive")
    assert_org_open(db, user)
    from app.modules.logins import service as logins

    sid = payload.get("sid")
    from app.modules.security import service as security

    security.guard_refresh(db, user)  # staff login hours (ADR-080)
    if sid:
        logins.check(db, sid)  # a login the owner ended cannot be renewed
        logins.touch(db, sid)
        return user, _tokens(user, sid=uuid.UUID(sid))
    # a login from before sessions existed: it gets one now, no new sign-in needed
    return user, _tokens(user, db, "resumed")


def shops_for_user(db: Session, user_id: uuid.UUID) -> list[Shop]:
    return list(
        db.scalars(
            select(Shop)
            .join(UserShop, UserShop.shop_id == Shop.id)
            .where(UserShop.user_id == user_id)
            .order_by(Shop.created_at)
        ).all()
    )


# ---- shops -----------------------------------------------------------------


def create_shop(db: Session, owner: User, data: ShopCreate) -> Shop:
    shop = Shop(organisation_id=owner.organisation_id, **data.model_dump())
    db.add(shop)
    db.flush()
    db.add(UserShop(user_id=owner.id, shop_id=shop.id))
    ensure_default_cash_account(db, shop.id)
    record_audit(
        db, shop_id=shop.id, user_id=owner.id, entity="shop", entity_id=shop.id, action="create"
    )
    db.commit()
    return shop


def update_shop(db: Session, actor: User, shop: Shop, data: ShopUpdate) -> Shop:
    changes = data.model_dump(exclude_unset=True)
    before = {k: _plain(getattr(shop, k)) for k in changes}
    if changes.get("print_prefs") is not None:
        # ADR-150: a save of the print ticks from a screen that does not know the bill designs
        from app.modules.auth.profile import keep_designs

        changes["print_prefs"] = keep_designs(shop.print_prefs, changes["print_prefs"])
    for key, value in changes.items():
        if key == "tax_rate" and value is not None:
            value = Decimal(str(value)).quantize(Decimal("0.01"))
        setattr(shop, key, value)
    record_audit(
        db,
        shop_id=shop.id,
        user_id=actor.id,
        entity="shop",
        entity_id=shop.id,
        action="update",
        before=before,
        after={k: _plain(v) for k, v in changes.items()},
    )
    db.commit()
    return shop


# ---- staff -----------------------------------------------------------------


def _org_shop_ids(db: Session, organisation_id: uuid.UUID) -> set[uuid.UUID]:
    return set(db.scalars(select(Shop.id).where(Shop.organisation_id == organisation_id)).all())


def list_staff(db: Session, organisation_id: uuid.UUID) -> list[User]:
    return list(
        db.scalars(
            select(User).where(User.organisation_id == organisation_id).order_by(User.created_at)
        ).all()
    )


def create_staff(db: Session, owner: User, active_shop_id: uuid.UUID, data: StaffCreate) -> User:
    if phone_taken(db, data.phone):
        raise Conflict(
            code="phone_taken",
            message_en="Phone already registered",
            message_ur="فون نمبر پہلے سے موجود ہے",
        )
    allowed = _org_shop_ids(db, owner.organisation_id)
    wanted = set(data.shop_ids) or {active_shop_id}
    if not wanted.issubset(allowed):
        raise ValidationFailed(code="shop_not_in_org")
    user = User(
        organisation_id=owner.organisation_id,
        name=data.name,
        phone=data.phone,
        password_hash=hash_password(data.password),
        pin_hash=hash_pin(data.pin) if data.pin else None,
        role=data.role,
        locale=data.locale,
        access=clean_access(data.role, data.access),
    )
    db.add(user)
    db.flush()
    db.add_all([UserShop(user_id=user.id, shop_id=sid) for sid in wanted])
    record_audit(
        db,
        shop_id=active_shop_id,
        user_id=owner.id,
        entity="user",
        entity_id=user.id,
        action="create",
        after={"name": user.name, "phone": user.phone, "role": user.role, "access": user.access},
    )
    db.commit()
    return user


def update_staff(
    db: Session, owner: User, active_shop_id: uuid.UUID, staff_id: uuid.UUID, data: StaffUpdate
) -> User:
    user = db.get(User, staff_id)
    if user is None or user.organisation_id != owner.organisation_id:
        raise NotFound()
    if user.id == owner.id and data.is_active is False:
        raise ValidationFailed(code="cannot_disable_self")
    if user.role == Role.OWNER and data.role not in (None, Role.OWNER):
        raise ValidationFailed(code="cannot_demote_owner")
    changes = data.model_dump(exclude_unset=True)
    before: dict = {}
    after: dict = {}
    for key, value in changes.items():
        if key == "password":
            user.password_hash = hash_password(value)
            from app.modules.credentials import service as creds  # ADR-088

            creds.log(db, user, "password", "reset", owner.id, "owner")
        elif key == "pin":
            from app.modules.credentials import service as creds  # ADR-088

            creds.log(db, user, "pin", "removed" if not value else "reset", owner.id, "owner")
            user.pin_hash = hash_pin(value) if value else None
        elif key == "shop_ids":
            allowed = _org_shop_ids(db, owner.organisation_id)
            wanted = set(value)
            if not wanted.issubset(allowed):
                raise ValidationFailed(code="shop_not_in_org")
            user.shop_links = [UserShop(user_id=user.id, shop_id=sid) for sid in wanted]
        elif key == "access":
            continue  # after the role, below
        else:
            before[key] = _plain(getattr(user, key))
            setattr(user, key, value)
            after[key] = _plain(value)
    # ADR-146: the switches are kept only where they mean something for the (new) role
    wanted = clean_access(user.role, changes.get("access", user.access))
    if wanted != user.access:
        before["access"] = user.access
        user.access = wanted
        after["access"] = wanted
    record_audit(
        db,
        shop_id=active_shop_id,
        user_id=owner.id,
        entity="user",
        entity_id=user.id,
        action="update",
        before=before,
        after=after,
    )
    db.commit()
    if changes.get("is_active") is False:  # switched off: their logins end now (ADR-080)
        from app.modules.security import service as security

        security.end_user_sessions(db, user.id, owner.id)
    return user


def _plain(value):
    if isinstance(value, Decimal):
        return str(value)
    if isinstance(value, uuid.UUID):
        return str(value)
    return value


def reset_password(db: Session, phone: str, new_password: str) -> tuple[User, TokenPair]:
    """OTP-proven owner of the number sets a new password and is logged in (audit on the home shop)."""
    from app.modules.admin.access import _home_shop

    user = db.scalar(select(User).where(User.phone == phone, User.is_active.is_(True)))
    if user is None:
        raise NotFound()
    user.password_hash = hash_password(new_password)
    user.last_login_at = utcnow()
    from app.modules.credentials import service as creds  # ADR-088: reset with an OTP code

    creds.log(db, user, "password", "reset", None, "code")
    shop = _home_shop(db, user)
    if shop is not None:
        record_audit(
            db,
            shop_id=shop.id,
            user_id=user.id,
            entity="user",
            entity_id=user.id,
            action="password_reset_otp",
            after={"phone": user.phone},
        )
    db.commit()
    login_limiter.reset(f"login:{phone}")
    return user, _tokens(user, db, "reset")
