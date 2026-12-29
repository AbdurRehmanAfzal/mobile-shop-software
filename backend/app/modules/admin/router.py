"""Super admin (the product owner): every customer shop, and opening a new one.

Owner (2026-10-26): shops are not self-service; only the product owner creates them. Super users are
the mobile numbers in SUPERUSER_PHONES.
"""

import uuid
from datetime import UTC, date, datetime, timedelta
from decimal import Decimal
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, File, Query, UploadFile
from fastapi.responses import FileResponse, HTMLResponse, Response
from pydantic import BaseModel, Field
from sqlalchemy import func, select

from app.core.errors import Forbidden, NotFound
from app.core.permissions import Role
from app.core.tenancy import DB, CurrentUser, get_current_user
from app.modules.admin import access, backups, fees, modules, plans, shopdata
from app.modules.admin.fees_router import DuesAdminOut
from app.modules.admin.profile import ProfileIn as ProfileBody
from app.modules.audit.service import record_audit
from app.modules.auth import service
from app.modules.auth.models import Organisation, Shop, User, UserShop
from app.modules.auth.schemas import SignupRequest
from app.modules.public.pricing import PricingIn

router = APIRouter(prefix="/api/v1/admin", tags=["admin"])
Lang = Annotated[str | None, Query(pattern="^(en|ur)$")]


def _super(current: Annotated[CurrentUser, Depends(get_current_user)]) -> CurrentUser:
    if not service.is_superuser(current.user):
        raise Forbidden(
            code="superuser_only",
            message_en="Only the product owner can do this",
            message_ur="یہ صرف پروڈکٹ کا مالک کر سکتا ہے",
        )
    return current


Super = Annotated[CurrentUser, Depends(_super)]


class AdminShopOut(BaseModel):
    id: str
    organisation_id: str
    name: str
    city: str | None
    city_key: str = ""  # ADR-171: one city whatever its spelling
    owner_name: str | None
    owner_phone: str | None
    users: int
    branches: int
    created_at: datetime
    plan: str
    plan_expires_at: datetime | None
    days_left: int | None
    monthly_fee: Decimal
    fee_note: str | None
    plan_status: str
    modules: list[str]
    modules_custom: bool
    fee_due: Decimal = Decimal(0)  # unpaid fee from packages given on credit (ADR-053)
    fee_deal: dict | None = None  # this shop's special price (ADR-098)
    deleted_at: datetime | None = None  # in the bin (ADR-054)
    deleted_reason: str | None = None
    frozen_at: datetime | None = None  # ADR-170
    frozen_reason: str | None = None
    signup_source: str | None = None  # ADR-157: opened by its owner, from this channel
    demo_call_at: datetime | None = None  # ADR-204: when the provider calls to show the software
    demo_note: str | None = None


class DeleteIn(BaseModel):
    confirm_name: str = Field(min_length=1, max_length=200)  # the shop's name, typed again
    reason: str | None = Field(default=None, max_length=200)


class WipeIn(BaseModel):
    confirm_name: str = Field(min_length=1, max_length=200)  # the shop's name, typed again
    reason: str = Field(min_length=1, max_length=200)


class WipeOut(BaseModel):
    id: str
    kind: str  # cleared | erased
    name: str
    shops: list[dict]
    owner_name: str | None
    owner_phone: str | None
    reason: str
    done_by_name: str | None
    done_at: datetime
    rows: dict[str, int]
    total_rows: int
    copy_bytes: int
    files_moved: int


class ShopDataOut(BaseModel):
    customer: str
    shops: list[dict]
    entries: dict[str, int]
    entries_total: int
    everything: dict[str, int]
    everything_total: int
    fee_payments: int
    fee_paid: Decimal
    in_bin: bool
    can_clear: bool
    can_erase: bool


class BackupFileOut(BaseModel):
    name: str
    kind: str  # db | uploads
    source: str  # nightly | manual
    size: int
    at: datetime


class BackupsOut(BaseModel):
    files: list[BackupFileOut]
    last_db_at: datetime | None
    hours_since: int | None
    stale: bool
    nightly_seen: bool
    nightly_last_at: datetime | None
    can_make: bool


class CityOut(BaseModel):
    key: str
    city: str | None
    shops: int
    customers: int
    frozen: int


class FreezeIn(BaseModel):
    reason: str | None = Field(default=None, max_length=200)


class UnfreezeIn(BaseModel):
    give_back_days: bool = False  # add the time it stood frozen to the plan's end date


class ModulesIn(BaseModel):
    modules: list[str] | None  # None = follow the plan


class AdminShopCreate(SignupRequest):
    plan: Literal["trial", "basic", "pro", "chain"] = "trial"
    modules: list[str] | None = None
    request_id: uuid.UUID | None = None  # the landing-page request this shop answers
    # ADR-204: a demo account — when the provider will call, a note, and for how many days it runs
    demo_call_at: datetime | None = None
    demo_note: str | None = Field(default=None, max_length=200)
    demo_days: int | None = Field(default=None, ge=1, le=90)


class DemoCallIn(BaseModel):
    at: datetime | None = None  # None = no call any more
    note: str | None = Field(default=None, max_length=200)


class DemoMessageIn(BaseModel):
    lang: Literal["en", "ur", "roman"] | None = None
    # only right after the shop was made: put into the words, never stored or logged
    password: str | None = Field(default=None, max_length=128)
    site: str | None = Field(default=None, max_length=120)


class PlanIn(BaseModel):
    plan: Literal["trial", "basic", "pro", "chain"] | None = None
    expires_on: date | None = None
    clear_expiry: bool = False
    extend_months: int | None = Field(default=None, ge=1, le=60)
    monthly_fee: Decimal | None = Field(default=None, ge=0)
    note: str | None = Field(default=None, max_length=200)
    # owner addendum 3: this shop's own grace days (None keeps the provider's default)
    grace_days: int | None = Field(default=None, ge=0, le=90)
    set_grace: bool = False


class AdminOrderIn(BaseModel):
    plan: Literal["basic", "pro", "chain"]
    modules: list[str] = Field(default_factory=list, max_length=40)
    addons: list[int] = Field(default_factory=list, max_length=20)
    months: int = Field(ge=1, le=60)  # any number of months, not only whole years


class FeeDealIn(BaseModel):
    plan: Literal["basic", "pro", "chain"]
    price: Decimal = Field(ge=0, le=10_000_000)  # PKR per month for this shop
    months: int | None = Field(default=None, ge=1, le=120)  # None = no end
    note: str | None = Field(default=None, max_length=200)  # shown to the shop


class FeePartIn(BaseModel):
    """ADR-211 (owner 2026-12-30): one way a fee was paid — e.g. "Cash" 2,000"""

    way: str = Field(min_length=1, max_length=30)
    amount: Decimal = Field(gt=0)
    reference: str | None = Field(default=None, max_length=40)


