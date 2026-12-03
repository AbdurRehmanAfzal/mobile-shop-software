"""The owner's security PIN (ADR-147): set / change / remove it, choose what it locks, unlock.

How the lock works: `locked_for` gives the capabilities a request must do without. It is empty
for every login that is not an owner, for every shop without a PIN or without a locked area, for
every request that is not a read (GET), and for a request that carries a valid unlock. Otherwise
the locked areas' capabilities are taken away for that one request, and everything that already
asks `ctx.can(...)` — the handlers' cost and profit rules, the gate in `core/access.py`, the
report columns — hides it the same way it does for a staff member (ADR-146). So the PIN adds no
second set of rules: an area is a set of capabilities.
"""

import datetime as dt
import secrets
import uuid

import jwt
from fastapi import Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.errors import Forbidden, ValidationFailed
from app.core.permissions import Cap, Role
from app.core.ratelimit import TooManyAttempts
from app.core.security import create_unlock_token, hash_pin, verify_password
from app.db.base import utcnow
from app.modules.audit.service import record_audit
from app.modules.privacy.models import PinReset, ShopPrivacy

# an area the owner can lock → the capabilities it takes away while locked
AREAS: dict[str, frozenset[Cap]] = {
    "profit": frozenset({Cap.VIEW_PROFIT}),
    "cost": frozenset({Cap.VIEW_COST, Cap.VIEW_PROFIT}),
    "sale_history": frozenset({Cap.VIEW_SALE_HISTORY}),
    "dealer_totals": frozenset({Cap.VIEW_DEALER_TOTALS}),
    "ledger": frozenset({Cap.VIEW_LEDGER}),
    "reports": frozenset({Cap.REPORTS_ALL, Cap.REPORTS_OWN}),
    "export": frozenset({Cap.EXPORT}),
    # ADR-148: the Settings and Staff pages — the one area whose changes are locked too, or a
    # person at the open login could switch the protection (or his own staff switches) off
    "settings": frozenset({Cap.MANAGE_SETTINGS, Cap.MANAGE_STAFF}),
}
# the areas that also lock writing, not only reading
WRITE_LOCKED = ("settings",)
# never behind the PIN: paying the software's fee and the plan (an expired shop must be able to pay)
ALWAYS_OPEN = ("/api/v1/fees", "/api/v1/plan", "/api/v1/privacy")
RESET_MINUTES = 30
TIMEOUTS = (1, 2, 5, 10, 15, 30)
MAX_FAILS = 5
WAIT_MINUTES = 5
NONE: frozenset[Cap] = frozenset()


def _aware(v: dt.datetime | None) -> dt.datetime | None:
    if v is None:
        return None
    return v if v.tzinfo else v.replace(tzinfo=dt.UTC)


def _on(row: ShopPrivacy | None) -> list[str]:
    """the areas that are locked: none without a PIN"""
    if row is None or not row.pin_hash:
        return []
    return [k for k in AREAS if (row.areas or {}).get(k) is True]


def _unlocked(row: ShopPrivacy, user_id: uuid.UUID, request: Request | None) -> dt.datetime | None:
    """when this request's unlock ends, or None if it carries no valid one. An unlock belongs to
    one user in one shop and to the PIN it was made with."""
    if request is None:
        return None
    # a print page / download opened through a link made while unlocked (Android app)
    if getattr(request.state, "link_unlock", None) == row.pin_version:
        return utcnow()
    token = request.headers.get("x-unlock")
    if not token:
        return None
    try:
        p = jwt.decode(token, settings.secret_key, algorithms=["HS256"])
    except jwt.PyJWTError:
        return None
    if (
        p.get("typ") != "unlock"
        or p.get("sub") != str(user_id)
        or p.get("shop") != str(row.shop_id)
        or p.get("pv") != row.pin_version
    ):
        return None
    return dt.datetime.fromtimestamp(p["exp"], dt.UTC)


MANAGERS = "managers"  # kept beside the areas: the owner's choice to lock managers' logins too


def _governed(row: ShopPrivacy | None, role) -> bool:
    """is a login of this role under the PIN lock? The owner's always; a manager's when the owner
    switched that on (owner 2026-11-29); a salesman's or technician's never (ADR-146 is theirs)."""
    role = Role(role)
    if role == Role.OWNER:
        return True
    return role == Role.MANAGER and row is not None and (row.areas or {}).get(MANAGERS) is True


