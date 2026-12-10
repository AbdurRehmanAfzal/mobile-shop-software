"""Old stock (opening stock) as its own list, and the correction of its cost (ADR-168).

A unit entered as old stock has no purchase bill: its cost went Dr stock / Cr owner's capital.
Until now it could only be removed and typed again. Here:

* ``entries`` — every unit ever entered as old stock, what it was entered at, what it stands at
  now, where it is now, and whether its cost can still be corrected or the entry removed;
* ``change_cost`` — the wrong cost was typed: one correction group, dated like the entry, moves the
  difference between stock and capital; nothing is erased and the unit's history says from what to
  what. Only while the shop still holds the unit (a sale has already taken the old cost to profit).

Read-only apart from ``change_cost``; every figure is derived from the events and the unit.
"""

import datetime as dt
import uuid
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.clock import local_date
from app.core.errors import Conflict, Forbidden, NotFound, ValidationFailed
from app.core.permissions import Cap
from app.db.base import ZERO
from app.modules.audit.service import record_audit
from app.modules.auth.models import User
from app.modules.catalogue.models import Brand, Model
from app.modules.devices.models import Device, DeviceEvent
from app.modules.devices.state import DeviceStatus, EventType, moved_since
from app.modules.ledger import accounts as acc
from app.modules.ledger.service import Posting, money, post

DOC = "opening_stock"
VOID = "opening_stock_void"
FIX = "opening_stock_cost_change"

# the shop still holds the unit (nothing was sold at the old cost) — the purchase's rule (ADR-063)
HELD = (
    DeviceStatus.IN_STOCK,
    DeviceStatus.FAULTY,
    DeviceStatus.IN_REPAIR,
    DeviceStatus.WITH_CUSTOMER_FOR_APPROVAL,
    DeviceStatus.ON_LOAN,
)


def entry_of(device: Device) -> DeviceEvent | None:
    """the event that brought the unit in as old stock, when that is how it last came in"""
    came = [e for e in device.events if e.type in (EventType.PURCHASED, EventType.TRANSFERRED_IN)]
    last = max(came, key=lambda e: e.seq) if came else None
    return last if last is not None and last.document_type == DOC else None


def is_cost_fix(e: DeviceEvent) -> bool:
    return (
        e.type == EventType.CORRECTED
        and e.document_type == DOC
        and (e.data or {}).get("field") == "cost"
    )


def removed(device: Device, entry: DeviceEvent) -> bool:
    return any(e.seq > entry.seq and e.document_type == VOID for e in device.events)


def entered_cost(device: Device, entry: DeviceEvent) -> Decimal:
    """what the unit stands at as old stock: the cost typed, or its last correction"""
    fixes = [
        e
        for e in device.events
        if e.seq > entry.seq
        and e.type == EventType.CORRECTED
        and e.document_type == DOC
        and (e.data or {}).get("field") == "cost"
    ]
    if fixes:
        return money(Decimal(str(max(fixes, key=lambda e: e.seq).data["to"])))
    return money(entry.amount or ZERO)


def can_fix_cost(device: Device, entry: DeviceEvent | None) -> bool:
    """while the shop holds the unit — or, ADR-175, while it is out on a sale (that sale's
    profit is corrected with it)"""
    return (
        entry is not None
        and not removed(device, entry)
        and (device.status in HELD or device.status == DeviceStatus.SOLD)
    )


def can_remove(device: Device, entry: DeviceEvent | None) -> bool:
    """the rule of ``service.cancel_opening_stock`` (ADR-099) — that function asks here"""
    return (
        entry is not None
        and not moved_since(
            sorted((e for e in device.events if not is_cost_fix(e)), key=lambda e: e.seq),
            entry.seq,
        )
        and device.status in (DeviceStatus.IN_STOCK, DeviceStatus.FAULTY)
        and device.reserved_party_id is None
    )