class ManualPaymentIn(BaseModel):
    amount: Decimal = Field(gt=0)
    method: str = Field(default="cash", min_length=1, max_length=60)
    # 0 = the whole payment only clears unpaid fee (ADR-053)
    months: int = Field(default=1, ge=0, le=60)
    reference: str | None = Field(default=None, max_length=80)
    paid_on: date | None = None
    note: str | None = Field(default=None, max_length=300)
    # ADR-098: the package, modules and months this payment is for; the shop gets them at once
    order: AdminOrderIn | None = None
    # ADR-211: paid in several ways; they add up to `amount` and become the payment's "how"
    parts: list[FeePartIn] | None = Field(default=None, max_length=4)


class CreditIn(BaseModel):
    """a package extended now, paid later (agreed by word with the customer; ADR-053)"""

    months: int = Field(ge=1, le=36)
    amount: Decimal = Field(gt=0)
    due_on: date | None = None
    note: str | None = Field(default=None, max_length=300)


class RenewalCodeIn(BaseModel):
    months: int = Field(default=1, ge=1, le=36)
    note: str | None = Field(default=None, max_length=200)


class KeySendIn(BaseModel):
    via: Literal["whatsapp", "sms", "copy", "link"] = "whatsapp"
    site: str = Field(default="", max_length=200)


class KeyRevokeIn(BaseModel):
    reason: str | None = Field(default=None, max_length=200)


class KeyRenewIn(BaseModel):
    months: int | None = Field(default=None, ge=1, le=36)
    revoke_old: bool = True


class DeploymentIn(BaseModel):
    deployment: Literal["cloud", "local"]


class BillingIn(BaseModel):
    bank: dict | None = None
    support: dict | None = None
    schedule: dict | None = None
    note: dict | None = None
    qr_path: str | None = None


class PasswordIn(BaseModel):
    password: str = Field(min_length=6, max_length=128)
    user_id: uuid.UUID | None = None


class PasswordSetOut(BaseModel):
    user_id: str
    name: str
    phone: str


class PasswordRequestOut(BaseModel):
    id: uuid.UUID
    shop_id: uuid.UUID
    shop_name: str
    user_id: uuid.UUID
    name: str
    phone: str
    role: str
    sent_to: str
    created_at: datetime
    handled_at: datetime | None


class AccountIn(BaseModel):
    label: str = Field(min_length=1, max_length=40)  # e.g. Easypaisa, SadaPay, Meezan Bank
    account_name: str = Field(default="", max_length=80)
    number: str = Field(min_length=3, max_length=60)  # number or IBAN
    note: str | None = Field(default=None, max_length=120)


class FeeRowOut(BaseModel):
    id: uuid.UUID
    shop_id: uuid.UUID
    shop_name: str
    plan: str
    plan_expires_at: datetime | None
    amount: Decimal
    method: str
    reference: str | None
    proof_path: str | None
    months: int
    note: str | None
    status: str
    decision_note: str | None
    created_at: datetime
    handled_at: datetime | None
    paid_on: date | None = None
    receipt_no: str | None = None
    to_dues: Decimal = Decimal(0)
    fee_due: Decimal = Decimal(0)
    order: dict | None = None
    # ADR-205: the days it paid for, a payment taken back, the one it corrected, and why undo
    # cannot give the shop back what it had ("changed" / "old"; None = it can)
    period_from: date | None = None
    period_to: date | None = None
    voided_at: datetime | None = None
    void_reason: str | None = None
    replaces_no: str | None = None
    undo_block: str | None = None


class FeeEditIn(BaseModel):
    """ADR-205: words of any payment; while it waits also its amount, months and order"""

    method: str | None = Field(default=None, min_length=1, max_length=60)
    reference: str | None = Field(default=None, max_length=80)
    paid_on: date | None = None
    note: str | None = Field(default=None, max_length=300)
    amount: Decimal | None = Field(default=None, gt=0)
    months: int | None = Field(default=None, ge=0, le=60)
    order: AdminOrderIn | None = None


class FeeVoidIn(BaseModel):
    reason: str = Field(min_length=3, max_length=200)
    # True = take back only the money; the shop keeps its package and end date
    keep_plan: bool = False


class FeeCorrectIn(BaseModel):
    """an approved payment entered wrong, entered again as it should have been"""

    reason: str = Field(min_length=3, max_length=200)
    amount: Decimal = Field(gt=0)
    months: int = Field(default=1, ge=0, le=60)
    method: str | None = Field(default=None, min_length=1, max_length=60)
    reference: str | None = Field(default=None, max_length=80)
    paid_on: date | None = None
    note: str | None = Field(default=None, max_length=300)
    order: AdminOrderIn | None = None
    # the end date the shop should have, typed by the provider (None = worked out from the months)
    until: date | None = None
    keep_plan: bool = False


class FeeStatsOut(BaseModel):
    pending: int
    month_total: Decimal
    month: str


class DecideIn(BaseModel):
    months: int | None = Field(default=None, ge=0, le=60)
    # False = count the money and the months only; leave the shop's package as it is (ADR-095)
    apply_order: bool = True
    note: str | None = Field(default=None, max_length=200)


class ShopRequestOut(BaseModel):
    id: uuid.UUID
    name: str
    shop_name: str
    city: str | None
    phone: str
    plan: str
    note: str | None
    source: str | None = None
    landing: str | None = None
    created_at: datetime
    handled_at: datetime | None


class EnterOut(BaseModel):
    id: str
    name: str


class BranchIn(BaseModel):
    name: str = Field(min_length=2, max_length=200)
    name_ur: str | None = Field(default=None, max_length=200)
    city: str | None = Field(default=None, max_length=100)


def _rows(db, shops: list[Shop]) -> list[AdminShopOut]:
    """One row per shop; owners, user counts and branch counts come from three grouped queries
    (the dev database holds thousands of e2e shops: per-shop queries took most of a minute)."""
    from app.modules.plan import billing

    org_ids = list({s.organisation_id for s in shops})
    owners: dict[uuid.UUID, User] = {}
    if org_ids:
        for u in db.scalars(
            select(User)
            .where(User.organisation_id.in_(org_ids), User.role == Role.OWNER)
            .order_by(User.created_at)
        ).all():
            owners.setdefault(u.organisation_id, u)
        users = dict(
            db.execute(
                select(User.organisation_id, func.count(User.id))
                .where(User.organisation_id.in_(org_ids))
                .group_by(User.organisation_id)
            ).all()
        )
        branches = dict(
            db.execute(
                select(Shop.organisation_id, func.count(Shop.id))
                .where(Shop.organisation_id.in_(org_ids))
                .group_by(Shop.organisation_id)
            ).all()
        )
    else:
        users, branches = {}, {}
    sched = billing.schedule(db)
    owed = fees.dues_left_by_org(db, org_ids)
    out = []
    for s in shops:
        owner = owners.get(s.organisation_id)
        org = s.organisation
        info = plans.plan_info(org, with_pending=False, sched=sched)
        out.append(
            AdminShopOut(
                id=str(s.id),
                organisation_id=str(s.organisation_id),
                name=s.name,
                city=s.city,
                city_key=shopdata.city_key(s.city),
                owner_name=owner.name if owner else None,
                owner_phone=owner.phone if owner else None,
                users=users.get(s.organisation_id, 0) or 0,
                branches=branches.get(s.organisation_id, 0) or 0,
                created_at=s.created_at,
                plan=org.plan,
                signup_source=org.signup_source,
                plan_expires_at=org.plan_expires_at,
                days_left=info["days_left"],
                monthly_fee=org.monthly_fee,
                fee_note=org.fee_note,
                plan_status=info["status"],
                modules=info["modules"],
                modules_custom=info["modules_custom"],
                fee_due=owed.get(s.organisation_id, Decimal(0)),
                fee_deal=org.fee_deal,
                deleted_at=org.deleted_at,
                deleted_reason=org.deleted_reason,
                frozen_at=org.frozen_at,
                frozen_reason=org.frozen_reason,
                demo_call_at=org.demo_call_at,
                demo_note=org.demo_note,
            )
        )
    return out


