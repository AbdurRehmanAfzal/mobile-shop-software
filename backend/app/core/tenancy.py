"""Request context: current user, organisation and active shop.

Every tenant-scoped endpoint depends on `CurrentContext`. The shop comes from the
`X-Shop-Id` header; if absent and the user has exactly one shop, that shop is used.
A user can never act in a shop they are not assigned to.
"""

import uuid
from dataclasses import dataclass
from typing import Annotated
from urllib.parse import urlencode

from fastapi import Depends, Header, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import Forbidden, Unauthorized
from app.core.permissions import Cap, Role, caps_of
from app.core.security import decode_token
from app.db.session import get_db
from app.modules.auth.models import Organisation, Shop, User, UserShop

_bearer = HTTPBearer(auto_error=False)


@dataclass(slots=True)
class CurrentUser:
    user: User

    @property
    def id(self) -> uuid.UUID:
        return self.user.id

    @property
    def organisation_id(self) -> uuid.UUID:
        return self.user.organisation_id

    @property
    def role(self) -> Role:
        return Role(self.user.role)


@dataclass(slots=True)
class CurrentContext(CurrentUser):
    shop: Shop
    # ADR-147: what the owner's PIN lock takes away from this one request (empty when nothing
    # is locked, the lock is open, or the login is not an owner's)
    locked: frozenset[Cap] = frozenset()
    # ADR-167: what the user's own eye hides on this screen for this one request (part of
    # `locked`, kept apart so the answer does not ask for a PIN)
    hidden: frozenset[Cap] = frozenset()

    @property
    def shop_id(self) -> uuid.UUID:
        return self.shop.id

    def can(self, cap: Cap) -> bool:
        # ADR-146: the role's capabilities less what the owner switched off for this user
        return cap not in self.locked and cap in caps_of(self.role, self.user.access)

    def require(self, cap: Cap) -> None:
        if not self.can(cap):
            if cap in self.locked:
                from app.core.access import held_back

                raise held_back(self, cap)
            raise Forbidden()


def link_target(path: str, query: list[tuple[str, str]]) -> str:
    """The address a link token is bound to: the path and its query, in order, without `dl`."""
    rest = [(k, v) for k, v in query if k != "dl"]
    return path + ("?" + urlencode(rest) if rest else "")


def get_current_user(
    request: Request,
    creds: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)],
    db: Annotated[Session, Depends(get_db)],
) -> CurrentUser:
    if creds is None:
        # a print page / download opened in Chrome from the Android app (see create_link_token)
        dl = request.query_params.get("dl")
        if request.method != "GET" or not dl:
            raise Unauthorized()
        payload = decode_token(dl, "link")
        if payload.get("target") != link_target(
            request.url.path, request.query_params.multi_items()
        ):
            raise Unauthorized(code="link_mismatch")
        request.state.link_shop = payload.get("shop")
        request.state.link_unlock = payload.get("unl")  # ADR-147
    else:
        payload = decode_token(creds.credentials, "access")
    user = db.get(User, uuid.UUID(payload["sub"]))
    if user is None or not user.is_active:
        raise Unauthorized(code="user_inactive")
    from app.modules.auth.service import assert_org_open

    assert_org_open(db, user)
    # owner 2026-11-14 (ADR-074): the login session behind this token
    sid = payload.get("sid")
    request.state.sid = sid
    if sid:
        from app.modules.logins import service as logins

        logins.check(db, sid)
        logins.touch(db, sid)
    _touch(db, user)
    return CurrentUser(user=user)


_touched: dict[uuid.UUID, float] = {}


def _touch(db: Session, user: User) -> None:
    """provider console (docs/28): when a shop last used the app. Written at most once a minute per
    organisation, before the request's own work, so it never mixes with a document's transaction."""
    import time

    from sqlalchemy import update

    from app.db.base import utcnow
    from app.modules.auth.models import Organisation

    now = time.monotonic()
    if now - _touched.get(user.organisation_id, -1e9) < 60:
        return
    _touched[user.organisation_id] = now
    try:
        db.execute(
            update(Organisation)
            .where(Organisation.id == user.organisation_id)
            .values(last_active_at=utcnow())
        )
        db.commit()
    except Exception:  # noqa: BLE001 — activity is best-effort, never blocks a request
        db.rollback()


