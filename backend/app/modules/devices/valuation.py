"""What an old phone is worth to this shop (shopkeepers 2026-12-19, ADR-195): a guide for the
trade-in price, read from the shop's own books — what it paid for the same model lately and what
it sold it for. It is a guide only: the price of the trade-in is still the one the user types."""

import datetime as dt
import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.base import ZERO
from app.modules.catalogue.service import same_model_ids
from app.modules.devices.models import Device
from app.modules.ledger.service import money
from app.modules.sales.models import Invoice, InvoiceLine, InvoiceStatus

DAYS = 365


def guide(
    db: Session, shop_id: uuid.UUID, model_id: uuid.UUID, storage_id: uuid.UUID | None, used: bool
) -> dict:
    ids = same_model_ids(db, shop_id, model_id) or [model_id]  # ADR-125: one model, one name
    since = dt.datetime.now(dt.UTC) - dt.timedelta(days=DAYS)
    stmt = select(Device).where(
        Device.shop_id == shop_id,
        Device.model_id.in_(ids),
        Device.cost_price.is_not(None),
        Device.cost_price > 0,
        Device.first_seen_at >= since,
    )
    stmt = stmt.where(Device.condition != "box_pack" if used else Device.condition == "box_pack")
    units = db.scalars(stmt.order_by(Device.first_seen_at.desc()).limit(200)).all()
    same = [d for d in units if storage_id is None or d.storage_id == storage_id]
    exact = bool(same) and storage_id is not None
    units = same or units
    costs = [money(d.cost_price) for d in units]
    sold = (
        db.execute(
            select(InvoiceLine.unit_price, Invoice.date)
            .join(Invoice, Invoice.id == InvoiceLine.invoice_id)
            .where(
                Invoice.shop_id == shop_id,
                Invoice.status != InvoiceStatus.VOID,
                InvoiceLine.device_id.in_([d.id for d in units]),
            )
            .order_by(Invoice.date.desc())
        ).all()
        if units
        else []
    )
    prices = [money(p) for p, _ in sold if p and p > 0]
    avg = lambda xs: money(sum(xs, ZERO) / len(xs)) if xs else None
    return {
        "days": DAYS,
        "same_storage": exact,
        "bought": {
            "count": len(costs),
            "low": min(costs) if costs else None,
            "high": max(costs) if costs else None,
            "avg": avg(costs),
            "last": costs[0] if costs else None,
            "last_date": units[0].first_seen_at.date() if units else None,
        },
        "sold": {
            "count": len(prices),
            "avg": avg(prices),
            "last": prices[0] if prices else None,
            "last_date": sold[0][1] if sold else None,
        },
    }