def _shop(db, shop_id: uuid.UUID) -> Shop:
    shop = db.get(Shop, shop_id)
    if shop is None:
        raise NotFound()
    return shop


@router.patch("/shops/{shop_id}/plan", response_model=AdminShopOut)
def set_plan(shop_id: uuid.UUID, data: PlanIn, current: Super, db: DB):
    """Plan, monthly fee and expiry of the shop's organisation (all its branches)."""
    shop = _shop(db, shop_id)
    if data.set_grace:
        shop.organisation.grace_days = data.grace_days
    plans.set_plan(
        db,
        shop.organisation,
        by=current.id,
        plan=data.plan,
        expires_on=data.expires_on,
        clear_expiry=data.clear_expiry,
        extend_months=data.extend_months,
        monthly_fee=data.monthly_fee,
        note=data.note,
    )
    db.refresh(shop)
    return _rows(db, [shop])[0]


@router.post("/shops/{shop_id}/enter", response_model=EnterOut)
def enter_shop(shop_id: uuid.UUID, current: Super, db: DB):
    """Open a customer shop as the product owner (recorded in that shop's audit log)."""
    shop = access.enter_shop(db, current.user, shop_id)
    return EnterOut(id=str(shop.id), name=shop.name)


@router.post("/shops/{shop_id}/owner-password", response_model=PasswordSetOut)
def set_owner_password(shop_id: uuid.UUID, data: PasswordIn, current: Super, db: DB):
    """A new password for the shop owner (or one user of the shop) who forgot theirs."""
    u = access.set_password(db, current.user, shop_id, data.password, data.user_id)
    return PasswordSetOut(user_id=str(u.id), name=u.name, phone=u.phone)


class PinIn(BaseModel):
    pin: str | None = Field(default=None, pattern=r"^\d{4,6}$")
    user_id: uuid.UUID | None = None


@router.post("/shops/{shop_id}/owner-pin", response_model=PasswordSetOut)
def set_owner_pin(shop_id: uuid.UUID, data: PinIn, current: Super, db: DB):
    """owner 2026-11-15 (ADR-088): a new quick PIN for the shop owner (or one user)"""
    u = access.set_pin(db, current.user, shop_id, data.pin, data.user_id)
    return PasswordSetOut(user_id=str(u.id), name=u.name, phone=u.phone)


class PhoneIn(BaseModel):
    phone: str = Field(min_length=7, max_length=20)
    user_id: uuid.UUID | None = None


@router.post("/shops/{shop_id}/owner-phone", response_model=PasswordSetOut)
def set_owner_phone(shop_id: uuid.UUID, data: PhoneIn, current: Super, db: DB):
    """owner 2026-12-02: the shop was opened with a wrong number — the owner's (or one user's)
    login number is corrected; the password and everything else stay"""
    u = access.set_phone(db, current.user, shop_id, data.phone, data.user_id)
    return PasswordSetOut(user_id=str(u.id), name=u.name, phone=u.phone)


@router.get("/shops/{shop_id}/credential-history")
def credential_history(shop_id: uuid.UUID, current: Super, db: DB):
    """owner 2026-11-15 (ADR-088): when each password / PIN of the shop changed and by whom"""
    from app.core.errors import NotFound
    from app.modules.auth.models import Shop
    from app.modules.credentials import service as creds

    shop = db.get(Shop, shop_id)
    if shop is None:
        raise NotFound()
    return creds.history(db, shop.organisation_id)


@router.get("/password-requests", response_model=list[PasswordRequestOut])
def password_requests(_: Super, db: DB, open_only: bool = True):
    return access.list_requests(db, open_only)


@router.post("/password-requests/{req_id}/done", status_code=204)
def password_request_done(req_id: uuid.UUID, current: Super, db: DB):
    access.mark_done(db, current.user, req_id)


@router.post("/shops/{shop_id}/branches", response_model=AdminShopOut, status_code=201)
def add_branch(shop_id: uuid.UUID, data: BranchIn, current: Super, db: DB):
    """Another shop for the same owner, opened from the same login."""
    shop = _shop(db, shop_id)
    branch = plans.add_branch(
        db, shop.organisation, by=current.id, name=data.name, name_ur=data.name_ur, city=data.city
    )
    return _rows(db, [branch])[0]


@router.get("/shops", response_model=list[AdminShopOut])
def list_shops(_: Super, db: DB, q: str | None = None, deleted: bool = False):
    """every customer shop; `deleted=true` lists the ones in the bin instead (ADR-054)"""
    stmt = (
        select(Shop)
        .join(Organisation, Organisation.id == Shop.organisation_id)
        .where(Organisation.is_active.is_(not deleted))
        .order_by(Shop.created_at.desc())
    )
    if q:
        stmt = stmt.where(Shop.name.ilike(f"%{q}%"))
    return _rows(db, list(db.scalars(stmt).all()))


@router.post("/shops", response_model=AdminShopOut, status_code=201)
def create_shop(data: AdminShopCreate, current: Super, db: DB):
    """Open a shop for a customer: their shop name and their own owner login (phone + password),
    the plan and, when not the plan's defaults, the modules switched on (owner 2026-10-29)."""
    user = service.create_shop_with_owner(db, data, created_by=current.id)
    shop = db.scalar(select(Shop).where(Shop.organisation_id == user.organisation_id))
    org = shop.organisation
    org.plan = data.plan
    modules.assert_trades_something(data.modules)
    org.modules = modules.clean(data.modules)
    if data.demo_days:
        from app.db.base import utcnow

        org.plan_expires_at = utcnow() + timedelta(days=data.demo_days)
    if data.demo_call_at is not None:
        from app.modules.admin import demo

        demo.set_call(db, shop, at=data.demo_call_at, note=data.demo_note, by=current.id)
    if data.request_id is not None:
        from app.modules.public.router import ShopRequest

        req = db.get(ShopRequest, data.request_id)
        if req is not None and req.handled_at is None:
            req.handled_at = datetime.now(tz=UTC)
            req.handled_by = current.id
    db.commit()
    db.refresh(shop)
    return _rows(db, [shop])[0]


# ---- a shop's forgotten security PIN (ADR-148) -----------------------------------------------