def get_current_context(
    request: Request,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    x_shop_id: Annotated[str | None, Header(alias="X-Shop-Id")] = None,
) -> CurrentContext:
    if x_shop_id is None:
        x_shop_id = getattr(request.state, "link_shop", None)
    assigned = db.scalars(
        select(Shop)
        .join(UserShop, UserShop.shop_id == Shop.id)
        .join(Organisation, Organisation.id == Shop.organisation_id)
        .where(
            UserShop.user_id == current.id,
            Shop.is_active.is_(True),
            Organisation.is_active.is_(True),
        )
        .order_by(Shop.created_at)
    ).all()
    if not assigned:
        raise Forbidden(
            code="no_shop", message_en="No shop assigned", message_ur="کوئی دکان منسلک نہیں"
        )

    if x_shop_id is None:
        if len(assigned) == 1:
            _plan_gate(current, assigned[0], request, db)
            return _enter(CurrentContext(user=current.user, shop=assigned[0]), request, db)
        raise Forbidden(
            code="shop_required",
            message_en="Select a shop (X-Shop-Id header)",
            message_ur="دکان منتخب کریں",
        )
    try:
        wanted = uuid.UUID(x_shop_id)
    except ValueError as exc:
        raise Forbidden(code="shop_invalid") from exc
    for shop in assigned:
        if shop.id == wanted:
            _plan_gate(current, shop, request, db)
            return _enter(CurrentContext(user=current.user, shop=shop), request, db)
    # the product owner may open any customer shop (owner 2026-10-29); never gated by a plan
    from app.modules.auth.service import is_superuser

    if is_superuser(current.user):
        shop = db.get(Shop, wanted)
        if shop is not None and shop.is_active and shop.organisation.is_active:
            return _enter(CurrentContext(user=current.user, shop=shop), request, db)
    # Deliberately the same error whether the shop exists or not: no enumeration.
    raise Forbidden(
        code="shop_forbidden",
        message_en="Shop not accessible",
        message_ur="یہ دکان قابلِ رسائی نہیں",
    )


def _enter(ctx: CurrentContext, request: Request, db: Session) -> CurrentContext:
    """ADR-146: the owner's switches for this login (nothing happens when none is off)"""
    from app.core import access
    from app.modules.privacy.service import hidden_for, locked_for

    ctx.locked = locked_for(db, ctx.user, ctx.shop_id, request)  # ADR-147
    ctx.hidden = hidden_for(request)  # ADR-167: the screen's eye, for anyone
    if ctx.hidden:
        ctx.locked = ctx.locked | ctx.hidden
    access.gate(ctx, request, db)
    return ctx


def _plan_gate(
    current: CurrentUser, shop: Shop, request: Request, db: Session | None = None
) -> None:
    """An expired subscription (past its grace) may only read; the product owner is never gated."""
    from app.modules.admin.plans import assert_writable
    from app.modules.auth.service import is_superuser

    if is_superuser(current.user):
        return
    grace = None
    if db is not None and shop.organisation.plan_expires_at is not None:
        from app.modules.plan import billing

        grace = (
            billing.schedule(db)["grace_days"]
            if shop.organisation.grace_days is None
            else shop.organisation.grace_days
        )
    assert_writable(shop.organisation, request.method, path=request.url.path, grace=grace)
    from app.modules.admin.modules import assert_module

    assert_module(shop.organisation, request.url.path)


def require_cap(cap: Cap):
    def _dep(ctx: Annotated[CurrentContext, Depends(get_current_context)]) -> CurrentContext:
        ctx.require(cap)
        return ctx

    return _dep


Ctx = Annotated[CurrentContext, Depends(get_current_context)]
DB = Annotated[Session, Depends(get_db)]
