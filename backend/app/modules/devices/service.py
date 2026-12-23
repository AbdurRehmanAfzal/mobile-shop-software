import uuid
from datetime import datetime
from decimal import Decimal

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, aliased

from app.core.errors import Conflict, NotFound, ValidationFailed
from app.core.pk import is_valid_imei
from app.db.base import utcnow
from app.modules.audit.service import record_audit
from app.modules.auth.models import User
from app.modules.catalogue.models import Brand, Colour, Model, Storage
from app.modules.devices.models import Device, DeviceAccessoryItem, DeviceEvent
from app.modules.devices.schemas import (
    AccessoryItemIn,
    DeviceUpdate,
    EventIn,
    OpeningStockIn,
    clean_imei,
    clean_serial,
)
from app.modules.devices.state import (
    BACK_EVENTS,
    MONEY_EVENTS,
    ON_SHELF,
    DeviceCondition,
    DeviceStatus,
    EventType,
    PtaStatus,
    VerificationStatus,
    back_as,
    next_status,
)
from app.modules.ledger import accounts as acc
from app.modules.ledger.service import Posting, money, post
from app.modules.parties.models import Party


class InvalidTransition(Conflict):
    code = "invalid_transition"
    message_en = "This action is not allowed for the device's current status"
    message_ur = "موبائل کی موجودہ حالت میں یہ کام ممکن نہیں"


# ---- event log (the only writer of status) -----------------------------------------------


def apply_event(
    db: Session,
    shop_id: uuid.UUID,
    user_id: uuid.UUID | None,
    device: Device,
    event_type: EventType,
    *,
    party_id: uuid.UUID | None = None,
    amount: Decimal | None = None,
    ledger_group_id: uuid.UUID | None = None,
    document_type: str | None = None,
    document_id: uuid.UUID | None = None,
    data: dict | None = None,
    at: datetime | None = None,
) -> DeviceEvent:
    current = DeviceStatus(device.status) if device.event_count else None
    new_status = next_status(current, event_type)
    if new_status is None:
        raise InvalidTransition(details={"status": device.status, "event": event_type})
    if event_type in BACK_EVENTS and device.faults and device.event_count:
        # ADR-189: it went out faulty, it comes back faulty
        shelf = db.scalar(
            select(DeviceEvent.status_after)
            .where(DeviceEvent.device_id == device.id, DeviceEvent.status_after.in_(ON_SHELF))
            .order_by(DeviceEvent.seq.desc())
            .limit(1)
        )
        new_status = back_as(new_status, event_type, device.faults, shelf)
    at = at or utcnow()
    if party_id is not None:
        party = db.get(Party, party_id)
        if party is None or party.shop_id != shop_id:
            raise NotFound(code="party_not_found")

    event = DeviceEvent(
        shop_id=shop_id,
        device_id=device.id,
        seq=device.event_count,
        type=event_type,
        status_after=new_status,
        party_id=party_id,
        amount=money(amount) if amount is not None else None,
        ledger_group_id=ledger_group_id,
        document_type=document_type,
        document_id=document_id,
        data=data,
        user_id=user_id,
        at=at,
    )
    db.add(event)

    # projection
    device.status = new_status
    device.event_count += 1
    device.last_event_at = at
    if event_type in (EventType.PURCHASED, EventType.TRANSFERRED_IN):
        if current is not None:
            device.cycle_no += 1
        if amount is not None:
            device.cost_price = money(amount)
        device.current_party_id = None
        device.verification_status = (
            VerificationStatus.NOT_REQUIRED
            if (data or {}).get("source") == "supplier"
            and device.condition == DeviceCondition.BOX_PACK
            else (data or {}).get("verification_status", VerificationStatus.PENDING)
        )
        if device.category == "laptop":
            # ADR-108: the ID check is built on the IMEI (e-Gadget, PTA); a laptop has none, and
            # used laptops come in lots from dealers — so it is never held back from sale. The
            # seller is still on the purchase bill.
            device.verification_status = VerificationStatus.NOT_REQUIRED
    elif event_type in (
        EventType.LOANED_OUT,
        EventType.APPROVAL_OUT,
        EventType.SENT_TO_REPAIR,
        EventType.SOLD,
        EventType.RETURNED_TO_SUPPLIER,
    ):
        device.current_party_id = party_id
    elif event_type in (
        EventType.TRANSFERRED_OUT,
        EventType.LOAN_RETURNED,
        EventType.APPROVAL_RETURNED,
        EventType.REPAIR_RETURNED,
        EventType.SALE_RETURNED,
        EventType.FAULTY_CLEARED,
    ):
        device.current_party_id = None
    elif event_type == EventType.VERIFIED:
        device.verification_status = (data or {}).get("result", VerificationStatus.CLEAR)
    elif event_type == EventType.PRICE_CHANGED and amount is not None:
        device.asking_price = money(amount)
    # owner 2026-11-12 (ADR-066): what is wrong with it
    if event_type == EventType.MARKED_FAULTY:
        found = [str(x).strip()[:40] for x in (data or {}).get("faults") or [] if str(x).strip()]
        device.faults = list(dict.fromkeys(found))[:12] or None
    elif event_type == EventType.FAULTY_CLEARED:
        device.faults = None
    db.flush()
    return event