@router.get("/pin-resets")
def pin_resets(_: Super, db: DB, open_only: bool = True):
    """who asked for a PIN reset: shop, owner, phone, time — never anything about the PIN"""
    from app.modules.privacy import service as privacy

    return privacy.reset_requests(db, open_only)


@router.post("/pin-resets/{reset_id}/{action}")
def pin_reset_decide(
    reset_id: uuid.UUID, action: Literal["approve", "reject"], admin: Super, db: DB
):
    """after checking the owner outside the app: approve (a one-time code to pass on) or reject"""
    from app.modules.privacy import service as privacy

    return privacy.decide_reset(db, admin.user, reset_id, action == "approve")


@router.get("/visits")
def site_visits(_: Super, db: DB, days: int = 30):
    """ADR-156: visits to the public pages and requests, by source, page and day"""
    from app.db.base import utcnow
    from app.modules.public import visits

    today = utcnow().date()
    return visits.summary(db, today - timedelta(days=max(1, min(days, 366)) - 1), today)


@router.get("/shop-requests", response_model=list[ShopRequestOut])
def shop_requests(_: Super, db: DB, open_only: bool = True):
    from app.modules.public.router import ShopRequest

    stmt = select(ShopRequest).order_by(ShopRequest.created_at.desc())
    if open_only:
        stmt = stmt.where(ShopRequest.handled_at.is_(None))
    return list(db.scalars(stmt.limit(200)).all())


@router.post("/shop-requests/{req_id}/done", status_code=204)
def shop_request_done(req_id: uuid.UUID, current: Super, db: DB):
    from app.modules.public.router import ShopRequest

    req = db.get(ShopRequest, req_id)
    if req is None:
        raise NotFound()
    req.handled_at = datetime.now(tz=UTC)
    req.handled_by = current.id
    db.commit()


@router.get("/pricing")
def get_pricing(_: Super, db: DB):
    """owner 2026-11-16 (ADR-092): the prices the landing page shows"""
    from app.modules.public import pricing

    return pricing.get(db)


@router.put("/pricing")
def set_pricing(data: PricingIn, _: Super, db: DB):
    from app.modules.public import pricing

    return pricing.set_(db, data)


@router.get("/billing")
def get_billing(_: Super, db: DB):
    """bank / support / schedule / note / QR — the provider's billing settings (docs/19 §A)"""
    from app.modules.plan import billing

    v = billing.get(db)
    return {**v, "placeholders": billing.is_placeholder(v), "wallets": fees.accounts(db)}


@router.put("/billing")
def put_billing(data: BillingIn, current: Super, db: DB):
    from app.modules.plan import billing

    before = billing.get(db)
    v = billing.set_(db, data.model_dump(exclude_none=True))
    home = db.scalar(
        select(Shop)
        .join(UserShop, UserShop.shop_id == Shop.id)
        .where(UserShop.user_id == current.id)
        .order_by(Shop.created_at)
    )
    if home is not None:
        record_audit(
            db,
            shop_id=home.id,
            user_id=current.id,
            entity="billing",
            entity_id=None,
            action="update",
            before={"schedule": before["schedule"]},
            after={"schedule": v["schedule"]},
        )
        db.commit()
    return {**v, "placeholders": billing.is_placeholder(v), "wallets": fees.accounts(db)}


@router.post("/shops/{shop_id}/payments", response_model=FeeRowOut, status_code=201)
def record_payment(shop_id: uuid.UUID, data: ManualPaymentIn, current: Super, db: DB):
    """A payment received by hand: logged as verified and the plan extended at once."""
    shop = _shop(db, shop_id)
    snap = None
    if data.order is not None:
        from app.modules.plan import order as orders

        q = orders.quote(db, shop.organisation, any_months=True, **data.order.model_dump())
        snap = orders.snapshot(q)
    method, reference, note = data.method, data.reference, data.note
    if data.parts:
        method, reference, note = fees.parts_words(data.parts, data.amount, reference, note)
    p = fees.record_manual(
        db,
        shop,
        by=current.user,
        amount=data.amount,
        method=method,
        months=data.order.months if data.order else data.months,
        order=snap,
        reference=reference,
        paid_on=data.paid_on,
        note=note,
    )
    return next(r for r in fees.listing(db, None) if r["id"] == p.id)


@router.post("/shops/{shop_id}/quote")
def quote_for_shop(shop_id: uuid.UUID, data: AdminOrderIn, _: Super, db: DB):
    """ADR-098: what a package, modules and months cost this shop (its special price and any
    sale counted), before the provider records the payment"""
    from app.modules.plan import order as orders
    from app.modules.shopaudit.router import plain

    shop = _shop(db, shop_id)
    return plain(orders.quote(db, shop.organisation, any_months=True, **data.model_dump()))


@router.put("/shops/{shop_id}/deal", response_model=AdminShopOut)
def set_fee_deal(shop_id: uuid.UUID, data: FeeDealIn, current: Super, db: DB):
    """ADR-098: this shop gets a package at a special monthly price for a number of months"""
    from app.modules.plan import order as orders

    shop = _shop(db, shop_id)
    orders.set_deal(
        db,
        shop.organisation,
        by=current.user.id,
        shop_id=shop.id,
        plan=data.plan,
        price=data.price,
        months=data.months,
        note=data.note,
    )
    db.refresh(shop)
    return _rows(db, [shop])[0]


@router.delete("/shops/{shop_id}/deal", response_model=AdminShopOut)
def remove_fee_deal(shop_id: uuid.UUID, current: Super, db: DB):
    from app.modules.plan import order as orders

    shop = _shop(db, shop_id)
    orders.clear_deal(db, shop.organisation, by=current.user.id, shop_id=shop.id)
    db.refresh(shop)
    return _rows(db, [shop])[0]


@router.post("/shops/{shop_id}/credit", response_model=AdminShopOut, status_code=201)
def extend_on_credit(shop_id: uuid.UUID, data: CreditIn, current: Super, db: DB):
    """Extend the package now; the fee stays unpaid until the customer pays (ADR-053). Only the
    provider has this; the shop sees the fee as unpaid on its fees page and invoice."""
    shop = _shop(db, shop_id)
    fees.extend_on_credit(
        db,
        current.user,
        shop,
        months=data.months,
        amount=data.amount,
        due_on=data.due_on,
        note=data.note,
    )
    db.refresh(shop)
    return _rows(db, [shop])[0]


@router.get("/shops/{shop_id}/fee-dues", response_model=DuesAdminOut)
def fee_dues(shop_id: uuid.UUID, _: Super, db: DB):
    """the shop's packages given on credit: paid / left per invoice, with the provider's notes"""
    shop = _shop(db, shop_id)
    return fees.dues(db, shop.organisation_id, for_provider=True)


class DueEditIn(BaseModel):
    amount: Decimal | None = Field(default=None, gt=0, max_digits=14, decimal_places=2)
    due_on: date | None = None
    note: str | None = Field(default=None, max_length=500)


class DueVoidIn(BaseModel):
    reason: str = Field(min_length=2, max_length=300)
    take_back_months: bool = False