def change_cost(
    db: Session, shop_id: uuid.UUID, ctx, device_id: uuid.UUID, cost: Decimal, reason: str
) -> Device:
    if not ctx.can(Cap.VOID) or not ctx.can(Cap.VIEW_COST):
        raise Forbidden()
    d = db.get(Device, device_id)
    if d is None or d.shop_id != shop_id:
        raise NotFound(code="device_not_found")
    entry = entry_of(d)
    if entry is None:
        raise Conflict(
            code="not_old_stock",
            message_en="This unit was not entered as old stock; correct its price on its purchase bill",
            message_ur="یہ پرانے اسٹاک کے طور پر درج نہیں ہوا؛ اس کی قیمت خریداری کے بل پر درست کریں",
        )
    if not can_fix_cost(d, entry):
        raise Conflict(
            code="cost_after_sale",
            message_en="This unit has left the shop another way (sent to a branch, or its entry removed); its cost can no longer be changed here",
            message_ur="یہ کسی اور طرح دکان سے جا چکا ہے (برانچ کو بھیجا گیا، یا اندراج ہٹا دیا گیا)؛ یہاں اس کی قیمتِ خرید نہیں بدل سکتی",
        )
    # ADR-175: out on a sale — that sale must still stand, and its profit follows
    from app.modules.sales import costfix

    if d.status == DeviceStatus.SOLD and costfix.sale_of(db, shop_id, d) is None:
        raise Conflict(
            code="cost_sale_gone",
            message_en="The sale of this unit could not be found, so its cost cannot be changed",
            message_ur="اس کی فروخت نہیں ملی، اس لیے اس کی قیمتِ خرید نہیں بدل سکتی",
        )
    old, new = entered_cost(d, entry), money(cost)
    diff = new - old
    if diff == ZERO:
        raise ValidationFailed(
            code="same_cost",
            message_en="This is already the cost",
            message_ur="یہی پہلے سے قیمتِ خرید ہے",
        )
    posting = Posting(
        document_type=FIX,
        document_id=d.id,
        memo=f"Old stock {d.imei1 or d.serial or d.barcode}: {old} -> {new} ({reason})",
        at=entry.at,
    )
    if diff > ZERO:
        posting.debit(acc.SysAccount.INVENTORY, diff, device_id=d.id).credit(
            acc.SysAccount.EQUITY, diff
        )
    else:
        posting.debit(acc.SysAccount.EQUITY, -diff).credit(
            acc.SysAccount.INVENTORY, -diff, device_id=d.id
        )
    group = post(db, shop_id, ctx.id, posting)
    sale = costfix.apply(db, shop_id, ctx.id, d, diff, reason)
    from app.modules.devices.service import apply_event

    apply_event(
        db,
        shop_id,
        ctx.id,
        d,
        EventType.CORRECTED,
        amount=new,
        ledger_group_id=group.id,
        document_type=DOC,
        document_id=d.id,
        data={
            "field": "cost",
            "from": str(old),
            "to": str(new),
            "reason": reason,
            **({"sale_no": sale.no} if sale is not None else {}),
        },
    )
    # money spent on the unit after it came in (ADR-140) stays on top of the corrected cost
    d.cost_price = money((d.cost_price or ZERO) + diff)
    record_audit(
        db,
        shop_id=shop_id,
        user_id=ctx.id,
        entity="device",
        entity_id=d.id,
        action="cost_changed",
        before={"cost": str(old), "via": DOC},
        after={"cost": str(new), "reason": reason},
    )
    db.commit()
    return d


def _state(device: Device, entry: DeviceEvent) -> str:
    if removed(device, entry):
        return "removed"
    if entry_of(device) is not entry:
        return "left"  # it went out and came back another way (a purchase, a transfer)
    if device.status in HELD:
        return "held"
    if device.status == DeviceStatus.SOLD:
        return "sold"
    return "left"


