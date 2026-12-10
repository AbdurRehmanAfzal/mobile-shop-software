"""A unit's cost corrected after it was sold (owner 2026-12-10, ADR-175).

A mistake in a cost can be noticed at any time, also after the phone is gone. The sale already took
the old cost into profit, so the correction has two halves:

* where the unit came in (its purchase bill or its old-stock entry) — posted by that module's own
  `change_cost`, dated like the entry: stock against the seller's khata / the owner's capital;
* here — the sale: the same difference moves from stock to the cost of goods sold, dated like the
  sale, and the bill's line and the bill's cost total follow, so the profit of that sale is right
  in the ledger and on the bill alike.

Nothing the customer was charged changes. A deleted sale takes its cost corrections back with it
(`undo`); a later return puts the phone back at the corrected cost, because a return reads the cost
on the bill line (ADR-101).
"""

import uuid
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.base import ZERO, utcnow
from app.modules.devices.models import Device, DeviceEvent
from app.modules.devices.state import DeviceStatus, EventType
from app.modules.ledger import accounts as acc
from app.modules.ledger.models import LedgerGroup
from app.modules.ledger.service import Posting, money, post, reverse
from app.modules.sales.models import Invoice, InvoiceLine, InvoiceStatus

SALE_FIX = "sale_cost_change"


def sold_event(d: Device) -> DeviceEvent | None:
    """the sale the unit is out on now"""
    if d.status != DeviceStatus.SOLD:
        return None
    sold = [e for e in d.events if e.type == EventType.SOLD and e.document_type == "invoice"]
    return max(sold, key=lambda e: e.seq) if sold else None


def sale_of(
    db: Session, shop_id: uuid.UUID, d: Device
) -> tuple[Invoice, InvoiceLine, DeviceEvent] | None:
    """the bill and the line the unit is sold on, when that sale still stands"""
    ev = sold_event(d)
    if ev is None or ev.document_id is None:
        return None
    inv = db.get(Invoice, ev.document_id)
    if inv is None or inv.shop_id != shop_id or inv.status == InvoiceStatus.VOID:
        return None
    ln = next((x for x in inv.lines if x.device_id == d.id and x.returned_at is None), None)
    return (inv, ln, ev) if ln is not None else None


def apply(
    db: Session, shop_id: uuid.UUID, user_id: uuid.UUID, d: Device, diff: Decimal, reason: str
) -> Invoice | None:
    """The sale's half of a cost correction of `diff` (new − old). Caller commits."""
    found = sale_of(db, shop_id, d)
    if found is None or diff == ZERO:
        return None
    inv, ln, ev = found
    posting = Posting(
        document_type=SALE_FIX,
        document_id=inv.id,
        memo=f"{inv.no} {d.imei1 or d.serial or d.barcode}: cost {'+' if diff > 0 else ''}{diff} ({reason})",
        at=ev.at,
    )
    if diff > ZERO:
        posting.debit(acc.SysAccount.COGS, diff, device_id=d.id, memo=d.imei1).credit(
            acc.SysAccount.INVENTORY, diff, device_id=d.id
        )
    else:
        posting.debit(acc.SysAccount.INVENTORY, -diff, device_id=d.id).credit(
            acc.SysAccount.COGS, -diff, device_id=d.id, memo=d.imei1
        )
    post(db, shop_id, user_id, posting)
    ln.cost = money(ln.cost + diff)
    inv.cost_total = money(inv.cost_total + diff)
    inv.updated_at = utcnow()
    return inv


def undo(db: Session, shop_id: uuid.UUID, user_id: uuid.UUID, inv: Invoice, reason: str) -> int:
    """A deleted sale: its cost corrections go back with it (the phone returns at its cost)."""
    groups = db.scalars(
        select(LedgerGroup).where(
            LedgerGroup.shop_id == shop_id,
            LedgerGroup.document_type == SALE_FIX,
            LedgerGroup.document_id == inv.id,
            LedgerGroup.reversed_by_group_id.is_(None),
            LedgerGroup.reverses_group_id.is_(None),
        )
    ).all()
    for g in groups:
        reverse(db, shop_id, user_id, g.id, reason)
    return len(groups)
