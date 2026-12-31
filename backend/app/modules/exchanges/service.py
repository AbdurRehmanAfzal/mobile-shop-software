"""Exchange = trade-in purchase (credit to the customer) + sale (debit), one DB transaction.

Balance arithmetic (docs/01 S5): new balance = previous balance + new price − trade-in value − paid now (+ refund paid out).

Owner 2026-11-10 (ADR-057): the trade-in value is put against the new bill (and the trade-in bill
marked paid by it) without moving money, so each bill shows only what is really still open: the
new bill "Customer se lena", the trade-in bill "Customer ko dena". The shop may pay back all, part
or none of what it owes; the rest stays in the khata. The old phone's sale bill is linked.
"""

import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.clock import today as shop_today
from app.core.errors import NotFound, ValidationFailed
from app.db.base import ZERO
from app.modules.audit.service import record_audit
from app.modules.auth.models import Shop
from app.modules.exchanges.models import Exchange
from app.modules.exchanges.schemas import ExchangeCreate
from app.modules.ledger import accounts as acc
from app.modules.ledger.service import Posting, money, post
from app.modules.parties.models import Party
from app.modules.purchases.models import Purchase, PurchaseKind
from app.modules.purchases.schemas import PurchaseCreate
from app.modules.purchases.service import create_purchase, next_number
from app.modules.sales.models import Invoice
from app.modules.sales.schemas import SaleCreate
from app.modules.sales.service import create_sale, status_for


def create_exchange(db: Session, shop_id: uuid.UUID, ctx, data: ExchangeCreate) -> Exchange:
    shop = db.get(Shop, shop_id)
    party = db.get(Party, data.party_id)
    if party is None or party.shop_id != shop_id:
        raise NotFound(code="party_not_found")
    if not data.devices and not data.misc:
        raise ValidationFailed(
            code="exchange_needs_new_item",
            message_en="Pick the new device",
            message_ur="نیا موبائل منتخب کریں",
        )
    if not data.trade_in and not data.take_back:
        raise ValidationFailed(
            code="exchange_needs_old_phone",
            message_en="Add the phone the customer gives",
            message_ur="گاہک جو موبائل دے رہا ہے وہ شامل کریں",
        )
    previous = money(party.balance)
    try:
        purchase = (
            create_purchase(
                db,
                shop_id,
                ctx.id,
                PurchaseCreate(
                    kind=PurchaseKind.TRADE_IN,
                    party_id=party.id,
                    devices=data.trade_in,
                    paid=0,
                    notes=data.notes,
                ),
                commit=False,
            )
            if data.trade_in
            else None
        )
        invoice = create_sale(
            db,
            shop_id,
            ctx,
            SaleCreate(
                party_id=party.id,
                devices=data.devices,
                misc=data.misc,
                discount=data.discount,
                paid=data.paid,
                cash_account_id=data.cash_account_id,
                payment=data.payment if money(data.paid) > ZERO else None,
                override_reason=data.override_reason,
                notes=data.notes,
            ),
            commit=False,
        )
        # ADR-213: the shop's own phones come back as returns first; what each frees pays the new bill
        refund = money(data.refund)
        returns, refund_left = _take_back(db, shop_id, ctx, party, invoice, data, refund)
        # the trade-in value goes against the new bill; what is left of it the shop owes
        trade_in = money(purchase.total) if purchase else ZERO
        applied = min(trade_in, money(invoice.total - invoice.paid))
        shop_owes = money(trade_in - applied)
        refund = refund_left
        if refund > shop_owes:
            raise ValidationFailed(
                code="refund_exceeds",
                message_en=f"The shop owes the customer only {shop_owes} on this exchange",
                message_ur=f"اس ایکسچینج پر دکان کو گاہک کو صرف {shop_owes} دینے ہیں",
            )
        if applied > ZERO:
            invoice.paid = money(invoice.paid + applied)
            invoice.status = status_for(invoice.total, invoice.paid)
        if purchase is not None:
            purchase.paid = money(purchase.paid + applied + refund)
        if refund > ZERO:
            from app.modules.paymode import service as paymode

            cash = paymode.account_for(db, shop_id, data.payment, data.cash_account_id)
            p = Posting(
                document_type="exchange_refund",
                document_id=invoice.id,
                memo=f"Exchange refund {party.name}",
            )
            p.debit(acc.party_account(party.id), refund).credit(
                acc.cash_account(cash.id), refund, memo="Exchange refund"
            )
            post(db, shop_id, ctx.id, p)
            paymode.save(
                db,
                shop_id,
                "exchange_refund",
                purchase.id if purchase else invoice.id,
                data.payment,
                refund,
            )
        db.flush()
        ex = Exchange(
            shop_id=shop_id,
            no=next_number(db, shop, "EXC", "next_exchange_no"),
            party_id=party.id,
            date=shop_today(),
            purchase_id=purchase.id if purchase else None,
            invoice_id=invoice.id,
            trade_in_value=trade_in,
            new_total=invoice.total,
            previous_balance=previous,
            paid=money(data.paid),
            new_balance=money(party.balance),
            original_invoice_id=(_sold_on(db, purchase, party.id) if purchase else None)
            or (data.take_back[0].invoice_id if data.take_back else None),
            trade_in_applied=applied,
            refund=money(data.refund),
            return_ids=[str(r.id) for r in returns] or None,
            notes=data.notes,
            created_by=ctx.id,
        )
        db.add(ex)
        db.flush()
        record_audit(
            db,
            shop_id=shop_id,
            user_id=ctx.id,
            entity="exchange",
            entity_id=ex.id,
            action="create",
            after={
                "purchase": purchase.no if purchase else None,
                "returns": [r.no for r in returns],
                "invoice": invoice.no,
                "trade_in": str(ex.trade_in_value),
                "new_total": str(ex.new_total),
            },
        )
        db.commit()
    except Exception:
        db.rollback()
        raise
    return ex