def entries(
    db: Session,
    shop_id: uuid.UUID,
    *,
    can_cost: bool,
    q: str | None = None,
    category: str | None = None,
    state: str | None = None,
    date_from: dt.date | None = None,
    date_to: dt.date | None = None,
    limit: int = 500,
) -> dict:
    """every old-stock entry of the shop, newest first, with the totals of what the filters hold"""
    found = db.execute(
        select(DeviceEvent, Device, Brand.name, Model.name, User.name)
        .join(Device, Device.id == DeviceEvent.device_id)
        .outerjoin(Brand, Brand.id == Device.brand_id)
        .outerjoin(Model, Model.id == Device.model_id)
        .outerjoin(User, User.id == DeviceEvent.user_id)
        .options(selectinload(Device.events))
        .where(
            DeviceEvent.shop_id == shop_id,
            Device.shop_id == shop_id,
            DeviceEvent.document_type == DOC,
            DeviceEvent.type == EventType.PURCHASED,
        )
        .order_by(DeviceEvent.at.desc(), DeviceEvent.seq.desc())
    ).all()
    needle = (q or "").strip().lower()
    rows: list[dict] = []
    for ev, d, brand, model, user in found:
        cat = d.category or "phone"
        day = local_date(ev.at)
        st = _state(d, ev)
        name = " ".join(x for x in (brand, model) if x)
        if category and cat != category:
            continue
        if state and st != state:
            continue
        if date_from and day < date_from:
            continue
        if date_to and day > date_to:
            continue
        if (
            needle
            and needle
            not in " ".join(
                str(x or "") for x in (name, d.imei1, d.imei2, d.serial, d.barcode)
            ).lower()
        ):
            continue
        live = entry_of(d) is ev
        now = entered_cost(d, ev)
        rows.append(
            {
                "device_id": d.id,
                "name": name,
                "category": cat,
                "imei1": d.imei1,
                "serial": d.serial,
                "barcode": d.barcode,
                "condition": d.condition,
                "status": d.status,
                "state": st,
                "entered_at": ev.at,
                "date": day,
                "entered_by": user,
                "cost_entered": money(ev.amount or ZERO) if can_cost else None,
                "cost_now": now if can_cost else None,
                "corrected": now != money(ev.amount or ZERO),
                "added_cost": (
                    money((d.cost_price or ZERO) - now)
                    if can_cost and live and st == "held"
                    else None
                ),
                "asking_price": d.asking_price,
                "can_fix_cost": can_cost and live and can_fix_cost(d, ev),
                "can_remove": can_cost and live and can_remove(d, ev),
            }
        )
    alive = [r for r in rows if r["state"] != "removed"]
    held = [r for r in rows if r["state"] == "held"]

    def total(rs: list[dict]) -> Decimal | None:
        return money(sum((r["cost_now"] for r in rs), ZERO)) if can_cost else None

    cats: dict[str, list[dict]] = {}
    for r in alive:
        cats.setdefault(r["category"], []).append(r)
    return {
        "rows": rows[:limit],
        "more": max(0, len(rows) - limit),
        "totals": {
            "entries": len(alive),
            "held": len(held),
            "sold": sum(1 for r in rows if r["state"] == "sold"),
            "left": sum(1 for r in rows if r["state"] == "left"),
            "removed": len(rows) - len(alive),
            "corrected": sum(1 for r in alive if r["corrected"]),
            "cost": total(alive),
            "cost_held": total(held),
            "by_category": [
                {
                    "category": c,
                    "entries": len(rs),
                    "held": sum(1 for r in rs if r["state"] == "held"),
                    "cost": total(rs),
                }
                for c, rs in sorted(cats.items())
            ],
        },
    }


STATE_WORDS = {"held": "In the shop", "sold": "Sold", "left": "Left the shop", "removed": "Removed"}


def sheet(data: dict, can_cost: bool) -> tuple[list[str], list[list]]:
    """the list as a flat table, for the download (ADR-144: plain data, the page adds the totals)"""
    head = ["Date", "Item", "IMEI / Serial", "Kind", "Now"]
    if can_cost:
        head += ["Cost entered", "Cost now"]
    head += ["Entered by"]
    rows = []
    for r in data["rows"]:
        row = [
            r["date"].isoformat(),
            r["name"],
            r["imei1"] or r["serial"] or r["barcode"] or "",
            r["category"],
            STATE_WORDS[r["state"]],
        ]
        if can_cost:
            row += [r["cost_entered"], r["cost_now"]]
        rows.append(row + [r["entered_by"] or ""])
    return head, rows
