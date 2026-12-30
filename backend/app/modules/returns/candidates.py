"""What can come back (shopkeepers 2026-12-01, ADR-158): the lines of sale bills not yet returned,
and the lines of purchase bills whose goods are still in the shop — the list the Return screen
searches before it hands over to the existing return forms.

Read-only. Nothing here decides whether a return is allowed: the return's own posting does (and its
preview says why not). A line listed here that the posting refuses is refused there.
"""

import uuid

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.db.base import ZERO
from app.modules.catalogue.models import Brand, Colour, Model, Storage
from app.modules.devices.models import Device
from app.modules.devices.state import DeviceStatus
from app.modules.ledger.service import money
from app.modules.parties.models import Party
from app.modules.purchases.models import Purchase, PurchaseLine, PurchaseStatus
from app.modules.sales.models import Invoice, InvoiceLine, InvoiceStatus

LIMIT = 40
SCAN = 400  # read this many newest lines, then keep the kind of person asked for


def role_of(p: Party | None) -> str:
    """dealer = a supplier or another shop; everyone else (and a walk-in) is a customer"""
    kinds = set(p.kinds or []) if p else set()
    return "dealer" if kinds & {"supplier", "shop"} else "customer"


def _like(q: str) -> str:
    return f"%{q.strip().replace('%', '').replace('_', '')}%"


def _unit(db: Session, d: Device | None, names: dict) -> dict:
    if d is None:
        return {
            "device_id": None,
            "label": None,
            "detail": None,
            "imei1": None,
            "imei2": None,
            "barcode": None,
            "condition": None,
            "pta_status": None,
            "unit_status": None,
        }

    def name(model, key):
        if key is None:
            return None
        if (model, key) not in names:
            row = db.get(model, key)
            names[(model, key)] = row.name if row else None
        return names[(model, key)]

    label = f"{name(Brand, d.brand_id) or ''} {name(Model, d.model_id) or ''}".strip()
    bits = [name(Storage, d.storage_id), f"{d.ram_gb}GB RAM" if d.ram_gb else None]
    bits.append(name(Colour, d.colour_id))
    return {
        "device_id": d.id,
        "label": label or None,
        "detail": " · ".join(b for b in bits if b) or None,
        "imei1": d.imei1,
        "imei2": d.imei2,
        "barcode": d.barcode,
        "condition": d.condition,
        "pta_status": d.pta_status if (d.category == "phone" or d.cellular) else None,
        "unit_status": d.status,
    }


def _search(q: str | None, doc_no, description):
    if not q or not q.strip():
        return None
    like = _like(q)
    return or_(
        doc_no.ilike(like),
        description.ilike(like),
        Party.name.ilike(like),
        Party.phone.ilike(like),
        Device.imei1.ilike(like),
        Device.imei2.ilike(like),
        Device.barcode.ilike(like),
        Device.serial.ilike(like),
        Model.name.ilike(like),
        Brand.name.ilike(like),
    )


def _keep(rows: list[dict], who: str) -> list[dict]:
    if who in ("dealer", "customer"):
        rows = [r for r in rows if r["party_kind"] == who]
    return rows[:LIMIT]