# ---- lookups ------------------------------------------------------------------------------


def get_device(db: Session, shop_id: uuid.UUID, device_id: uuid.UUID) -> Device:
    d = db.get(Device, device_id)
    if d is None or d.shop_id != shop_id:
        raise NotFound(
            code="device_not_found", message_en="Device not found", message_ur="موبائل نہیں ملا"
        )
    return d


def by_imei(db: Session, shop_id: uuid.UUID, imei: str) -> Device | None:
    return db.scalar(
        select(Device).where(
            Device.shop_id == shop_id, or_(Device.imei1 == imei, Device.imei2 == imei)
        )
    )


def _base_query(shop_id: uuid.UUID):
    cur = aliased(Party)
    return (
        select(Device, Brand.name, Model.name, Storage.name, Colour.name, cur.name)
        .join(Brand, Brand.id == Device.brand_id)
        .join(Model, Model.id == Device.model_id)
        .outerjoin(Storage, Storage.id == Device.storage_id)
        .outerjoin(Colour, Colour.id == Device.colour_id)
        .outerjoin(cur, cur.id == Device.current_party_id)
        .where(Device.shop_id == shop_id)
    )


def to_out(row) -> dict:
    d, brand, model, storage, colour, party = row
    return {
        **{c.name: getattr(d, c.name) for c in Device.__table__.columns},
        "brand_name": brand,
        "model_name": model,
        "storage_name": storage,
        "colour_name": colour,
        "current_party_name": party,
        "imei_luhn_ok": is_valid_imei(d.imei1),
        "lock_ok": not any(v == "not_cleared" for v in (d.lock_checks or {}).values()),
    }