@router.patch("/shops/{shop_id}/fee-dues/{due_id}", response_model=DuesAdminOut)
def edit_fee_due(shop_id: uuid.UUID, due_id: uuid.UUID, data: DueEditIn, current: Super, db: DB):
    """correct an unpaid fee typed wrong: amount, promised day, note (ADR-208)"""
    shop = _shop(db, shop_id)
    fees.edit_due(
        db, current.user, shop.organisation_id, due_id, data.model_dump(exclude_unset=True)
    )
    return fees.dues(db, shop.organisation_id, for_provider=True)


@router.post("/shops/{shop_id}/fee-dues/{due_id}/void", response_model=DuesAdminOut)
def void_fee_due(shop_id: uuid.UUID, due_id: uuid.UUID, data: DueVoidIn, current: Super, db: DB):
    """waive an unpaid fee put in by mistake; kept as "void" with the reason (ADR-208)"""
    shop = _shop(db, shop_id)
    fees.void_due(
        db,
        current.user,
        shop.organisation_id,
        due_id,
        reason=data.reason,
        take_back_months=data.take_back_months,
    )
    return fees.dues(db, shop.organisation_id, for_provider=True)


@router.get("/shops/{shop_id}/fee-invoice", response_class=HTMLResponse)
def fee_invoice(shop_id: uuid.UUID, _: Super, db: DB, lang: Lang = None):
    """the same fee invoice the shop sees (never the provider's notes), to print or send"""
    from app.modules.plan.invoice import fee_invoice_html

    return HTMLResponse(fee_invoice_html(db, _shop(db, shop_id), ur=lang == "ur"))


RenewLang = Annotated[str | None, Query(pattern="^(en|ur|roman)$")]
RenewMonths = Annotated[int, Query(ge=1, le=60)]
# ADR-201: the whole bill, only the earlier fee still unpaid, or only the coming period
RenewPart = Annotated[str, Query(pattern="^(all|pending|current)$")]


@router.get("/shops/{shop_id}/renewal-invoice", response_class=HTMLResponse)
def renewal_invoice(
    shop_id: uuid.UUID,
    _: Super,
    db: DB,
    lang: RenewLang = None,
    months: RenewMonths = 1,
    part: RenewPart = "all",
    format: Annotated[str, Query(pattern="^(a4|thermal)$")] = "a4",
):
    """owner 2026-12-20 (ADR-197): what the shop pays to keep its package, to print or send when
    it is about to end — A4 or 80 mm, in the shop's language unless another is asked"""
    from app.modules.plan import renewal_invoice as ri

    return HTMLResponse(
        ri.page(db, _shop(db, shop_id), lang=lang, fmt=format, months=months, part=part)
    )


@router.get("/shops/{shop_id}/renewal-invoice/message")
def renewal_invoice_message(
    shop_id: uuid.UUID,
    _: Super,
    db: DB,
    lang: RenewLang = None,
    months: RenewMonths = 1,
    part: RenewPart = "all",
):
    """the WhatsApp words that go with the renewal invoice, and the owner's number"""
    from app.modules.plan import renewal_invoice as ri

    return ri.message(db, _shop(db, shop_id), lang=lang, months=months, part=part)


@router.get("/profile")
def get_profile(_: Super, db: DB):
    """owner 2026-12-20 (ADR-199): the provider's own profile — company, person, services, logo"""
    from app.modules.admin import profile

    return {**profile.get(db), "logo": profile.logo_data_uri()}


@router.put("/profile")
def put_profile(data: ProfileBody, current: Super, db: DB):
    from app.modules.admin import profile

    before = profile.get(db)
    v = profile.set_(db, data)
    home = db.scalar(
        select(Shop)
        .join(UserShop, UserShop.shop_id == Shop.id)
        .where(UserShop.user_id == current.id)
        .order_by(Shop.created_at)
    )
    if home is not None:
        keys = ("name", "email", "phone", "sites")
        record_audit(
            db,
            shop_id=home.id,
            user_id=current.id,
            entity="provider_profile",
            entity_id=None,
            action="update",
            before={k: before[k] for k in keys},
            after={k: v[k] for k in keys},
        )
        db.commit()
    return {**v, "logo": profile.logo_data_uri()}


@router.post("/profile/logo")
async def put_profile_logo(_: Super, db: DB, file: Annotated[UploadFile, File()]):
    from app.modules.admin import profile

    profile.save_logo(file.content_type or "", await file.read())
    return {**profile.get(db), "logo": profile.logo_data_uri()}


@router.delete("/profile/logo")
def delete_profile_logo(_: Super, db: DB):
    from app.modules.admin import profile

    profile.remove_logo()
    return {**profile.get(db), "logo": None}


CardSite = Annotated[str | None, Query(max_length=120)]


@router.get("/shops/{shop_id}/login-card", response_class=HTMLResponse)
def login_card(
    shop_id: uuid.UUID,
    _: Super,
    db: DB,
    lang: RenewLang = None,
    site: CardSite = None,
    format: Annotated[str, Query(pattern="^(a4|thermal)$")] = "a4",
):
    """owner 2026-12-20 (ADR-198): how the shop gets in again on a new phone or laptop — its login
    number and the addresses, as a card with the provider's services. Never a password or a PIN."""
    from app.modules.admin import logincard

    return HTMLResponse(logincard.page(db, _shop(db, shop_id), lang=lang, fmt=format, site=site))


@router.get("/shops/{shop_id}/login-card/message")
def login_card_message(
    shop_id: uuid.UUID, _: Super, db: DB, lang: RenewLang = None, site: CardSite = None
):
    from app.modules.admin import logincard

    return logincard.message(db, _shop(db, shop_id), lang=lang, site=site)


# ---- a demo account, the price list, the message before a package ends (ADR-204) -------------


@router.put("/shops/{shop_id}/demo-call", response_model=AdminShopOut)
def set_demo_call(shop_id: uuid.UUID, data: DemoCallIn, current: Super, db: DB):
    """when the provider will call the shopkeeper to show the software (None = no call)"""
    from app.modules.admin import demo

    shop = _shop(db, shop_id)
    demo.set_call(db, shop, at=data.at, note=data.note, by=current.id)
    db.commit()
    db.refresh(shop)
    return _rows(db, [shop])[0]


@router.post("/shops/{shop_id}/demo-message")
def demo_message(shop_id: uuid.UUID, data: DemoMessageIn, _: Super, db: DB):
    """the WhatsApp words of a demo account: login, addresses, until when, the call. A password
    sent here is only put into the words (POST, so it is never in an address or a log)."""
    from app.modules.admin import demo

    return demo.message(
        db, _shop(db, shop_id), lang=data.lang, password=data.password, site=data.site
    )


@router.get("/demo-calls")
def demo_calls(_: Super, db: DB):
    from app.modules.admin import demo

    return demo.upcoming(db)


PriceLang = Annotated[str, Query(pattern="^(en|ur|roman)$")]
PriceText = Annotated[str, Query(max_length=300)]


def _offers(
    basic: Decimal | None, pro: Decimal | None, chain: Decimal | None
) -> dict[str, Decimal]:
    return {
        k: v.quantize(Decimal(1))
        for k, v in (("basic", basic), ("pro", pro), ("chain", chain))
        if v is not None and Decimal(0) <= v <= Decimal(10_000_000)
    }


