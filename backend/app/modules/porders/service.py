"""Purchase orders (ADR-192). An order posts nothing: no stock, no khata line, no money. It is a
note of what was asked for; the goods arrive on an ordinary purchase bill."""

import uuid
from decimal import Decimal

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.clock import today as shop_today
from app.core.errors import Conflict, NotFound, ValidationFailed
from app.db.base import ZERO, utcnow
from app.db.refs import user_name
from app.modules.audit.service import record_audit
from app.modules.ledger.service import money
from app.modules.parties.models import Party
from app.modules.porders.models import PurchaseOrder
from app.modules.purchases.models import Purchase


def _party(db: Session, shop_id: uuid.UUID, party_id: uuid.UUID) -> Party:
    p = db.get(Party, party_id)
    if p is None or p.shop_id != shop_id:
        raise NotFound(code="party_not_found")
    return p


def _lines(rows) -> tuple[list[dict], Decimal]:
    out, total = [], ZERO
    for r in rows:
        name = " ".join(r.name.split())
        rate = money(r.rate)
        out.append({"name": name, "qty": r.qty, "rate": str(rate)})
        total += rate * r.qty
    return out, money(total)


def get(db: Session, shop_id: uuid.UUID, order_id: uuid.UUID) -> PurchaseOrder:
    o = db.get(PurchaseOrder, order_id)
    if o is None or o.shop_id != shop_id:
        raise NotFound(code="order_not_found")
    return o


def out(db: Session, o: PurchaseOrder) -> dict:
    party = db.get(Party, o.party_id)
    bill = db.get(Purchase, o.purchase_id) if o.purchase_id else None
    late = o.status == "open" and o.expected_date is not None and o.expected_date < shop_today()
    return {
        "id": o.id,
        "no": o.no,
        "party_id": o.party_id,
        "party": party.name if party else "",
        "party_phone": party.phone if party else None,
        "date": o.date,
        "expected_date": o.expected_date,
        "lines": [
            {"name": x["name"], "qty": x["qty"], "rate": Decimal(x["rate"])} for x in o.lines
        ],
        "pieces": sum(x["qty"] for x in o.lines),
        "total": o.total,
        "notes": o.notes,
        "status": o.status,
        "late": late,
        "purchase_id": o.purchase_id,
        "purchase_no": bill.no if bill else None,
        "closed_at": o.closed_at,
        "closed_by": user_name(db, o.closed_by) if o.closed_by else None,
        "close_reason": o.close_reason,
        "created_by": user_name(db, o.created_by) if o.created_by else None,
    }


def _audit(db, o: PurchaseOrder, user_id, action: str, before=None, after=None) -> None:
    record_audit(
        db,
        shop_id=o.shop_id,
        user_id=user_id,
        entity="purchase_order",
        entity_id=o.id,
        action=action,
        before=before,
        after=after,
    )


def create(db: Session, shop_id: uuid.UUID, user_id: uuid.UUID, data) -> PurchaseOrder:
    _party(db, shop_id, data.party_id)
    lines, total = _lines(data.lines)
    n = db.scalar(select(func.count(PurchaseOrder.id)).where(PurchaseOrder.shop_id == shop_id))
    o = PurchaseOrder(
        shop_id=shop_id,
        no=f"PO-{(n or 0) + 1:06d}",
        party_id=data.party_id,
        date=data.date or shop_today(),
        expected_date=data.expected_date,
        lines=lines,
        total=total,
        notes=(data.notes or "").strip() or None,
        created_by=user_id,
    )
    db.add(o)
    db.flush()
    _audit(db, o, user_id, "create", after={"no": o.no, "total": str(total)})
    db.commit()
    return o


def _open(o: PurchaseOrder) -> None:
    if o.status != "open":
        raise Conflict(
            code="order_closed",
            message_en="This order is already received or cancelled. Open it again first.",
            message_ur="یہ آرڈر پہلے ہی وصول یا منسوخ ہو چکا ہے۔ پہلے اسے دوبارہ کھولیں۔",
        )


def update(
    db: Session, shop_id: uuid.UUID, user_id: uuid.UUID, order_id: uuid.UUID, data
) -> PurchaseOrder:
    """an order moved nothing, so it is corrected in place (ADR-177) while it is open"""
    o = get(db, shop_id, order_id)
    _open(o)
    _party(db, shop_id, data.party_id)
    before = {"total": str(o.total), "party": str(o.party_id)}
    o.lines, o.total = _lines(data.lines)
    o.party_id = data.party_id
    o.date = data.date or o.date
    o.expected_date = data.expected_date
    o.notes = (data.notes or "").strip() or None
    _audit(db, o, user_id, "update", before, {"total": str(o.total), "party": str(o.party_id)})
    db.commit()
    return o