def list_devices(
    db: Session,
    shop_id: uuid.UUID,
    *,
    status: DeviceStatus | None,
    condition: DeviceCondition | None,
    pta_status: PtaStatus | None,
    brand_id: uuid.UUID | None,
    q: str | None,
    limit: int,
    category: str | None = None,
    model_id: uuid.UUID | None = None,
    storage_id: uuid.UUID | None = None,
    colour_id: uuid.UUID | None = None,
    ram_gb: int | None = None,
    grade: str | None = None,
    price_min: Decimal | None = None,
    price_max: Decimal | None = None,
    age_min: int | None = None,
    lock_unchecked: bool = False,
    sellable: bool = False,
    with_faulty: bool = False,
    inspection: bool = False,
    id_pending: bool = False,
    cost_min: Decimal | None = None,
    cost_max: Decimal | None = None,
    supplier_id: uuid.UUID | None = None,
    reserved: bool = False,
    location: str | None = None,
    locked: bool | None = None,
    multi: dict[str, list[str]] | None = None,
) -> list[dict]:
    stmt = _base_query(shop_id)
    # owner 2026-11-16 (ADR-091): the stock screen's tick-box filters — several statuses / brands /
    # conditions / PTA / types at once (each group is OR, groups together are AND)
    for key, col in (
        ("statuses", Device.status),
        ("brand_ids", Device.brand_id),
        ("conditions", Device.condition),
        ("pta_statuses", Device.pta_status),
        ("categories", Device.category),
    ):
        vals = [v for v in (multi or {}).get(key, []) if v]
        if not vals:
            continue
        if key == "brand_ids":
            vals = [uuid.UUID(v) for v in vals]
        if key == "statuses" and DeviceStatus.IN_STOCK in vals:
            vals = [*vals, DeviceStatus.FAULTY]  # ADR-066: a faulty unit is still stock
        stmt = stmt.where(col.in_(vals))
    # owner brief 2026-11-10 (ADR-059): the stock screen's status cards and filters. "Sellable" is
    # the sale's own rule (in stock, ID check not pending / flagged, no lock left on); "inspection"
    # is an in-stock unit that the sale would refuse for one of those reasons.
    if sellable or inspection:
        stmt = stmt.where(Device.status == DeviceStatus.IN_STOCK)
    if sellable:
        stmt = stmt.where(
            Device.verification_status.not_in(
                (VerificationStatus.PENDING, VerificationStatus.FLAGGED)
            ),
            Device.reserved_party_id.is_(None),
        )
    if inspection:
        stmt = stmt.where(Device.reserved_party_id.is_(None))
    if id_pending:  # ADR-128: the dashboard's own count — in stock, ID check pending or flagged
        stmt = stmt.where(
            Device.status == DeviceStatus.IN_STOCK,
            Device.verification_status.in_(
                (VerificationStatus.PENDING, VerificationStatus.FLAGGED)
            ),
        )
    if reserved:
        stmt = stmt.where(
            Device.status.in_((DeviceStatus.IN_STOCK, DeviceStatus.FAULTY)),  # ADR-189
            Device.reserved_party_id.is_not(None),
        )
    if location:
        stmt = stmt.where(Device.location.ilike(f"%{location.strip()}%"))
    if locked is not None:  # ADR-085: the locked (iCloud / FRP) units, or every other one
        stmt = stmt.where(Device.lock_type.is_not(None) if locked else Device.lock_type.is_(None))
    if cost_min is not None:
        stmt = stmt.where(Device.cost_price >= cost_min)
    if cost_max is not None:
        stmt = stmt.where(Device.cost_price <= cost_max)
    if supplier_id:
        from app.modules.purchases.models import Purchase, PurchaseLine

        # a purchase bill's person is read from the bill (it may have been changed, ADR-056)
        bought = (
            select(DeviceEvent.device_id)
            .where(
                DeviceEvent.shop_id == shop_id,
                DeviceEvent.party_id == supplier_id,
                DeviceEvent.type.in_((EventType.PURCHASED, EventType.TRANSFERRED_IN)),
                or_(DeviceEvent.document_type.is_(None), DeviceEvent.document_type != "purchase"),
            )
            .union(
                select(PurchaseLine.device_id)
                .join(Purchase, Purchase.id == PurchaseLine.purchase_id)
                .where(
                    Purchase.shop_id == shop_id,
                    Purchase.party_id == supplier_id,
                    PurchaseLine.device_id.is_not(None),
                )
            )
            .scalar_subquery()
        )
        stmt = stmt.where(Device.id.in_(bought))
    if category:
        stmt = stmt.where(Device.category == category)
    # owner addendum 6: the fuller filter set
    if model_id:
        # ADR-125: a model the shop has under two records is still one model
        from app.modules.catalogue.service import same_model_ids

        stmt = stmt.where(Device.model_id.in_(same_model_ids(db, shop_id, model_id)))
    if storage_id:
        stmt = stmt.where(Device.storage_id == storage_id)
    if colour_id:
        stmt = stmt.where(Device.colour_id == colour_id)
    if ram_gb:
        stmt = stmt.where(Device.ram_gb == ram_gb)
    if grade:
        stmt = stmt.where(Device.grade == grade)
    if price_min is not None:
        stmt = stmt.where(Device.asking_price >= price_min)
    if price_max is not None:
        stmt = stmt.where(Device.asking_price <= price_max)
    if age_min:
        import datetime as _dt

        stmt = stmt.where(
            Device.first_seen_at <= _dt.datetime.now(_dt.UTC) - _dt.timedelta(days=age_min)
        )
    if lock_unchecked:
        stmt = stmt.where(
            Device.condition != DeviceCondition.BOX_PACK, Device.lock_checks.is_(None)
        )
    if status == DeviceStatus.IN_STOCK and with_faulty:
        # owner 2026-11-12 (ADR-066): a faulty unit is still stock and can be sold as it is
        stmt = stmt.where(Device.status.in_((DeviceStatus.IN_STOCK, DeviceStatus.FAULTY)))
    elif status:
        stmt = stmt.where(Device.status == status)
    if condition:
        stmt = stmt.where(Device.condition == condition)
    if pta_status:
        stmt = stmt.where(Device.pta_status == pta_status)
    if brand_id:
        stmt = stmt.where(Device.brand_id == brand_id)
    if q:
        q = q.strip()
        like = f"%{q}%"
        digits = "".join(ch for ch in q if ch.isdigit())
        # owner 2026-10-29: also the person who has it now (the buyer of a sold phone, the seller
        # of one on loan), by name or phone
        who = aliased(Party)
        stmt = stmt.outerjoin(who, who.id == Device.current_party_id)
        conds = [
            Model.name.ilike(like),
            Brand.name.ilike(like),
            Device.serial.ilike(like),
            who.name.ilike(like),
            Device.barcode.ilike(like),
            Device.manufacturer_code.ilike(like),
            Device.location.ilike(like),
        ]
        if len(digits) >= 4:
            conds += [
                Device.imei1.like(f"%{digits}%"),
                Device.imei2.like(f"%{digits}%"),
                who.phone.like(f"%{digits}%"),
            ]
        stmt = stmt.where(or_(*conds))
    stmt = stmt.order_by(Device.last_event_at.desc()).limit(limit)
    out = [to_out(r) for r in db.execute(stmt).all()]
    if sellable:
        out = [d for d in out if d["lock_ok"]]
    if inspection:
        out = [
            d
            for d in out
            if not d["lock_ok"]
            or d["verification_status"] in (VerificationStatus.PENDING, VerificationStatus.FLAGGED)
        ]
    return with_source(db, out)


