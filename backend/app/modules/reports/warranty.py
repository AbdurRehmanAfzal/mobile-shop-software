"""Warranties about to end (shopkeepers 2026-12-19, ADR-195): what the shop sold whose warranty
ends in the next days, and its own stock whose supplier / brand warranty is running out. Read
only, from the bill lines and the phones — nothing is stored."""

import datetime as dt
import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.clock import today as shop_today
from app.modules.devices.models import Device
from app.modules.devices.service import get_device_out
from app.modules.devices.state import DeviceStatus
from app.modules.parties.models import Party
from app.modules.sales.models import Invoice, InvoiceLine, InvoiceStatus

SOLD_DAYS, STOCK_DAYS = 7, 30
LOOK_BACK = 3 * 366  # no warranty the shop gives runs longer


def _add_months(d: dt.date, months: int) -> dt.date:
    y, m = divmod(d.month - 1 + months, 12)
    y, m = d.year + y, m + 1
    last = (dt.date(y + (m == 12), m % 12 + 1, 1) - dt.timedelta(days=1)).day
    return dt.date(y, m, min(d.day, last))


def _sold(db: Session, shop_id: uuid.UUID, days: int) -> list[tuple[InvoiceLine, Invoice, dt.date]]:
    """bill lines with a warranty that ends from today to `days` ahead. A phone's line keeps only
    its days, an item's line its end date — the end is worked out the same way for both."""
    today = shop_today()
    rows = db.execute(
        select(InvoiceLine, Invoice)
        .join(Invoice, Invoice.id == InvoiceLine.invoice_id)
        .where(
            Invoice.shop_id == shop_id,
            Invoice.status != InvoiceStatus.VOID,
            InvoiceLine.warranty_days > 0,
            Invoice.date >= today - dt.timedelta(days=LOOK_BACK),
        )
    ).all()
    out = []
    for ln, inv in rows:
        until = ln.warranty_until or inv.date + dt.timedelta(days=ln.warranty_days)
        if today <= until <= today + dt.timedelta(days=days):
            out.append((ln, inv, until))
    return sorted(out, key=lambda r: r[2])


def sold_count(db: Session, shop_id: uuid.UUID, days: int = SOLD_DAYS) -> int:
    return len(_sold(db, shop_id, days))


def ending(db: Session, shop_id: uuid.UUID, days: int = SOLD_DAYS) -> dict:
    today = shop_today()
    sold = []
    for ln, inv, until in _sold(db, shop_id, days)[:200]:
        party = db.get(Party, inv.party_id) if inv.party_id else None
        name = ln.description or ""
        imei = None
        if ln.device_id:
            o = get_device_out(db, shop_id, ln.device_id)
            name, imei = f"{o['brand_name']} {o['model_name']}", o["imei1"]
        sold.append(
            {
                "invoice_id": inv.id,
                "invoice_no": inv.no,
                "device_id": ln.device_id,
                "item": name,
                "imei": imei,
                "customer": party.name if party else None,
                "phone": party.phone if party else None,
                "until": until,
                "days_left": (until - today).days,
            }
        )
    stock = []
    for d in db.scalars(
        select(Device).where(
            Device.shop_id == shop_id,
            Device.status.in_((DeviceStatus.IN_STOCK, DeviceStatus.FAULTY)),
            Device.warranty_months > 0,
            Device.warranty_start.is_not(None),
        )
    ).all():
        until = _add_months(d.warranty_start, d.warranty_months)
        if today <= until <= today + dt.timedelta(days=STOCK_DAYS):
            o = get_device_out(db, shop_id, d.id)
            stock.append(
                {
                    "device_id": d.id,
                    "item": f"{o['brand_name']} {o['model_name']}",
                    "imei": o["imei1"],
                    "by": d.warranty_by,
                    "until": until,
                    "days_left": (until - today).days,
                }
            )
    stock.sort(key=lambda r: r["until"])
    return {"days": days, "stock_days": STOCK_DAYS, "sold": sold, "stock": stock}