Offer = Annotated[Decimal | None, Query(ge=0, le=10_000_000)]


@router.get("/price-list", response_class=HTMLResponse)
def price_list(
    _: Super,
    db: DB,
    lang: PriceLang = "roman",
    format: Annotated[str, Query(pattern="^(a4|thermal)$")] = "a4",
    plans: Annotated[str | None, Query(max_length=60)] = None,
    parts: Annotated[str | None, Query(max_length=120)] = None,
    to: Annotated[str, Query(max_length=80)] = "",
    note: PriceText = "",
    basic: Offer = None,
    pro: Offer = None,
    chain: Offer = None,
):
    """every package's price, setup, contents and yearly price, the modules and services sold on
    their own and the trial — from the provider's own prices. `basic` / `pro` / `chain`: a monthly
    price offered to this one shopkeeper, printed beside the list price and never stored."""
    from app.modules.admin import pricelist

    return HTMLResponse(
        pricelist.page(
            db,
            lang=lang,
            fmt=format,
            plans_=pricelist.clean_plans(plans),
            parts=pricelist.clean_parts(parts),
            to=to.strip(),
            note=note.strip(),
            offers=_offers(basic, pro, chain),
        )
    )


@router.get("/price-list/message")
def price_list_message(
    _: Super,
    db: DB,
    lang: PriceLang = "roman",
    plans: Annotated[str | None, Query(max_length=60)] = None,
    parts: Annotated[str | None, Query(max_length=120)] = None,
    to: Annotated[str, Query(max_length=80)] = "",
    note: PriceText = "",
    basic: Offer = None,
    pro: Offer = None,
    chain: Offer = None,
    site: CardSite = None,
):
    from app.modules.admin import pricelist

    return pricelist.message(
        db,
        lang=lang,
        plans_=pricelist.clean_plans(plans),
        parts=pricelist.clean_parts(parts),
        to=to.strip(),
        note=note.strip(),
        offers=_offers(basic, pro, chain),
        site=site,
    )


@router.get("/plan-ending")
def plan_ending(_: Super, db: DB):
    """who gets the renewal invoice on WhatsApp next, and what went out lately"""
    from app.modules.plan import clockguard, ending_wa

    return ending_wa.overview(db, clockguard.now(db))


@router.post("/plan-ending/{message_id}/sent", status_code=204)
def plan_ending_sent(message_id: uuid.UUID, _: Super, db: DB):
    """the provider opened WhatsApp with it and sent it himself"""
    from app.db.base import utcnow
    from app.modules.admin.fees import provider_home
    from app.modules.notifications.models import Message, MessageStatus
    from app.modules.plan import ending_wa

    home = provider_home(db)
    m = db.get(Message, message_id)
    if m is None or home is None or m.shop_id != home.id or m.event_type != ending_wa.EVENT:
        raise NotFound()
    m.status, m.sent_at, m.provider = MessageStatus.SENT, utcnow(), "manual"
    db.commit()


@router.post("/shops/{shop_id}/delete", response_model=AdminShopOut)
def delete_customer(shop_id: uuid.UUID, data: DeleteIn, current: Super, db: DB):
    """Move the customer (all its branches) to the bin (ADR-054): nobody of theirs can sign in,
    it leaves the lists, figures and night jobs; every row stays and a restore brings it back."""
    from app.modules.admin import bin as bin_

    shop = _shop(db, shop_id)
    bin_.delete(db, current.user, shop, confirm_name=data.confirm_name, reason=data.reason)
    db.refresh(shop)
    return _rows(db, [shop])[0]


@router.post("/shops/{shop_id}/freeze", response_model=AdminShopOut)
def freeze_customer(shop_id: uuid.UUID, data: FreezeIn, current: Super, db: DB):
    """ADR-170: nobody of this customer can sign in until the provider opens it again; it stays in
    the lists and every row stays"""
    from app.modules.admin import freeze as fz

    shop = _shop(db, shop_id)
    fz.freeze(db, current.user, shop, reason=data.reason)
    db.refresh(shop)
    return _rows(db, [shop])[0]


@router.post("/shops/{shop_id}/unfreeze", response_model=AdminShopOut)
def unfreeze_customer(shop_id: uuid.UUID, data: UnfreezeIn, current: Super, db: DB):
    """open a frozen customer again, exactly as it was"""
    from app.modules.admin import freeze as fz

    shop = _shop(db, shop_id)
    fz.unfreeze(db, current.user, shop, give_back_days=data.give_back_days)
    db.refresh(shop)
    return _rows(db, [shop])[0]


def _wipe_out(w: shopdata.DataWipe) -> WipeOut:
    return WipeOut(
        id=str(w.id),
        kind=w.kind,
        name=w.name,
        shops=w.shops or [],
        owner_name=w.owner_name,
        owner_phone=w.owner_phone,
        reason=w.reason,
        done_by_name=w.done_by_name,
        done_at=w.done_at,
        rows=w.rows or {},
        total_rows=w.total_rows,
        copy_bytes=w.copy_bytes,
        files_moved=w.files_moved,
    )


def _zip(blob: bytes, name: str) -> Response:
    return Response(
        content=blob,
        media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="{name}"'},
    )


@router.get("/cities", response_model=list[CityOut])
def shops_by_city(_: Super, db: DB):
    """ADR-171: how many shops and customers there are in each city (the bin is not counted)"""
    return shopdata.cities(db)


@router.get("/shops/{shop_id}/data", response_model=ShopDataOut)
def shop_data(shop_id: uuid.UUID, current: Super, db: DB):
    """ADR-171: what this customer holds and what a clear / a removal for ever would take away"""
    return shopdata.preview(db, current.user, _shop(db, shop_id))


@router.get("/shops/{shop_id}/backup")
def shop_backup(shop_id: uuid.UUID, current: Super, db: DB):
    """ADR-171: every row of this customer as one zip (JSON + CSV); sign-in secrets are left out"""
    shop = _shop(db, shop_id)
    blob, counts = shopdata.backup_zip(db, shop.organisation)
    record_audit(
        db,
        shop_id=shop.id,
        user_id=current.id,
        entity="organisation",
        entity_id=shop.organisation_id,
        action="provider_backup",
        after={"rows": sum(counts.values())},
    )
    db.commit()
    return _zip(blob, f"mobileshop-full-backup-{date.today().isoformat()}.zip")


@router.post("/shops/{shop_id}/clear", response_model=WipeOut)
def clear_customer(shop_id: uuid.UUID, data: WipeIn, current: Super, db: DB):
    """ADR-171: the customer's entries go, the shop / logins / settings stay; a full copy is saved
    on the server first"""
    return _wipe_out(
        shopdata.clear(
            db, current.user, _shop(db, shop_id), confirm_name=data.confirm_name, reason=data.reason
        )
    )