def with_source(db: Session, rows: list[dict]) -> list[dict]:
    """who each unit was bought from (its latest purchase / branch intake), in one query"""
    ids = [r["id"] for r in rows]
    if not ids:
        return rows
    from app.modules.purchases.models import Purchase

    latest: dict = {}
    for dev_id, party_id, seq, doc_type, doc_id in db.execute(
        select(
            DeviceEvent.device_id,
            DeviceEvent.party_id,
            DeviceEvent.seq,
            DeviceEvent.document_type,
            DeviceEvent.document_id,
        ).where(
            DeviceEvent.device_id.in_(ids),
            DeviceEvent.type.in_((EventType.PURCHASED, EventType.TRANSFERRED_IN)),
        )
    ).all():
        if dev_id not in latest or seq > latest[dev_id][1]:
            latest[dev_id] = (party_id, seq, doc_id if doc_type == "purchase" else None)
    # the event keeps who it was then; the bill says who it is now (seller changed, ADR-056)
    bills = {x for _p, _s, x in latest.values() if x}
    if bills:
        now = dict(
            db.execute(select(Purchase.id, Purchase.party_id).where(Purchase.id.in_(bills))).all()
        )
        latest = {k: (now.get(x, p) if x else p, s, x) for k, (p, s, x) in latest.items()}
    sellers = db.execute(
        select(Party.id, Party.name, Party.phone).where(
            Party.id.in_({p for p, _s, _x in latest.values() if p})
        )
    ).all()
    names = {i: n for i, n, _p in sellers}
    phones = {i: p for i, _n, p in sellers}
    held = {r["reserved_party_id"] for r in rows if r.get("reserved_party_id")}
    if held - set(names):
        names.update(dict(db.execute(select(Party.id, Party.name).where(Party.id.in_(held))).all()))
    for r in rows:
        pid = latest.get(r["id"], (None, 0, None))[0]
        r["source_party_id"] = pid
        r["source_party_name"] = names.get(pid)
        # owner 2026-11-17 (ADR-093): for the owner's printed lists only (not in DeviceOut)
        r["source_party_phone"] = phones.get(pid)
        r["reserved_party_name"] = names.get(r.get("reserved_party_id"))
    return rows


def stock_status(db: Session, shop_id: uuid.UUID, *, category: str | None, can_cost: bool) -> dict:
    """the stock screen's cards: units on hand by status, items low / out, value at cost"""
    from app.modules.accessories.models import Accessory

    held = (
        DeviceStatus.IN_STOCK,
        DeviceStatus.FAULTY,
        DeviceStatus.IN_REPAIR,
        DeviceStatus.WITH_CUSTOMER_FOR_APPROVAL,
        DeviceStatus.ON_LOAN,
    )
    q = select(
        Device.status,
        Device.verification_status,
        Device.lock_checks,
        Device.cost_price,
        Device.reserved_party_id,
        Device.lock_type,
        Device.category,
    ).where(Device.shop_id == shop_id, Device.status.in_(held))
    if category:
        q = q.where(Device.category == category)
    # ADR-121: on hand per type, for the stock screen's type chips
    by_kind: dict[str, int] = {}
    c = {
        "on_hand": 0,
        "available": 0,
        "reserved": 0,
        "inspection": 0,
        "in_repair": 0,
        "faulty": 0,
        "approval": 0,
        "on_loan": 0,
        "locked": 0,
    }
    value = Decimal(0)
    for status, ver, locks, cost, reserved, lock_type, cat in db.execute(q).all():
        c["on_hand"] += 1
        by_kind[cat or "phone"] = by_kind.get(cat or "phone", 0) + 1
        value += cost or Decimal(0)
        if status == DeviceStatus.IN_STOCK:
            lock_on = any(v == "not_cleared" for v in (locks or {}).values())
            if lock_type:  # ADR-085: a locked phone, sold as it is or kept for parts
                c["locked"] += 1
            elif reserved:
                c["reserved"] += 1
            elif lock_on or ver in (VerificationStatus.PENDING, VerificationStatus.FLAGGED):
                c["inspection"] += 1
            else:
                c["available"] += 1
        elif status == DeviceStatus.IN_REPAIR:
            c["in_repair"] += 1
        elif status == DeviceStatus.FAULTY:
            c["faulty"] += 1
        elif status == DeviceStatus.WITH_CUSTOMER_FOR_APPROVAL:
            c["approval"] += 1
        else:
            c["on_loan"] += 1
    from app.modules.reserve.service import held_by_item

    items = {"on_hand": 0, "low": 0, "out": 0, "reserved": 0}
    item_value = Decimal(0)
    rows_items = db.execute(
        select(Accessory.id, Accessory.qty, Accessory.reorder_level, Accessory.avg_cost).where(
            Accessory.shop_id == shop_id, Accessory.is_active.is_(True)
        )
    ).all()
    items["reserved"] = int(
        sum((v or 0) for v in held_by_item(db, shop_id, [r[0] for r in rows_items]).values())
    )
    for _id, qty, reorder, avg in rows_items:
        items["on_hand"] += max(qty, 0)
        if qty <= 0:
            items["out"] += 1
        elif qty <= (reorder or 0):
            items["low"] += 1
        item_value += max(qty, 0) * (avg or Decimal(0))
    return {
        "units": c,
        "by_kind": by_kind,
        "items": items,
        "value_cost": money(value + (item_value if not category else Decimal(0)))
        if can_cost
        else None,
        "units_value_cost": money(value) if can_cost else None,
    }


def get_device_out(db: Session, shop_id: uuid.UUID, device_id: uuid.UUID) -> dict:
    row = db.execute(_base_query(shop_id).where(Device.id == device_id)).first()
    if row is None:
        raise NotFound(
            code="device_not_found", message_en="Device not found", message_ur="موبائل نہیں ملا"
        )
    return to_out(row)