def locked_for(db: Session, user, shop_id: uuid.UUID, request: Request | None) -> frozenset[Cap]:
    """the capabilities this request must do without (see the module's text)"""
    if Role(user.role) not in (Role.OWNER, Role.MANAGER):
        return NONE
    reading = request is None or request.method == "GET"
    if request is not None and request.url.path.startswith(ALWAYS_OPEN):
        return NONE
    row = db.get(ShopPrivacy, shop_id)
    on = _on(row)
    if not on or not _governed(row, user.role) or _unlocked(row, user.id, request):
        return NONE
    out: set[Cap] = set()
    for k in on:
        if reading or k in WRITE_LOCKED:
            out |= AREAS[k]
    return frozenset(out)


# ADR-167: the areas a user may hide on his own screen with the eye (no PIN). Only what shows
# figures to someone looking on; never Settings, and never anything but reading.
SCREEN_AREAS = ("profit", "cost", "dealer_totals", "ledger")
HIDE_HEADER = "x-hide"


def hidden_for(request: Request | None) -> frozenset[Cap]:
    """the capabilities this one reading request does without because the user's eye is closed
    on them (`X-Hide: cost,ledger`). It only ever takes away, so any login may ask for it."""
    if request is None or request.method != "GET" or request.url.path.startswith(ALWAYS_OPEN):
        return NONE
    raw = request.headers.get(HIDE_HEADER) or ""
    out: set[Cap] = set()
    for k in raw.split(","):
        k = k.strip()
        if k in SCREEN_AREAS:
            out |= AREAS[k]
    return frozenset(out)


def unlock_version(db: Session, user, shop_id: uuid.UUID, request: Request) -> int | None:
    """the PIN version of this request's valid unlock, for a link made while unlocked"""
    row = db.get(ShopPrivacy, shop_id)
    if row is None or not _governed(row, user.role) or not _unlocked(row, user.id, request):
        return None
    return row.pin_version


def state(db: Session, ctx, request: Request) -> dict:
    """what the app needs to draw the lock; nothing about the PIN itself"""
    row = db.get(ShopPrivacy, ctx.shop_id)
    if ctx.role != Role.OWNER and not (_governed(row, ctx.role) and _on(row)):
        return {"applies": False}
    on = _on(row)
    until = _unlocked(row, ctx.id, request) if row is not None and on else None
    wait = _aware(row.locked_until) if row else None
    left = int((wait - utcnow()).total_seconds()) if wait else 0
    if ctx.role != Role.OWNER:
        # a manager under the lock: enough to draw it and type the PIN, nothing to manage
        return {
            "applies": True,
            "manage": False,
            "has_pin": True,
            "areas": {k: k in on for k in AREAS},
            "locked": until is None,
            "unlocked_until": until,
            "wait_seconds": max(0, left),
        }
    return {
        "applies": True,
        "manage": True,
        "managers": bool(row and row.pin_hash and (row.areas or {}).get(MANAGERS) is True),
        "has_pin": bool(row and row.pin_hash),
        "areas": {k: k in on for k in AREAS},
        "timeout_min": row.timeout_min if row else 5,
        "timeouts": list(TIMEOUTS),
        "locked": bool(on) and until is None,
        "unlocked_until": until if on else None,
        "wait_seconds": max(0, left),
        "reset": _reset_status(db, ctx.shop_id),
    }


def _owner(ctx) -> None:
    if ctx.role != Role.OWNER:
        raise Forbidden()


def _audit(db: Session, ctx, action: str, **after) -> None:
    record_audit(
        db,
        shop_id=ctx.shop_id,
        user_id=ctx.id,
        entity="privacy",
        entity_id=None,
        action=action,
        after=after or None,
    )


def _check(db: Session, ctx, row: ShopPrivacy, pin: str) -> None:
    """the PIN, with the wrong tries counted in the database: five wrong ones close it for a few
    minutes. Every wrong try is written to the audit log; the PIN itself never is."""
    now = utcnow()
    wait = _aware(row.locked_until)
    if wait and wait > now:
        raise TooManyAttempts()
    if verify_password(pin, row.pin_hash):
        if row.fails or row.locked_until:
            row.fails, row.locked_until = 0, None
        return
    row.fails = (row.fails or 0) + 1
    left = MAX_FAILS - row.fails
    if left <= 0:
        row.fails, row.locked_until = 0, now + dt.timedelta(minutes=WAIT_MINUTES)
    _audit(db, ctx, "pin_wrong", closed=left <= 0)
    db.commit()  # the count is kept even though the request fails
    if left <= 0:
        raise TooManyAttempts()
    raise Forbidden(
        code="pin_wrong",
        message_en=f"Wrong PIN. {left} more {'try' if left == 1 else 'tries'}.",
        message_ur=f"پن غلط ہے۔ {left} کوشش باقی ہے۔",
    )