@router.post("/shops/{shop_id}/erase", response_model=WipeOut)
def erase_customer(shop_id: uuid.UUID, data: WipeIn, current: Super, db: DB):
    """ADR-171: a customer in the bin is removed for ever; a full copy is saved on the server first"""
    return _wipe_out(
        shopdata.erase(
            db, current.user, _shop(db, shop_id), confirm_name=data.confirm_name, reason=data.reason
        )
    )


@router.get("/backups", response_model=BackupsOut)
def software_backups(_: Super):
    """ADR-172: the backups of the whole software — the server's nightly files and the ones
    taken from here — and whether the last one is older than a day"""
    return backups.listing()


@router.post("/backups", response_model=BackupsOut)
def software_backup_now(current: Super, db: DB):
    """ADR-172: a backup of the whole database, now (every shop)"""
    return backups.make(db, current.user)


@router.get("/backups/{name}")
def software_backup_file(name: str, current: Super, db: DB):
    """one backup file; only a name the list gave"""
    path = backups.file_of(db, current.user, name)
    return FileResponse(path, media_type="application/octet-stream", filename=name)


@router.get("/wipes", response_model=list[WipeOut])
def data_wipes(_: Super, db: DB):
    """ADR-171: what was cleared or removed for ever, newest first"""
    return [_wipe_out(w) for w in shopdata.wipes(db)]


@router.get("/wipes/{wipe_id}/copy")
def wipe_copy(wipe_id: uuid.UUID, _: Super, db: DB):
    """the full copy the server took before that clear / removal"""
    row, path = shopdata.copy_file(db, wipe_id)
    return _zip(path.read_bytes(), f"mobileshop-copy-{row.done_at:%Y-%m-%d}-{row.kind}.zip")


@router.post("/shops/{shop_id}/restore", response_model=AdminShopOut)
def restore_customer(shop_id: uuid.UUID, current: Super, db: DB):
    """bring a customer back from the bin, exactly as it was"""
    from app.modules.admin import bin as bin_

    shop = _shop(db, shop_id)
    bin_.restore(db, current.user, shop)
    db.refresh(shop)
    return _rows(db, [shop])[0]


@router.post("/shops/{shop_id}/renewal-code")
def renewal_code(shop_id: uuid.UUID, data: RenewalCodeIn, current: Super, db: DB):
    """A signed code the owner pastes in More → Software fees (works offline, once). Kept in
    `license_keys` (docs/28) so it can be found, resent, renewed or revoked later."""
    from app.modules.admin import licenses

    shop = _shop(db, shop_id)
    key = licenses.issue(db, shop, current.id, data.months, data.note)
    code = key.code
    record_audit(
        db,
        shop_id=shop.id,
        user_id=current.id,
        entity="organisation",
        entity_id=shop.organisation_id,
        action="renewal_code_issued",
        after={"months": data.months},
    )
    db.commit()
    return {
        "code": code,
        "months": data.months,
        "shop": shop.name,
        "key": licenses.to_out(key, shop.name),
    }


@router.get("/payment-accounts")
def payment_accounts(_: Super, db: DB):
    return fees.accounts(db)


@router.put("/payment-accounts")
def set_payment_accounts(data: list[AccountIn], current: Super, db: DB):
    return fees.set_accounts(db, current.user, [a.model_dump() for a in data])


@router.get("/fee-payments", response_model=list[FeeRowOut])
def fee_payments(
    _: Super,
    db: DB,
    status: str | None = Query(default=None, pattern="^(pending|approved|rejected|void)$"),
):
    return fees.listing(db, status)


@router.get("/fee-stats", response_model=FeeStatsOut)
def fee_stats(_: Super, db: DB):
    return fees.stats(db)


@router.get("/fee-payments/{payment_id}/receipt", response_class=HTMLResponse)
def fee_receipt(
    payment_id: uuid.UUID,
    _: Super,
    db: DB,
    lang: RenewLang = None,
    format: Annotated[str, Query(pattern="^(a4|thermal)$")] = "a4",
):
    """owner 2026-12-02: the receipt of any approved payment — also one the provider recorded
    himself — to print or send to the shop, A4 or 80 mm (the same page the shop prints)"""
    from app.modules.plan import receipt as rc

    p = db.get(fees.FeePayment, payment_id)
    if p is None:
        raise NotFound(code="receipt_not_found")
    return HTMLResponse(rc.page(db, p, lang=lang, fmt=format))


@router.post("/fee-payments/{payment_id}/approve", response_model=FeeRowOut)
def approve_fee(payment_id: uuid.UUID, data: DecideIn, current: Super, db: DB):
    p = fees.approve(db, current.user, payment_id, data.months, apply_order=data.apply_order)
    return next(r for r in fees.listing(db, None) if r["id"] == p.id)


@router.post("/fee-payments/{payment_id}/reject", response_model=FeeRowOut)
def reject_fee(payment_id: uuid.UUID, data: DecideIn, current: Super, db: DB):
    p = fees.reject(db, current.user, payment_id, data.note)
    return next(r for r in fees.listing(db, None) if r["id"] == p.id)


def _fee_row(db, payment_id: uuid.UUID) -> dict:
    return fees.listing(db, None, ids=[payment_id])[0]


@router.get("/shops/{shop_id}/fee-payments", response_model=list[FeeRowOut])
def shop_fee_payments(shop_id: uuid.UUID, _: Super, db: DB):
    """ADR-205: every payment of this customer, newest first — waiting, approved, refused, void"""
    return fees.for_org(db, _shop(db, shop_id).organisation_id)


@router.patch("/fee-payments/{payment_id}", response_model=FeeRowOut)
def edit_fee(payment_id: uuid.UUID, data: FeeEditIn, current: Super, db: DB):
    """ADR-205: fix a payment's words; while it waits, also its amount, months and package"""
    raw = data.model_dump(exclude_unset=True)
    order = raw.pop("order", None)
    if order is not None:
        from app.modules.plan import order as orders

        p = db.get(fees.FeePayment, payment_id)
        if p is None:
            raise NotFound()
        org = db.get(Organisation, p.organisation_id)
        q = orders.quote(db, org, any_months=True, **order)
        raw["package_order"] = orders.snapshot(q)
        raw["months"] = q["months"]
    fees.edit(db, current.user, payment_id, raw)
    return _fee_row(db, payment_id)


@router.post("/fee-payments/{payment_id}/void", response_model=FeeRowOut)
def void_fee(payment_id: uuid.UUID, data: FeeVoidIn, current: Super, db: DB):
    """ADR-205: take a payment back with a reason; an approved one gives the shop back what it had"""
    fees.void(db, current.user, payment_id, reason=data.reason, keep_plan=data.keep_plan)
    return _fee_row(db, payment_id)


@router.post("/fee-payments/{payment_id}/correct", response_model=FeeRowOut, status_code=201)
def correct_fee(payment_id: uuid.UUID, data: FeeCorrectIn, current: Super, db: DB):
    """ADR-205: an approved payment entered wrong — taken back and entered again, with its reason"""
    p = db.get(fees.FeePayment, payment_id)
    if p is None:
        raise NotFound()
    snap = None
    if data.order is not None:
        from app.modules.plan import order as orders

        org = db.get(Organisation, p.organisation_id)
        snap = orders.snapshot(orders.quote(db, org, any_months=True, **data.order.model_dump()))
    new = fees.correct(
        db,
        current.user,
        payment_id,
        reason=data.reason,
        amount=data.amount,
        months=data.order.months if data.order else data.months,
        method=data.method,
        reference=data.reference,
        paid_on=data.paid_on,
        note=data.note,
        order=snap,
        until=data.until,
        keep_plan=data.keep_plan,
    )
    return _fee_row(db, new.id)