def imei_lookup(db: Session, shop_id: uuid.UUID, raw: str) -> dict:
    try:
        imei = clean_imei(raw)
    except ValueError:
        # owner addendum 6: a serial number (Wi-Fi tablet, GPS watch) is looked up the same way
        try:
            imei = clean_serial(raw)
        except ValueError:
            imei = None
        if imei is None or imei.isdigit():
            return {
                "found": False,
                "device": None,
                "seen_before": False,
                "times_bought": 0,
                "luhn_ok": False,
            }
    device = by_imei(db, shop_id, imei)
    if device is None:
        return {
            "found": False,
            "device": None,
            "seen_before": False,
            "times_bought": 0,
            "luhn_ok": is_valid_imei(imei),
        }
    times = db.scalar(
        select(func.count(DeviceEvent.id)).where(
            DeviceEvent.device_id == device.id, DeviceEvent.type == EventType.PURCHASED
        )
    )
    return {
        "found": True,
        "device": get_device_out(db, shop_id, device.id),
        "seen_before": True,
        "times_bought": times or 0,
        "luhn_ok": is_valid_imei(imei),
    }


def history(db: Session, shop_id: uuid.UUID, device_id: uuid.UUID) -> list[dict]:
    get_device(db, shop_id, device_id)
    rows = db.execute(
        select(DeviceEvent, Party.name, User.name)
        .outerjoin(Party, Party.id == DeviceEvent.party_id)
        .outerjoin(User, User.id == DeviceEvent.user_id)
        .where(DeviceEvent.device_id == device_id)
        .order_by(DeviceEvent.seq)
    ).all()
    return [
        {
            **{c.name: getattr(e, c.name) for c in DeviceEvent.__table__.columns},
            "party_name": pn,
            "user_name": un,
        }
        for e, pn, un in rows
    ]


# ---- creation / mutation ------------------------------------------------------------------


def _validate_catalogue(db: Session, shop_id: uuid.UUID, data) -> None:
    brand = db.get(Brand, data.brand_id)
    model = db.get(Model, data.model_id)
    if (
        brand is None
        or (brand.shop_id not in (None, shop_id))
        or model is None
        or model.brand_id != brand.id
    ):
        raise ValidationFailed(
            code="catalogue_mismatch",
            message_en="Brand/model do not match",
            message_ur="برانڈ اور ماڈل مطابقت نہیں رکھتے",
        )
    if (
        data.storage_id
        and (s := db.get(Storage, data.storage_id)) is not None
        and s.shop_id not in (None, shop_id)
    ):
        raise ValidationFailed(code="catalogue_mismatch")
    if (
        data.colour_id
        and (c := db.get(Colour, data.colour_id)) is not None
        and c.shop_id not in (None, shop_id)
    ):
        raise ValidationFailed(code="catalogue_mismatch")