def set_pin(db: Session, ctx, pin: str, current: str | None) -> None:
    _owner(ctx)
    row = db.get(ShopPrivacy, ctx.shop_id)
    if row is None:
        row = ShopPrivacy(shop_id=ctx.shop_id, areas={}, timeout_min=5, fails=0, pin_version=1)
        db.add(row)
    first = not row.pin_hash
    if not first:
        if not current:
            raise ValidationFailed(
                code="current_pin_needed",
                message_en="Enter the current PIN to change it.",
                message_ur="پن بدلنے کے لیے موجودہ پن لکھیں۔",
            )
        _check(db, ctx, row, current)
    row.pin_hash = hash_pin(pin)
    row.pin_version = (row.pin_version or 0) + 1  # unlocks made with the old PIN end
    _audit(db, ctx, "pin_set" if first else "pin_changed")
    db.commit()


def remove_pin(db: Session, ctx, current: str) -> None:
    """no PIN: nothing is locked any more (the choices are cleared with it)"""
    _owner(ctx)
    row = db.get(ShopPrivacy, ctx.shop_id)
    if row is None or not row.pin_hash:
        return
    _check(db, ctx, row, current)
    row.pin_hash, row.areas = None, {}
    row.pin_version = (row.pin_version or 0) + 1
    _audit(db, ctx, "pin_removed")
    db.commit()


def set_areas(
    db: Session,
    ctx,
    pin: str,
    areas: dict | None,
    timeout_min: int | None,
    managers: bool | None = None,
) -> None:
    _owner(ctx)
    row = db.get(ShopPrivacy, ctx.shop_id)
    if row is None or not row.pin_hash:
        raise ValidationFailed(
            code="pin_needed",
            message_en="Set a security PIN first.",
            message_ur="پہلے سیکیورٹی پن بنائیں۔",
        )
    _check(db, ctx, row, pin)
    was = (row.areas or {}).get(MANAGERS) is True
    before = {"areas": _on(row), "timeout_min": row.timeout_min, "managers": was}
    if areas is not None:
        row.areas = {k: True for k in AREAS if areas.get(k) is True}
    if managers if managers is not None else was:
        row.areas = {**(row.areas or {}), MANAGERS: True}
    else:
        row.areas = {k: v for k, v in (row.areas or {}).items() if k != MANAGERS}
    if timeout_min is not None:
        if timeout_min not in TIMEOUTS:
            raise ValidationFailed(code="bad_timeout")
        row.timeout_min = timeout_min
    record_audit(
        db,
        shop_id=ctx.shop_id,
        user_id=ctx.id,
        entity="privacy",
        entity_id=None,
        action="areas",
        before=before,
        after={
            "areas": _on(row),
            "timeout_min": row.timeout_min,
            "managers": (row.areas or {}).get(MANAGERS) is True,
        },
    )
    db.commit()


def unlock(db: Session, ctx, pin: str) -> dict:
    """the right PIN gives a short unlock for this user in this shop; one unlock opens every
    locked area. It is typed on a login the lock applies to: the owner's, or a manager's when the
    owner locked managers too — never a salesman's (his own switches are not the PIN's)."""
    row = db.get(ShopPrivacy, ctx.shop_id)
    if not _governed(row, ctx.role):
        raise Forbidden()
    if row is None or not row.pin_hash:
        raise ValidationFailed(code="pin_needed", message_en="No security PIN is set.")
    _check(db, ctx, row, pin)
    _audit(db, ctx, "unlock")
    db.commit()
    token, until = create_unlock_token(ctx.id, ctx.shop_id, row.pin_version, row.timeout_min)
    return {"token": token, "unlocked_until": until, "timeout_min": row.timeout_min}


# ---- a forgotten PIN (ADR-148): the owner asks, the provider answers, a one-time code -----------


def _latest_reset(db: Session, shop_id: uuid.UUID) -> PinReset | None:
    return db.scalars(
        select(PinReset)
        .where(PinReset.shop_id == shop_id)
        .order_by(PinReset.requested_at.desc())
        .limit(1)
    ).first()


def _reset_status(db: Session, shop_id: uuid.UUID) -> str | None:
    """pending | approved (a code is waiting to be typed) | rejected | None"""
    r = _latest_reset(db, shop_id)
    if r is None or r.status == "used":
        return None
    if r.status == "approved" and (_aware(r.code_expires_at) or utcnow()) <= utcnow():
        return None  # the code's time is over: ask again
    return r.status