@router.get("/shops/{shop_id}", response_model=AdminShopOut)
def one_shop(shop_id: uuid.UUID, _: Super, db: DB):
    """ADR-205: one customer, for its own page in the control room"""
    return _rows(db, [_shop(db, shop_id)])[0]


@router.get("/modules")
def module_catalogue(_: Super):
    """every switchable module with its names, and each plan's defaults"""
    return {"modules": modules.MODULES, "plans": modules.PLAN_DEFAULTS}


@router.patch("/shops/{shop_id}/modules", response_model=AdminShopOut)
def set_modules(shop_id: uuid.UUID, data: ModulesIn, current: Super, db: DB):
    shop = _shop(db, shop_id)
    org = shop.organisation
    before = modules.effective(org)
    modules.assert_trades_something(data.modules)
    org.modules = modules.clean(data.modules)
    record_audit(
        db,
        shop_id=shop.id,
        user_id=current.id,
        entity="organisation",
        entity_id=org.id,
        action="modules",
        before={"modules": before},
        after={"modules": modules.effective(org)},
    )
    db.commit()
    db.refresh(shop)
    return _rows(db, [shop])[0]


# ---- provider console (docs/28) ------------------------------------------------------------------


@router.get("/business/overview")
def business_overview(_: Super, db: DB):
    """MRR, collections (total / this month / last month / by month / by channel / by plan),
    pending, coming and overdue fees, cloud vs one-PC, who is using the app, keys"""
    from app.modules.admin import business
    from app.modules.shopaudit.router import plain

    return plain(business.overview(db))


@router.get("/business/shops")
def business_shops(
    _: Super,
    db: DB,
    q: str | None = Query(default=None, max_length=80),
    deployment: str | None = Query(default=None, pattern="^(cloud|local)$"),
    status: str | None = Query(
        default=None, pattern="^(ok|due|due_soon|expired|locked|unlimited)$"
    ),
):
    from app.modules.admin import business
    from app.modules.shopaudit.router import plain

    return plain(business.shops(db, q, deployment, status))


@router.get("/business/payments")
def business_payments(
    _: Super,
    db: DB,
    method: str | None = Query(default=None, max_length=60),
    status: str | None = Query(default=None, pattern="^(pending|approved|rejected|void)$"),
    q: str | None = Query(default=None, max_length=80),
    date_from: date | None = None,
    date_to: date | None = None,
):
    from app.modules.admin import business
    from app.modules.shopaudit.router import plain

    return plain(business.payments(db, method, status, q, date_from, date_to))


@router.get("/business/keys")
def business_keys(
    _: Super,
    db: DB,
    status: str | None = Query(default=None, pattern="^(issued|redeemed|revoked)$"),
    shop_id: uuid.UUID | None = None,
    q: str | None = Query(default=None, max_length=80),
):
    from app.modules.admin import business

    return business.keys(db, status, shop_id, q)


def _key_audit(db, current, k, action: str, after: dict | None = None) -> None:
    record_audit(
        db,
        shop_id=k.shop_id,
        user_id=current.id,
        entity="license_key",
        entity_id=k.id,
        action=action,
        after=after or {},
    )


@router.post("/keys/{key_id}/send")
def send_key(key_id: uuid.UUID, data: KeySendIn, current: Super, db: DB):
    """resend a key: WhatsApp / SMS links with the key, its steps and the magic link (free — the
    owner's own phone sends it); a fresh 7-day link when the old one ran out"""
    from app.modules.admin import licenses

    k = licenses.get(db, key_id)
    if k.status == licenses.REVOKED:
        raise Forbidden(
            code="key_revoked",
            message_en="This key was revoked",
            message_ur="یہ کی منسوخ ہو چکی ہے",
        )
    exp = licenses._aware(k.view_expires_at)
    if not k.view_token or not exp or exp < datetime.now(tz=UTC):
        licenses.new_link(k)
    licenses.mark_sent(k, data.via)
    shop = _shop(db, k.shop_id)
    owner = _rows(db, [shop])[0]
    _key_audit(db, current, k, "key_sent", {"via": data.via})
    db.commit()
    return {
        **licenses.share_links(k, shop.name, owner.owner_phone, data.site or ""),
        "key": licenses.to_out(k, shop.name),
    }


@router.post("/keys/{key_id}/revoke")
def revoke_key(key_id: uuid.UUID, data: KeyRevokeIn, current: Super, db: DB):
    from app.modules.admin import licenses

    k = licenses.get(db, key_id)
    licenses.revoke(k, data.reason)
    _key_audit(db, current, k, "key_revoked", {"reason": data.reason})
    db.commit()
    return licenses.to_out(k, _shop(db, k.shop_id).name)


@router.post("/keys/{key_id}/renew")
def renew_key(key_id: uuid.UUID, data: KeyRenewIn, current: Super, db: DB):
    """a new key for the same shop (same months unless changed); the old unused one is revoked"""
    from app.modules.admin import licenses

    old = licenses.get(db, key_id)
    shop = _shop(db, old.shop_id)
    if data.revoke_old and old.status == licenses.ISSUED:
        licenses.revoke(old, "renewed")
    k = licenses.issue(
        db, shop, current.id, data.months or old.months, old.note, renewed_from=old.id
    )
    _key_audit(db, current, k, "key_renewed", {"from": str(old.id), "months": k.months})
    db.commit()
    return licenses.to_out(k, shop.name)


@router.post("/keys/{key_id}/link")
def new_key_link(key_id: uuid.UUID, current: Super, db: DB):
    """a fresh magic link (the old one stops working)"""
    from app.modules.admin import licenses

    k = licenses.get(db, key_id)
    if k.status == licenses.REVOKED:
        raise Forbidden(
            code="key_revoked",
            message_en="This key was revoked",
            message_ur="یہ کی منسوخ ہو چکی ہے",
        )
    licenses.new_link(k)
    _key_audit(db, current, k, "key_link")
    db.commit()
    return {"token": k.view_token, "key": licenses.to_out(k, _shop(db, k.shop_id).name)}


@router.patch("/shops/{shop_id}/deployment")
def set_deployment(shop_id: uuid.UUID, data: DeploymentIn, current: Super, db: DB):
    """cloud (website / Android app) or the one-PC Windows install"""
    shop = _shop(db, shop_id)
    shop.organisation.deployment = data.deployment
    record_audit(
        db,
        shop_id=shop.id,
        user_id=current.id,
        entity="organisation",
        entity_id=shop.organisation_id,
        action="deployment",
        after={"deployment": data.deployment},
    )
    db.commit()
    return {"deployment": data.deployment}