def new_device(
    db: Session,
    shop_id: uuid.UUID,
    data,
    *,
    require_lock: bool = True,
    user_id: uuid.UUID | None = None,
) -> Device:
    """Create the device row (no event yet). Caller must apply a PURCHASED event in the same transaction.
    Owner addendum 6: a used tablet / watch (and a used phone when the shop says so) must come with
    its locks checked; what the shop typed about the model is remembered in its library."""
    from app.modules.auth.models import Shop
    from app.modules.devices import types as dtypes

    _validate_catalogue(db, shop_id, data)
    shop = db.get(Shop, shop_id)
    category = getattr(data, "category", "phone")
    if category != dtypes.LAPTOP and not dtypes.mobiles_on(shop):
        # ADR-109: a shop without the mobile side (accessories / laptops only) adds no phone,
        # tablet or smart watch; what it already has stays and can be sold
        from app.core.errors import Forbidden

        raise Forbidden(
            code="module_off",
            message_en="Mobiles are not switched on for this shop. Contact the software provider.",
            message_ur="اس دکان کے لیے موبائل چالو نہیں۔ سافٹ ویئر فراہم کنندہ سے رابطہ کریں۔",
            details={"module": "mobiles"},
        )
    if category == dtypes.LAPTOP and not dtypes.laptops_on(shop):
        # ADR-108: laptops only for a shop the provider has switched them on for
        from app.core.errors import Forbidden

        raise Forbidden(
            code="module_off",
            message_en="Laptops are not switched on for this shop. Contact the software provider.",
            message_ur="اس دکان کے لیے لیپ ٹاپ چالو نہیں۔ سافٹ ویئر فراہم کنندہ سے رابطہ کریں۔",
            details={"module": "laptops"},
        )
    if (
        require_lock
        and not getattr(data, "lock_type", None)  # ADR-085: bought locked on purpose
        and dtypes.lock_required(shop, getattr(data, "category", "phone"), data.condition)
    ):
        locks = getattr(data, "lock_checks", None) or {}
        if not getattr(data, "lock_checked", False) and not locks:
            raise ValidationFailed(
                code="lock_check_required",
                message_en="A used device must have its locks checked and removed before you buy it (iCloud / activation, Google / FRP, account, paired device). Tick 'Lock checked and removed'.",
                message_ur="استعمال شدہ ڈیوائس خریدنے سے پہلے اس کے لاک چیک اور ختم ہونے چاہییں (iCloud / Activation، Google / FRP، اکاؤنٹ)۔ 'لاک چیک ہو گیا' پر نشان لگائیں۔",
            )
        if any(v == "not_cleared" for v in locks.values()):
            raise ValidationFailed(
                code="lock_not_cleared",
                message_en="A lock is still on this device. Do not buy it until it is removed.",
                message_ur="اس ڈیوائس پر ابھی لاک ہے۔ ہٹنے تک نہ خریدیں۔",
            )
    if by_imei(db, shop_id, data.imei1) is not None:
        raise Conflict(
            code="imei_exists",
            message_en="This IMEI is already in your shop. Use IMEI search to see its history and buy it back.",
            message_ur="یہ IMEI پہلے سے آپ کی دکان میں ہے۔ IMEI تلاش سے اس کی تاریخ دیکھیں",
        )
    fields = data.model_dump(
        exclude={
            "cost_price",
            "asking_price",
            "accessories",
            "barcode",
            "barcode_type",
            "manufacturer_code",
            "lock_checked",
            "model_number",
            "faults",  # set by the "marked_faulty" event right after it comes in
            "party_id",  # old stock: whom it came from, a mark on its first event
        }
    )
    device = Device(shop_id=shop_id, **fields)
    if device.lock_checks or getattr(data, "lock_checked", False):
        device.lock_checks = device.lock_checks or (
            {"bios": "cleared", "activation": "cleared"}
            if device.category == dtypes.LAPTOP
            else {"activation": "cleared", "frp": "cleared"}
        )
        device.lock_checked_at = utcnow()
        device.lock_checked_by = user_id
    db.add(device)
    db.flush()
    dtypes.learn_specs(
        db,
        shop_id,
        device.model_id,
        model_number=getattr(data, "model_number", None),
        ram_gb=device.ram_gb,
        specs=device.specs,
    )
    # owner addendum 4: the barcode is born with the unit, in this same transaction
    from app.modules.auth.models import Shop
    from app.modules.barcodes.service import assign_device

    assign_device(
        db,
        db.get(Shop, shop_id),
        device,
        value=getattr(data, "barcode", None),
        kind=getattr(data, "barcode_type", None),
        manufacturer_code=getattr(data, "manufacturer_code", None),
    )
    db.flush()
    return device


def replace_accessories(db: Session, device: Device, items: list[AccessoryItemIn]) -> None:
    device.accessories = [DeviceAccessoryItem(device_id=device.id, **i.model_dump()) for i in items]
    db.flush()


def add_opening_stock(
    db: Session, shop_id: uuid.UUID, user_id: uuid.UUID, data: OpeningStockIn
) -> dict:
    device = new_device(db, shop_id, data, require_lock=False, user_id=user_id)
    device.asking_price = money(data.asking_price) if data.asking_price is not None else None
    replace_accessories(db, device, data.accessories)
    cost = money(data.cost_price)
    group = None
    if cost > 0:
        posting = Posting(
            document_type="opening_stock",
            document_id=device.id,
            memo=f"Opening stock {device.imei1}",
        )
        posting.debit(acc.SysAccount.INVENTORY, cost, device_id=device.id).credit(
            acc.SysAccount.EQUITY, cost
        )
        group = post(db, shop_id, user_id, posting)
    apply_event(
        db,
        shop_id,
        user_id,
        device,
        EventType.PURCHASED,
        # shopkeepers 2026-12-23 (ADR-202): whom it came from, only a mark - the books stay
        # stock against the owner's capital, never a bill or a balance with that person
        party_id=getattr(data, "party_id", None),
        amount=cost,
        ledger_group_id=group.id if group else None,
        document_type="opening_stock",
        document_id=device.id,
        data={
            "source": "opening_stock",
            "asking": str(device.asking_price) if device.asking_price is not None else None,
            "barcode": device.barcode,
            "verification_status": VerificationStatus.NOT_REQUIRED
            if device.condition == DeviceCondition.BOX_PACK
            else VerificationStatus.PENDING,
        },
    )
    mark_faulty_on_entry(db, shop_id, user_id, device, getattr(data, "faults", None))
    record_audit(
        db,
        shop_id=shop_id,
        user_id=user_id,
        entity="device",
        entity_id=device.id,
        action="create",
        after={"imei1": device.imei1, "via": "opening_stock"},
    )
    db.commit()
    return get_device_out(db, shop_id, device.id)


def mark_faulty_on_entry(
    db: Session, shop_id: uuid.UUID, user_id: uuid.UUID, device: Device, faults, at=None
) -> None:
    """owner 2026-11-13: faults chosen while adding stock — the unit comes in, then is marked faulty
    (two events, the same as doing it by hand afterwards)"""
    if not [f for f in (faults or []) if str(f).strip()]:
        return
    apply_event(
        db,
        shop_id,
        user_id,
        device,
        EventType.MARKED_FAULTY,
        at=at,
        data={"faults": list(faults), "on_entry": True},
    )