def sold(
    db: Session,
    shop_id: uuid.UUID,
    q: str | None = None,
    who: str = "all",
    *,
    party_id: uuid.UUID | None = None,
    can_cost: bool = False,
) -> list[dict]:
    """lines of the shop's sale bills that have not come back yet, newest first; `party_id`: one
    person's (ADR-213: the phones a customer bought here, for the exchange); `can_cost`: with the
    line's cost and profit"""
    stmt = (
        select(InvoiceLine, Invoice, Device, Party)
        .join(Invoice, Invoice.id == InvoiceLine.invoice_id)
        .outerjoin(Device, Device.id == InvoiceLine.device_id)
        .outerjoin(Party, Party.id == Invoice.party_id)
        .outerjoin(Model, Model.id == Device.model_id)
        .outerjoin(Brand, Brand.id == Device.brand_id)
        .where(
            Invoice.shop_id == shop_id,
            Invoice.status.notin_([InvoiceStatus.VOID, InvoiceStatus.RETURNED]),
            InvoiceLine.returned_at.is_(None),
        )
    )
    cond = _search(q, Invoice.no, InvoiceLine.description)
    if cond is not None:
        stmt = stmt.where(cond)
    if party_id is not None:
        stmt = stmt.where(Invoice.party_id == party_id)
    stmt = stmt.order_by(Invoice.date.desc(), Invoice.created_at.desc(), InvoiceLine.line_no)
    names: dict = {}
    out = []
    for ln, inv, dev, party in db.execute(stmt.limit(SCAN)).all():
        out.append(
            {
                "mode": "sale",
                "line_id": ln.id,
                "doc_id": inv.id,
                "doc_no": inv.no,
                "date": inv.date,
                "party_id": inv.party_id,
                "party_name": party.name if party else None,
                "party_phone": party.phone if party else None,
                "party_kind": role_of(party),
                **_unit(db, dev, names),
                "description": ln.description,
                "qty": ln.qty,
                "amount": ln.line_total,
                "bill_total": inv.total,
                "bill_paid": inv.paid,
                "bill_due": money(max(ZERO, inv.total - inv.returned_total - inv.paid)),
                "cost": ln.cost if can_cost else None,
                "profit": money(ln.line_total - ln.cost)
                if can_cost and ln.cost is not None
                else None,
            }
        )
    return _keep(out, who)


def bought(
    db: Session,
    shop_id: uuid.UUID,
    q: str | None = None,
    who: str = "all",
    *,
    party_id: uuid.UUID | None = None,
) -> list[dict]:
    """lines of the shop's purchase bills that have not gone back: a phone only while it is in the
    shop (in stock or marked faulty), counted items as bought"""
    stmt = (
        select(PurchaseLine, Purchase, Device, Party)
        .join(Purchase, Purchase.id == PurchaseLine.purchase_id)
        .outerjoin(Device, Device.id == PurchaseLine.device_id)
        .outerjoin(Party, Party.id == Purchase.party_id)
        .outerjoin(Model, Model.id == Device.model_id)
        .outerjoin(Brand, Brand.id == Device.brand_id)
        .where(
            Purchase.shop_id == shop_id,
            Purchase.status == PurchaseStatus.POSTED,
            PurchaseLine.returned_at.is_(None),
            or_(
                PurchaseLine.device_id.is_(None),
                Device.status.in_([DeviceStatus.IN_STOCK, DeviceStatus.FAULTY]),
            ),
        )
    )
    cond = _search(q, Purchase.no, PurchaseLine.description)
    if cond is not None:
        stmt = stmt.where(cond)
    if party_id is not None:  # ADR-213: what the shop bought from this dealer and still has
        stmt = stmt.where(Purchase.party_id == party_id)
    stmt = stmt.order_by(Purchase.date.desc(), Purchase.created_at.desc(), PurchaseLine.line_no)
    names: dict = {}
    out = []
    for ln, pur, dev, party in db.execute(stmt.limit(SCAN)).all():
        out.append(
            {
                "mode": "purchase",
                "line_id": ln.id,
                "doc_id": pur.id,
                "doc_no": pur.no,
                "date": pur.date,
                "party_id": pur.party_id,
                "party_name": party.name if party else None,
                "party_phone": party.phone if party else None,
                "party_kind": role_of(party),
                **_unit(db, dev, names),
                "description": ln.description,
                "qty": ln.qty,
                "amount": ln.net_cost,
                "bill_total": pur.total,
                "bill_paid": pur.paid,
                "bill_due": money(max(ZERO, pur.total - pur.returned_total - pur.paid)),
            }
        )
    return _keep(out, who)