def _take_back(db: Session, shop_id: uuid.UUID, ctx, party: Party, invoice, data, refund):
    """ADR-213 (owner 2026-12-30): the customer hands in a phone this shop sold him. It is not
    bought again: it is a return of its bill line (ADR-101 — the sale's profit undone, back in
    stock at its cost) less the shop's cut (income). What the return frees on the old bill — paid
    for it, less the cut, less anything still owed on that bill — pays the new bill first
    (ADR-209's move, no money moves); only what is still left may be handed back now. Returns the
    returns made and the part of `refund` not yet handed back."""
    from app.modules.payments.service import _move, _return_credits
    from app.modules.returns.models import Settlement
    from app.modules.returns.schemas import SaleReturnIn
    from app.modules.returns.service import sale_return

    groups: dict = {}
    for t in data.take_back:
        groups.setdefault(t.invoice_id, []).append(t)
    out = []
    left = refund
    for inv_id, items in groups.items():
        old = db.get(Invoice, inv_id)
        if old is None or old.shop_id != shop_id:
            raise NotFound(code="invoice_not_found")
        if old.party_id != party.id:
            raise ValidationFailed(
                code="take_back_other_customer",
                message_en="That phone was sold to someone else: add it as a phone not from this shop",
                message_ur="یہ موبائل کسی اور کو بیچا گیا تھا: اسے دکان کے باہر کا موبائل بنا کر شامل کریں",
            )
        ids = [t.line_id for t in items]
        cut = money(sum((t.cut for t in items), ZERO))
        amount = money(sum((ln.line_total for ln in old.lines if ln.id in ids), ZERO))
        owed = max(ZERO, money(old.total - old.returned_total - old.paid))
        free_after = max(ZERO, money(max(ZERO, amount - owed) - cut))
        due_new = max(ZERO, money(invoice.total - invoice.paid))
        give = min(left, max(ZERO, money(free_after - due_new)))
        settle = (
            Settlement.REFUND
            if give > ZERO
            else Settlement.INCOME
            if cut > ZERO
            else Settlement.CREDIT
        )
        ret = sale_return(
            db,
            shop_id,
            ctx.id,
            SaleReturnIn(
                invoice_id=old.id,
                line_ids=ids,
                settlement=settle,
                refund_amount=give if settle != Settlement.CREDIT else None,
                kept_amount=cut if settle != Settlement.CREDIT else None,
                cash_account_id=data.cash_account_id,
                reason_code="another_phone",
                reason=data.notes or None,
                restock="after_cut" if any(t.restock == "after_cut" for t in items) else "old",
            ),
            commit=False,
        )
        left = money(left - give)
        free = next((f for b, f in _return_credits(db, shop_id, party.id) if b.id == old.id), ZERO)
        take = min(free, max(ZERO, money(invoice.total - invoice.paid)))
        if take > ZERO:
            _move(old, invoice, take, ctx.id)
        out.append(ret)
    return out, left


def _sold_on(db: Session, purchase: Purchase, party_id: uuid.UUID) -> uuid.UUID | None:
    """the bill this shop sold the traded-in phone on to this customer, if it did"""
    from app.modules.devices.models import DeviceEvent
    from app.modules.devices.state import EventType

    for ln in purchase.lines:
        if not ln.device_id:
            continue
        ev = db.scalar(
            select(DeviceEvent)
            .where(
                DeviceEvent.device_id == ln.device_id,
                DeviceEvent.type == EventType.SOLD,
                DeviceEvent.party_id == party_id,
                DeviceEvent.document_type == "invoice",
            )
            .order_by(DeviceEvent.seq.desc())
        )
        if ev is not None:
            return ev.document_id
    return None