def update_device(
    db: Session, shop_id: uuid.UUID, ctx, device_id: uuid.UUID, data: DeviceUpdate
) -> dict:
    user_id = ctx.id
    device = get_device(db, shop_id, device_id)
    changes = data.model_dump(exclude_unset=True)
    asking = changes.pop("asking_price", None)
    asking_reason = changes.pop("asking_reason", None)
    approval_pin = changes.pop("approval_pin", None)
    if changes.get("imei2"):
        other = by_imei(db, shop_id, changes["imei2"])
        if other and other.id != device.id:
            raise Conflict(code="imei_exists")
    if "brand_id" in changes or "model_id" in changes:
        from types import SimpleNamespace

        _validate_catalogue(
            db,
            shop_id,
            SimpleNamespace(
                brand_id=changes.get("brand_id") or device.brand_id,
                model_id=changes.get("model_id") or device.model_id,
                storage_id=changes.get("storage_id", device.storage_id),
                colour_id=changes.get("colour_id", device.colour_id),
            ),
        )
    before = {k: _plain(getattr(device, k)) for k in changes}
    for k, v in changes.items():
        setattr(device, k, v)
    if asking is not None and device.cost_price is not None and money(asking) < device.cost_price:
        raise ValidationFailed(
            code="asking_below_cost",
            message_en="Selling price cannot be less than the buying price",
            message_ur="بیچنے کی قیمت خرید قیمت سے کم نہیں ہو سکتی",
        )
    if asking is not None and money(asking) != (device.asking_price or Decimal(-1)):
        from app.modules.auth.models import Shop
        from app.modules.sales import approval

        approver = approval.require(db, db.get(Shop, shop_id), ctx, "asking_change", approval_pin)
        apply_event(
            db,
            shop_id,
            user_id,
            device,
            EventType.PRICE_CHANGED,
            amount=asking,
            data={
                "from": _plain(device.asking_price),
                "to": str(money(asking)),
                "reason": asking_reason,
                "source": "manual",
                "approved_by": str(approver) if approver else None,
            },
        )
    if changes:
        record_audit(
            db,
            shop_id=shop_id,
            user_id=user_id,
            entity="device",
            entity_id=device.id,
            action="update",
            before=before,
            after={k: _plain(v) for k, v in changes.items()},
        )
    db.commit()
    return get_device_out(db, shop_id, device.id)


def set_accessories(
    db: Session,
    shop_id: uuid.UUID,
    user_id: uuid.UUID,
    device_id: uuid.UUID,
    items: list[AccessoryItemIn],
) -> list[DeviceAccessoryItem]:
    device = get_device(db, shop_id, device_id)
    replace_accessories(db, device, items)
    record_audit(
        db,
        shop_id=shop_id,
        user_id=user_id,
        entity="device",
        entity_id=device.id,
        action="accessories",
        after={"items": [i.kind for i in items]},
    )
    db.commit()
    return list(device.accessories)


def raise_event(
    db: Session, shop_id: uuid.UUID, user_id: uuid.UUID, device_id: uuid.UUID, data: EventIn
) -> dict:
    """Generic, non-money events from the UI."""
    if data.type in MONEY_EVENTS:
        raise ValidationFailed(
            code="money_event",
            message_en="Use a purchase, sale or return to record this",
            message_ur="یہ کام خریداری، فروخت یا واپسی کے ذریعے کریں",
        )
    if data.type in (EventType.LOANED_OUT, EventType.LOAN_RETURNED):
        raise ValidationFailed(
            code="use_loans_endpoint",
            message_en="Use the loans screen for amanat",
            message_ur="امانت کے لیے امانت والی اسکرین استعمال کریں",
        )
    device = get_device(db, shop_id, device_id)
    if data.type in (EventType.LOANED_OUT, EventType.APPROVAL_OUT):
        if data.party_id is None:
            raise ValidationFailed(
                code="party_required",
                message_en="Select who is taking the device",
                message_ur="کون لے کر جا رہا ہے، منتخب کریں",
            )
        party = db.get(Party, data.party_id)
        if party is None or party.shop_id != shop_id:
            raise NotFound(code="party_not_found")
    payload = dict(data.data or {})
    if data.note:
        payload["note"] = data.note
    if data.expected_back_at:
        payload["expected_back_at"] = data.expected_back_at.isoformat()
    if data.type == EventType.VERIFIED:
        raise ValidationFailed(code="use_verification_endpoint")
    apply_event(
        db, shop_id, user_id, device, data.type, party_id=data.party_id, data=payload or None
    )
    db.commit()
    return get_device_out(db, shop_id, device.id)


def _plain(v):
    if isinstance(v, Decimal | uuid.UUID):
        return str(v)
    if hasattr(v, "isoformat"):
        return v.isoformat()
    return v


