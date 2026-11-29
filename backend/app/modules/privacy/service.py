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
import uuid

import jwt
from fastapi import Request
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.errors import Forbidden, ValidationFailed
from app.core.permissions import Cap, Role
from app.core.ratelimit import TooManyAttempts
from app.core.security import create_unlock_token, hash_pin, verify_password
from app.db.base import utcnow
from app.modules.audit.service import record_audit
from app.modules.privacy.models import ShopPrivacy

# an area the owner can lock → the capabilities it takes away while locked
AREAS: dict[str, frozenset[Cap]] = {
    "profit": frozenset({Cap.VIEW_PROFIT}),
    "cost": frozenset({Cap.VIEW_COST, Cap.VIEW_PROFIT}),
    "sale_history": frozenset({Cap.VIEW_SALE_HISTORY}),
    "dealer_totals": frozenset({Cap.VIEW_DEALER_TOTALS}),
    "ledger": frozenset({Cap.VIEW_LEDGER}),
    "reports": frozenset({Cap.REPORTS_ALL, Cap.REPORTS_OWN}),
    "export": frozenset({Cap.EXPORT}),
}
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


def locked_for(db: Session, user, shop_id: uuid.UUID, request: Request | None) -> frozenset[Cap]:
    """the capabilities this request must do without (see the module's text)"""
    if Role(user.role) != Role.OWNER or (request is not None and request.method != "GET"):
        return NONE
    row = db.get(ShopPrivacy, shop_id)
    on = _on(row)
    if not on or _unlocked(row, user.id, request):
        return NONE
    out: set[Cap] = set()
    for k in on:
        out |= AREAS[k]
    return frozenset(out)


def unlock_version(db: Session, user, shop_id: uuid.UUID, request: Request) -> int | None:
    """the PIN version of this request's valid unlock, for a link made while unlocked"""
    row = db.get(ShopPrivacy, shop_id)
    if row is None or Role(user.role) != Role.OWNER or not _unlocked(row, user.id, request):
        return None
    return row.pin_version


def state(db: Session, ctx, request: Request) -> dict:
    """what the app needs to draw the lock; nothing about the PIN itself"""
    if ctx.role != Role.OWNER:
        return {"applies": False}
    row = db.get(ShopPrivacy, ctx.shop_id)
    on = _on(row)
    until = _unlocked(row, ctx.id, request) if row is not None and on else None
    wait = _aware(row.locked_until) if row else None
    left = int((wait - utcnow()).total_seconds()) if wait else 0
    return {
        "applies": True,
        "has_pin": bool(row and row.pin_hash),
        "areas": {k: k in on for k in AREAS},
        "timeout_min": row.timeout_min if row else 5,
        "timeouts": list(TIMEOUTS),
        "locked": bool(on) and until is None,
        "unlocked_until": until if on else None,
        "wait_seconds": max(0, left),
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


def set_areas(db: Session, ctx, pin: str, areas: dict | None, timeout_min: int | None) -> None:
    _owner(ctx)
    row = db.get(ShopPrivacy, ctx.shop_id)
    if row is None or not row.pin_hash:
        raise ValidationFailed(
            code="pin_needed",
            message_en="Set a security PIN first.",
            message_ur="پہلے سیکیورٹی پن بنائیں۔",
        )
    _check(db, ctx, row, pin)
    before = {"areas": _on(row), "timeout_min": row.timeout_min}
    if areas is not None:
        row.areas = {k: True for k in AREAS if areas.get(k) is True}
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
        after={"areas": _on(row), "timeout_min": row.timeout_min},
    )
    db.commit()


def unlock(db: Session, ctx, pin: str) -> dict:
    """the right PIN gives a short unlock for this user in this shop; one unlock opens every
    locked area. Only an owner can unlock — a staff member's own switches are not the PIN's."""
    _owner(ctx)
    row = db.get(ShopPrivacy, ctx.shop_id)
    if row is None or not row.pin_hash:
        raise ValidationFailed(code="pin_needed", message_en="No security PIN is set.")
    _check(db, ctx, row, pin)
    _audit(db, ctx, "unlock")
    db.commit()
    token, until = create_unlock_token(ctx.id, ctx.shop_id, row.pin_version, row.timeout_min)
    return {"token": token, "unlocked_until": until, "timeout_min": row.timeout_min}