def _close(db, o: PurchaseOrder, user_id, status: str, reason: str | None) -> None:
    o.status, o.closed_at, o.closed_by, o.close_reason = status, utcnow(), user_id, reason
    _audit(db, o, user_id, status, after={"reason": reason, "purchase": str(o.purchase_id or "")})
    db.commit()


def receive(
    db: Session, shop_id: uuid.UUID, user_id: uuid.UUID, order_id: uuid.UUID, purchase_id
) -> PurchaseOrder:
    """the goods came: the order is closed, with the purchase bill they came on when it is named.
    The bill itself is made on the purchase screen — this posts nothing."""
    o = get(db, shop_id, order_id)
    _open(o)
    if purchase_id is not None:
        bill = db.get(Purchase, purchase_id)
        if bill is None or bill.shop_id != shop_id or bill.party_id != o.party_id:
            raise ValidationFailed(
                code="order_bill_mismatch",
                message_en="Choose a purchase bill from this same supplier",
                message_ur="اسی سپلائر کا خریداری بل چنیں",
            )
        o.purchase_id = purchase_id
    _close(db, o, user_id, "received", None)
    return o


def cancel(
    db: Session, shop_id: uuid.UUID, user_id: uuid.UUID, order_id: uuid.UUID, reason: str
) -> PurchaseOrder:
    o = get(db, shop_id, order_id)
    _open(o)
    _close(db, o, user_id, "cancelled", reason.strip())
    return o


def reopen(
    db: Session, shop_id: uuid.UUID, user_id: uuid.UUID, order_id: uuid.UUID
) -> PurchaseOrder:
    """marked received or cancelled by mistake: it is an open order again"""
    o = get(db, shop_id, order_id)
    if o.status == "open":
        return o
    before = {"status": o.status, "purchase": str(o.purchase_id or "")}
    o.status, o.purchase_id, o.closed_at, o.closed_by, o.close_reason = (
        "open",
        None,
        None,
        None,
        None,
    )
    _audit(db, o, user_id, "reopen", before)
    db.commit()
    return o


def bills_of(db: Session, shop_id: uuid.UUID, order_id: uuid.UUID) -> list[dict]:
    """this supplier's purchase bills since the order, to say which one the goods came on"""
    o = get(db, shop_id, order_id)
    rows = db.scalars(
        select(Purchase)
        .where(
            Purchase.shop_id == shop_id, Purchase.party_id == o.party_id, Purchase.date >= o.date
        )
        .order_by(Purchase.date.desc(), Purchase.created_at.desc())
        .limit(30)
    ).all()
    return [
        {"id": b.id, "no": b.no, "date": b.date, "total": b.total}
        for b in rows
        if getattr(b, "status", "") not in ("void", "voided")
    ]


def listing(
    db: Session,
    shop_id: uuid.UUID,
    *,
    status: str | None,
    party_id: uuid.UUID | None,
    q: str | None,
    limit: int,
) -> dict:
    base = select(PurchaseOrder).where(PurchaseOrder.shop_id == shop_id)
    if party_id:
        base = base.where(PurchaseOrder.party_id == party_id)
    if q and q.strip():
        like = f"%{q.strip()}%"
        names = select(Party.id).where(Party.shop_id == shop_id, Party.name.ilike(like))
        base = base.where(or_(PurchaseOrder.no.ilike(like), PurchaseOrder.party_id.in_(names)))
    counts = {
        s: n
        for s, n in db.execute(
            select(PurchaseOrder.status, func.count(PurchaseOrder.id))
            .where(PurchaseOrder.id.in_(base.with_only_columns(PurchaseOrder.id)))
            .group_by(PurchaseOrder.status)
        ).all()
    }
    open_total = db.scalar(
        select(func.coalesce(func.sum(PurchaseOrder.total), 0)).where(
            PurchaseOrder.id.in_(base.with_only_columns(PurchaseOrder.id)),
            PurchaseOrder.status == "open",
        )
    )
    stmt = base.where(PurchaseOrder.status == status) if status else base
    rows = db.scalars(
        stmt.order_by(PurchaseOrder.date.desc(), PurchaseOrder.created_at.desc()).limit(limit)
    ).all()
    return {
        "rows": [out(db, o) for o in rows],
        "open": counts.get("open", 0),
        "received": counts.get("received", 0),
        "cancelled": counts.get("cancelled", 0),
        "open_total": money(open_total or 0),
    }


def late_count(db: Session, shop_id: uuid.UUID) -> int:
    return (
        db.scalar(
            select(func.count(PurchaseOrder.id)).where(
                PurchaseOrder.shop_id == shop_id,
                PurchaseOrder.status == "open",
                PurchaseOrder.expected_date < shop_today(),
            )
        )
        or 0
    )