def get_exchange(db: Session, shop_id: uuid.UUID, exchange_id: uuid.UUID) -> Exchange:
    ex = db.get(Exchange, exchange_id)
    if ex is None or ex.shop_id != shop_id:
        raise NotFound(code="exchange_not_found")
    return ex


def list_exchanges(db: Session, shop_id: uuid.UUID, limit: int) -> list[Exchange]:
    return list(
        db.scalars(
            select(Exchange)
            .where(Exchange.shop_id == shop_id)
            .order_by(Exchange.created_at.desc())
            .limit(limit)
        ).all()
    )


def to_out(db: Session, ex: Exchange) -> dict:
    party = db.get(Party, ex.party_id)
    pur = db.get(Purchase, ex.purchase_id) if ex.purchase_id else None
    inv = db.get(Invoice, ex.invoice_id)
    orig = db.get(Invoice, ex.original_invoice_id) if ex.original_invoice_id else None
    return {
        **{c.name: getattr(ex, c.name) for c in Exchange.__table__.columns},
        "returns": _returns_of(db, ex),
        "party_name": party.name if party else None,
        "purchase_no": pur.no if pur else None,
        "invoice_no": inv.no if inv else None,
        "original_invoice_no": orig.no if orig else None,
        "deleted": bool(inv and inv.status == "void"),
    }


def _returns_of(db: Session, ex: Exchange) -> list[dict]:
    from app.modules.returns.models import ReturnDoc

    out = []
    for rid in ex.return_ids or []:
        r = db.get(ReturnDoc, uuid.UUID(rid))
        if r is not None:
            out.append(
                {
                    "id": str(r.id),
                    "no": r.no,
                    "invoice_id": str(r.document_id),
                    "invoice_no": r.document_no,
                    "amount": str(r.amount),
                    "cut": str(r.kept_amount),
                    "refund": str(r.refund_amount),
                    "voided": r.status == "voided",
                }
            )
    return out


def void_exchange(
    db: Session, shop_id: uuid.UUID, ctx, exchange_id: uuid.UUID, reason: str
) -> Exchange:
    """Delete an exchange entered by mistake (owner 2026-11-15, ADR-090): both halves together —
    the new phone's sale is cancelled (it comes back into stock), the old phone's purchase is
    cancelled (it leaves stock, back to the customer), the refund paid out is reversed, and the khata
    is as it was before. Refused when either phone has moved on since, or money was received
    against the new bill later. Nothing is removed: both bills show as Deleted."""
    from app.core.errors import Conflict, Forbidden
    from app.core.permissions import Cap
    from app.modules.ledger.models import LedgerGroup
    from app.modules.ledger.service import reverse
    from app.modules.purchases.service import void_purchase
    from app.modules.sales.models import Invoice, InvoiceStatus
    from app.modules.sales.service import void_invoice

    if not ctx.can(Cap.VOID):
        raise Forbidden()
    ex = get_exchange(db, shop_id, exchange_id)
    inv = db.get(Invoice, ex.invoice_id)
    pur = db.get(Purchase, ex.purchase_id) if ex.purchase_id else None
    if inv.status == InvoiceStatus.VOID:
        raise Conflict(
            code="already_voided",
            message_en="This exchange is already deleted",
            message_ur="یہ تبادلہ پہلے ہی ڈیلیٹ ہو چکا ہے",
        )
    try:
        if inv.moved_in:  # ADR-213: what the taken-back phones freed goes back onto their bills
            from app.modules.payments.service import undo_moves

            undo_moves(db, shop_id, ctx.id, inv.id, commit=False)
        void_invoice(db, shop_id, ctx, inv.id, reason, commit=False, own_exchange=True)
        if pur is not None:
            void_purchase(db, shop_id, ctx, pur.id, reason, commit=False, own_exchange=True)
        if ex.return_ids:  # the shop's own phones go back to the customer, the returns undone
            from app.modules.returns.service import void_return

            for rid in reversed(ex.return_ids):
                void_return(
                    db,
                    shop_id,
                    ctx,
                    uuid.UUID(rid),
                    f"Delete exchange {ex.no}: {reason}",
                    commit=False,
                )
        for g in db.scalars(
            select(LedgerGroup).where(
                LedgerGroup.shop_id == shop_id,
                LedgerGroup.document_type == "exchange_refund",
                LedgerGroup.document_id == inv.id,
                LedgerGroup.reversed_by_group_id.is_(None),
            )
        ).all():
            reverse(db, shop_id, ctx.id, g.id, f"Delete exchange {ex.no}: {reason}")
        record_audit(
            db,
            shop_id=shop_id,
            user_id=ctx.id,
            entity="exchange",
            entity_id=ex.id,
            action="void",
            after={"reason": reason, "invoice": inv.no, "purchase": pur.no if pur else None},
        )
        db.commit()
    except Exception:
        db.rollback()
        raise
    return ex