def forgot(db: Session, ctx) -> dict:
    """the owner cannot remember the PIN: a request for the provider. One open request per shop."""
    _owner(ctx)
    row = db.get(ShopPrivacy, ctx.shop_id)
    if row is None or not row.pin_hash:
        raise ValidationFailed(code="pin_needed", message_en="No security PIN is set.")
    if _reset_status(db, ctx.shop_id) not in ("pending", "approved"):
        db.add(PinReset(shop_id=ctx.shop_id, user_id=ctx.id, status="pending"))
        _audit(db, ctx, "reset_requested")
        db.commit()
    return {"reset": _reset_status(db, ctx.shop_id)}


def reset_requests(db: Session, open_only: bool = True) -> list[dict]:
    """for the provider: who is asking — never anything about the PIN itself"""
    from app.modules.auth.models import Shop, User

    stmt = select(PinReset).order_by(PinReset.requested_at.desc()).limit(200)
    if open_only:
        stmt = stmt.where(PinReset.status == "pending")
    out = []
    for r in db.scalars(stmt).all():
        shop, user = db.get(Shop, r.shop_id), db.get(User, r.user_id)
        out.append(
            {
                "id": r.id,
                "shop_id": r.shop_id,
                "shop_name": shop.name if shop else "",
                "name": user.name if user else "",
                "phone": user.phone if user else "",
                "status": r.status,
                "requested_at": _aware(r.requested_at),
                "decided_at": _aware(r.decided_at),
            }
        )
    return out


def decide_reset(db: Session, admin, reset_id: uuid.UUID, approve: bool) -> dict:
    """the provider's answer, after checking outside the app who is asking. Approving makes the
    one-time code: shown to the provider once, kept only as a hash, good for RESET_MINUTES."""
    from app.core.errors import Conflict, NotFound

    r = db.get(PinReset, reset_id)
    if r is None:
        raise NotFound()
    if r.status != "pending":
        raise Conflict(
            code="reset_answered",
            message_en="This request has already been answered.",
            message_ur="اس درخواست کا جواب پہلے ہی دیا جا چکا ہے۔",
        )
    code = None
    r.decided_at, r.decided_by = utcnow(), admin.id
    if approve:
        code = f"{secrets.randbelow(10**8):08d}"
        r.status, r.code_hash = "approved", hash_pin(code)
        r.code_expires_at = utcnow() + dt.timedelta(minutes=RESET_MINUTES)
    else:
        r.status = "rejected"
    record_audit(
        db,
        shop_id=r.shop_id,
        user_id=admin.id,
        entity="privacy",
        entity_id=r.id,
        action="reset_approved" if approve else "reset_rejected",
    )
    db.commit()
    return {
        "id": r.id,
        "status": r.status,
        "code": code,
        "minutes": RESET_MINUTES if code else None,
    }


def reset_pin(db: Session, ctx, code: str, pin: str) -> None:
    """the owner types the provider's code and a new PIN at once. The code works one time; wrong
    codes are counted like wrong PINs. What the PIN locks stays as it was."""
    _owner(ctx)
    row = db.get(ShopPrivacy, ctx.shop_id)
    r = _latest_reset(db, ctx.shop_id)
    now = utcnow()
    if (
        row is None
        or r is None
        or r.status != "approved"
        or (_aware(r.code_expires_at) or now) <= now
    ):
        raise ValidationFailed(
            code="reset_not_ready",
            message_en="There is no reset code to use. Ask for a reset again.",
            message_ur="استعمال کے لیے کوئی ری سیٹ کوڈ نہیں۔ دوبارہ درخواست کریں۔",
        )
    wait = _aware(row.locked_until)
    if wait and wait > now:
        raise TooManyAttempts()
    if not verify_password(code, r.code_hash):
        row.fails = (row.fails or 0) + 1
        closed = row.fails >= MAX_FAILS
        if closed:
            row.fails, row.locked_until = 0, now + dt.timedelta(minutes=WAIT_MINUTES)
        _audit(db, ctx, "reset_code_wrong", closed=closed)
        db.commit()
        if closed:
            raise TooManyAttempts()
        raise Forbidden(
            code="reset_code_wrong",
            message_en="Wrong reset code.",
            message_ur="ری سیٹ کوڈ غلط ہے۔",
        )
    row.pin_hash = hash_pin(pin)
    row.pin_version = (row.pin_version or 0) + 1
    row.fails, row.locked_until = 0, None
    r.status, r.used_at, r.code_hash = "used", now, None
    _audit(db, ctx, "reset_done")
    db.commit()