def cancel_opening_stock(
    db: Session, shop_id: uuid.UUID, ctx, device_id: uuid.UUID, reason: str
) -> dict:
    """Undo a wrong old-stock entry: reverse its posting and take the phone out of stock.
    Only while nothing else happened to the phone (verification is fine)."""
    from app.core.errors import Forbidden
    from app.core.permissions import Cap
    from app.modules.ledger.service import reverse

    if not ctx.can(Cap.VOID):
        raise Forbidden()
    device = get_device(db, shop_id, device_id)
    events = sorted(device.events, key=lambda e: e.seq)
    entry = next((e for e in events if e.document_type == "opening_stock"), None)
    # ADR-099: labels, price changes, notes, checks and a fault marked / cleared do not block
    # ADR-168: a corrected cost is part of the entry, not something that happened to the unit
    from app.modules.devices import opening
    from app.modules.devices.state import moved_since

    fixes = [e for e in events if entry and e.seq > entry.seq and opening.is_cost_fix(e)]
    later = moved_since([e for e in events if e not in fixes], entry.seq) if entry else []
    if (
        entry is None
        or later
        or device.status not in (DeviceStatus.IN_STOCK, DeviceStatus.FAULTY)
        or device.reserved_party_id is not None
    ):
        raise Conflict(
            code="device_changed",
            message_en="Only an old-stock phone that is still in stock and unchanged can be removed",
            message_ur="صرف وہ پرانا اسٹاک موبائل ہٹایا جا سکتا ہے جو ابھی اسٹاک میں ہو اور تبدیل نہ ہوا ہو",
        )
    if entry.ledger_group_id:
        reverse(
            db,
            shop_id,
            ctx.id,
            entry.ledger_group_id,
            f"Remove opening stock {device.imei1}: {reason}",
        )
    for f in fixes:
        if f.ledger_group_id:
            reverse(
                db,
                shop_id,
                ctx.id,
                f.ledger_group_id,
                f"Remove opening stock {device.imei1}: {reason}",
            )
    apply_event(
        db,
        shop_id,
        ctx.id,
        device,
        EventType.RETURNED_TO_SUPPLIER,
        amount=entry.amount,
        document_type="opening_stock_void",
        document_id=device.id,
        data={"void": True, "reason": reason},
    )
    record_audit(
        db,
        shop_id=shop_id,
        user_id=ctx.id,
        entity="device",
        entity_id=device.id,
        action="void",
        after={"reason": reason, "via": "opening_stock"},
    )
    db.commit()
    return get_device_out(db, shop_id, device.id)


def correct_imei(
    db: Session,
    shop_id: uuid.UUID,
    user_id: uuid.UUID,
    device_id: uuid.UUID,
    *,
    imei1: str | None,
    imei2: str | None,
    clear_imei2: bool,
    reason: str,
) -> dict:
    """Owner 2026-11-09 (ADR-056): an IMEI typed wrong when the phone was added. The unit keeps its
    history and barcode; a `corrected` event records the old and new number and why."""
    from app.modules.devices.schemas import clean_imei

    device = get_device(db, shop_id, device_id)
    has_sim = device.category == "phone" or bool(device.cellular)
    if not has_sim:
        raise ValidationFailed(
            code="no_imei",
            message_en="This device has no SIM, so no IMEI; change its serial number instead",
            message_ur="اس ڈیوائس میں سم نہیں، اس لیے IMEI نہیں؛ اس کا سیریل نمبر بدلیں",
        )
    try:
        new1 = clean_imei(imei1) if imei1 else device.imei1
        new2 = None if clear_imei2 else (clean_imei(imei2) if imei2 else device.imei2)
    except ValueError as exc:
        raise ValidationFailed(
            code="imei_invalid",
            message_en="IMEI must be 15 digits",
            message_ur="IMEI پندرہ ہندسوں کا ہونا چاہیے",
        ) from exc
    if new2 and new2 == new1:
        raise ValidationFailed(
            code="imei_same",
            message_en="IMEI 1 and IMEI 2 cannot be the same",
            message_ur="IMEI 1 اور IMEI 2 ایک جیسے نہیں ہو سکتے",
        )
    changes = {
        k: (old, new)
        for k, old, new in (("imei1", device.imei1, new1), ("imei2", device.imei2, new2))
        if old != new
    }
    if not changes:
        raise ValidationFailed(
            code="nothing_changed",
            message_en="The IMEI is the same as before",
            message_ur="IMEI پہلے جیسا ہی ہے",
        )
    for _old, new in changes.values():
        if not new:
            continue
        other = by_imei(db, shop_id, new)
        if other is not None and other.id != device.id:
            raise Conflict(
                code="imei_exists",
                message_en=f"IMEI {new} belongs to another phone in your shop",
                message_ur=f"IMEI {new} آپ کی دکان کے کسی اور فون کا ہے",
            )
    for k, (_old, new) in changes.items():
        setattr(device, k, new)
    db.flush()
    for k, (old, new) in changes.items():
        apply_event(
            db,
            shop_id,
            user_id,
            device,
            EventType.CORRECTED,
            data={"field": k, "from": old, "to": new, "reason": reason},
        )
    record_audit(
        db,
        shop_id=shop_id,
        user_id=user_id,
        entity="device",
        entity_id=device.id,
        action="imei_corrected",
        before={k: v[0] for k, v in changes.items()},
        after={**{k: v[1] for k, v in changes.items()}, "reason": reason},
    )
    db.commit()
    return get_device_out(db, shop_id, device.id)
