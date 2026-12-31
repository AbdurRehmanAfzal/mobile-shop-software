import uuid
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.clock import today as shop_today
from app.core.errors import Conflict, Forbidden, NotFound, ValidationFailed
from app.core.permissions import Cap
from app.db.base import ZERO, utcnow
from app.modules.accessories import service as acc_stock
from app.modules.audit.service import record_audit
from app.modules.auth.models import Shop
from app.modules.devices.models import Device
from app.modules.devices.service import apply_event
from app.modules.devices.state import DeviceStatus, EventType
from app.modules.ledger import accounts as acc
from app.modules.ledger.models import CashAccount
from app.modules.ledger.service import (
    Posting,
    at_for,
    default_cash_account,
    money,
    post,
    reverse,
)
from app.modules.parties.models import Party
from app.modules.purchases.models import Purchase, PurchaseLine, PurchaseStatus
from app.modules.purchases.service import next_number
from app.modules.returns.models import ReturnDoc, ReturnKind, Settlement
from app.modules.returns.schemas import PurchaseReturnIn, SaleReturnIn
from app.modules.sales.models import Invoice, InvoiceLine, InvoiceStatus
from app.modules.sales.service import status_for


def _cash(db: Session, shop_id: uuid.UUID, cash_account_id: uuid.UUID | None) -> CashAccount:
    cash = (
        db.get(CashAccount, cash_account_id)
        if cash_account_id
        else default_cash_account(db, shop_id)
    )
    if cash is None or cash.shop_id != shop_id:
        raise NotFound(code="cash_account_not_found")
    return cash


def _replaces(db: Session, shop_id: uuid.UUID, replaces_id: uuid.UUID | None) -> uuid.UUID | None:
    """ADR-101: a new return may point at the wrong one it corrects — of this shop, and undone"""
    if replaces_id is None:
        return None
    old = db.get(ReturnDoc, replaces_id)
    if old is None or old.shop_id != shop_id:
        raise NotFound(code="return_not_found")
    if old.status != "voided":
        raise Conflict(
            code="replaces_not_undone",
            message_en="Undo the wrong return first, then enter the right one",
            message_ur="پہلے غلط واپسی ختم کریں، پھر صحیح درج کریں",
        )
    return old.id


def restock_costs(lines, kept: Decimal, amount: Decimal) -> dict:
    """ADR-215: for each returned phone, the cost it would keep "after the cut": its bill price
    (without tax) less its share of the cut, shared by price, the last line taking what rounding
    leaves. Only a phone whose cost that lowers is listed — a cost is never raised. One helper for
    the posting and the preview, so the two can never differ."""
    out: dict = {}
    if kept <= ZERO or amount <= ZERO:
        return out
    left = kept
    for n, ln in enumerate(lines):
        share = left if n == len(lines) - 1 else money(kept * ln.line_total / amount)
        left = money(left - share)
        if not ln.device_id or ln.cost is None:
            continue
        after = money(max(ZERO, ln.line_total - ln.tax_share - share))
        if after < ln.cost:
            out[ln.id] = (money(ln.cost), after)
    return out


def sale_return(
    db: Session,
    shop_id: uuid.UUID,
    user_id: uuid.UUID,
    data: SaleReturnIn,
    *,
    commit: bool = True,
) -> ReturnDoc:
    shop = db.get(Shop, shop_id)
    replaces_id = _replaces(db, shop_id, data.replaces_id)
    # ADR-102: the bill and its phones are locked for this posting, so two people cannot return
    # the same phone at the same moment — the second waits and is then told it is already back
    inv = db.get(Invoice, data.invoice_id, with_for_update=True)
    if inv is None or inv.shop_id != shop_id:
        raise NotFound(code="invoice_not_found")
    if inv.status in (InvoiceStatus.VOID, InvoiceStatus.RETURNED):
        raise Conflict(
            code="invoice_closed",
            message_en="Invoice is void or fully returned",
            message_ur="یہ بل منسوخ یا مکمل واپس ہو چکا ہے",
        )
    walk_in = inv.party_id is None
    if walk_in and data.party_id is None:
        raise ValidationFailed(
            code="return_needs_customer",
            message_en="Write the name and phone of the person returning it",
            message_ur="واپس کرنے والے کا نام اور نمبر لکھیں",
        )
    party = db.get(Party, inv.party_id or data.party_id)
    if party is None or party.shop_id != shop_id:
        raise NotFound(code="party_not_found")
    lines = [ln for ln in inv.lines if ln.id in set(data.line_ids)]
    if len(lines) != len(set(data.line_ids)):
        raise NotFound(code="invoice_line_not_found")
    for ln in lines:
        if ln.returned_at is not None:
            raise Conflict(code="line_already_returned")

    # value coming back and the state before return
    amount = sum((ln.line_total for ln in lines), ZERO)
    already_returned = inv.returned_total
    outstanding_before = money(
        inv.total - already_returned - inv.paid
    )  # >0 customer still owes on this bill
    excess_paid = money(
        max(ZERO, amount - max(ZERO, outstanding_before))
    )  # money the customer had paid for what is now returned

    settlement = data.settlement
    refund = (
        money(data.refund_amount)
        if data.refund_amount is not None
        else (excess_paid if settlement == Settlement.REFUND else ZERO)
    )
    kept = (
        money(data.kept_amount)
        if data.kept_amount is not None
        else (excess_paid if settlement == Settlement.INCOME else ZERO)
    )
    # refund may go together with a cut the shop keeps (e.g. 100,000 back: 90,000 handed, 10,000 kept)
    if settlement == Settlement.CREDIT and (refund > ZERO or kept > ZERO):
        raise ValidationFailed(code="settlement_mismatch")
    # owner 2026-11-10 (ADR-057): the shop's return rules may give back less than the bill price
    # (a cut). The cut may be larger than what the customer had paid for it; then nothing is
    # handed back and the rest of the old udhaar stays due (credit 25,000 on 30,000 owed: 5,000).
    if kept > amount:
        raise ValidationFailed(
            code="cut_exceeds_value",
            message_en=f"The cut cannot be more than the returned value {amount}",
            message_ur=f"کٹوتی واپس شدہ مالیت {amount} سے زیادہ نہیں ہو سکتی",
        )
    if refund > max(ZERO, money(excess_paid - kept)):
        raise ValidationFailed(
            code="exceeds_excess",
            message_en=f"Customer only has {max(ZERO, money(excess_paid - kept))} to get back",
            message_ur=f"گاہک کو صرف {max(ZERO, money(excess_paid - kept))} واپس مل سکتے ہیں",
        )
    if walk_in and (kept > excess_paid or refund + kept != excess_paid):
        # a walk-in has no khata to hold the rest, so the whole amount is settled now
        raise ValidationFailed(
            code="walk_in_settle_all",
            message_en=f"Hand back and cut must add up to {excess_paid}",
            message_ur=f"واپس دی گئی اور کاٹی گئی رقم مل کر {excess_paid} ہونی چاہیے",
        )
    cash = _cash(db, shop_id, data.cash_account_id) if refund > ZERO else None
    lowered = restock_costs(lines, kept, amount) if data.restock == "after_cut" else {}

    doc = ReturnDoc(
        shop_id=shop_id,
        no=next_number(db, shop, "RET", "next_return_no"),
        kind=ReturnKind.SALE,
        document_id=inv.id,
        document_no=inv.no,
        party_id=party.id,
        date=data.date or shop_today(),
        amount=amount,
        settlement=settlement,
        refund_amount=refund,
        kept_amount=kept,
        cash_account_id=cash.id if cash else None,
        reason=data.reason,
        reason_code=data.reason_code,
        item_condition=data.item_condition,
        replaces_id=replaces_id,
        lines=[
            {
                "invoice_line_id": str(ln.id),
                "device_id": str(ln.device_id) if ln.device_id else None,
                "description": ln.description,
                "line_total": str(ln.line_total),
                # ADR-215: the phone's cost before and after, when the shop kept the lower one
                **(
                    {"cost": str(lowered[ln.id][0]), "cost_after": str(lowered[ln.id][1])}
                    if ln.id in lowered
                    else {}
                ),
            }
            for ln in lines
        ],
        created_by=user_id,
    )
    db.add(doc)
    db.flush()

    posting = Posting(
        document_type="sale_return", document_id=doc.id, memo=f"{doc.no} return of {inv.no}"
    )
    posting.at = posting.at or at_for(doc.date)
    P = acc.party_account(party.id)
    for ln in lines:
        net_sales = money(ln.line_total - ln.tax_share)
        if net_sales > ZERO:
            posting.debit(
                acc.SysAccount.SALES, net_sales, memo=ln.description or (ln.device_id and "device")
            )
        if ln.tax_share > ZERO:
            posting.debit(acc.SysAccount.TAX_PAYABLE, ln.tax_share)
        if ln.cost > ZERO:
            # a phone or a stock item goes back into stock; a typed item goes back to the owner's goods
            back = (
                acc.SysAccount.INVENTORY
                if ln.device_id or ln.accessory_id
                else acc.SysAccount.EQUITY
            )
            posting.debit(back, ln.cost, device_id=ln.device_id).credit(
                acc.SysAccount.COGS, ln.cost, device_id=ln.device_id
            )
        if ln.id in lowered:
            # ADR-215: back at its cost, then lowered to what came back less the cut — the drop
            # is a cost of this return, in the same group, so undoing the return undoes it too
            drop = money(lowered[ln.id][0] - lowered[ln.id][1])
            posting.debit(
                acc.SysAccount.COGS, drop, device_id=ln.device_id, memo=f"Cost lowered {doc.no}"
            ).credit(acc.SysAccount.INVENTORY, drop, device_id=ln.device_id)
        ln.returned_at = utcnow()
    if amount > ZERO:
        posting.credit(P, amount)
    if refund > ZERO:
        posting.debit(P, refund).credit(acc.cash_account(cash.id), refund, memo=f"Refund {doc.no}")
    if kept > ZERO:
        posting.debit(P, kept).credit(
            acc.SysAccount.OTHER_INCOME, kept, memo=f"Kept on return {doc.no}"
        )
    group = post(db, shop_id, user_id, posting)
    doc.ledger_group_id = group.id

    for ln in lines:
        if ln.accessory_id:
            a = acc_stock.get_accessory(db, shop_id, ln.accessory_id)
            acc_stock.move(
                db,
                shop_id,
                user_id,
                a,
                ln.qty,
                "return",
                money(ln.cost / ln.qty) if ln.qty else None,
                document_type="sale_return",
                document_id=doc.id,
                note=doc.no,
            )
        if ln.device_id:
            device = db.get(Device, ln.device_id, with_for_update=True)
            if device.status != DeviceStatus.SOLD or device.current_party_id != inv.party_id:
                raise Conflict(
                    code="device_changed",
                    message_en=f"Device {device.imei1} is no longer with this customer",
                    message_ur=f"موبائل {device.imei1} اب اس گاہک کے پاس نہیں",
                )
            apply_event(
                db,
                shop_id,
                user_id,
                device,
                EventType.SALE_RETURNED,
                at=posting.at,
                party_id=party.id,
                amount=ln.line_total,
                ledger_group_id=group.id,
                document_type="sale_return",
                document_id=doc.id,
                data={
                    "return_no": doc.no,
                    "settlement": settlement,
                    "refund": str(refund),
                    "kept": str(kept),
                    "reason": data.reason,
                    "reason_code": data.reason_code,
                    **(
                        {
                            "cost_before": str(lowered[ln.id][0]),
                            "cost_after": str(lowered[ln.id][1]),
                        }
                        if ln.id in lowered
                        else {}
                    ),
                },
            )
            if ln.id in lowered:
                device.cost_price = lowered[ln.id][1]
            for a in device.accessories:
                if a.given_at_sale:
                    a.given_at_sale = None
                if a.pending_from == "shop":
                    a.pending_from = "none"
                    a.promised_to_customer_at = None
            if data.item_condition == "damaged":
                # ADR-101: it came back damaged — in the shop at its cost, but marked Faulty so
                # it is never sold as a sound phone by mistake (no money moves on this event)
                apply_event(
                    db,
                    shop_id,
                    user_id,
                    device,
                    EventType.MARKED_FAULTY,
                    at=posting.at,
                    document_type="sale_return",
                    document_id=doc.id,
                    data={"return_no": doc.no, "faults": [data.reason] if data.reason else []},
                )

    inv.returned_total = money(already_returned + amount)
    if all(ln.returned_at is not None for ln in inv.lines):
        inv.status = InvoiceStatus.RETURNED
    else:
        inv.status = status_for(money(inv.total - inv.returned_total), inv.paid)
    record_audit(
        db,
        shop_id=shop_id,
        user_id=user_id,
        entity="invoice",
        entity_id=inv.id,
        action="return",
        after={
            "return_no": doc.no,
            "amount": str(amount),
            "settlement": settlement,
            "refund": str(refund),
            "kept": str(kept),
        },
    )
    if commit:
        db.commit()
    else:
        db.flush()
    return doc


def purchase_return(
    db: Session,
    shop_id: uuid.UUID,
    user_id: uuid.UUID,
    data: PurchaseReturnIn,
    *,
    commit: bool = True,
) -> ReturnDoc:
    shop = db.get(Shop, shop_id)
    replaces_id = _replaces(db, shop_id, data.replaces_id)
    pur = db.get(Purchase, data.purchase_id, with_for_update=True)  # ADR-102: locked, as above
    if pur is None or pur.shop_id != shop_id:
        raise NotFound(code="purchase_not_found")
    if pur.status != PurchaseStatus.POSTED:
        raise Conflict(code="purchase_closed")
    party = db.get(Party, pur.party_id)
    lines = [ln for ln in pur.lines if ln.id in set(data.line_ids)]
    if len(lines) != len(set(data.line_ids)):
        raise NotFound(code="purchase_line_not_found")
    for ln in lines:
        if ln.returned_at is not None:
            raise Conflict(code="line_already_returned")
        if ln.device_id:
            device = db.get(Device, ln.device_id, with_for_update=True)
            if device.status not in (DeviceStatus.IN_STOCK, DeviceStatus.FAULTY):
                raise Conflict(
                    code="device_changed",
                    message_en=f"Device {device.imei1} is {device.status}",
                    message_ur=f"موبائل {device.imei1} اسٹاک میں نہیں",
                )
    amount = sum((ln.net_cost for ln in lines), ZERO)
    refund = money(data.refund_amount)
    # owner 2026-11-15 (ADR-081): the seller may take it back for less (a cut, the shop's loss);
    # what the seller then owes back is the value less the cut, set against what the shop still owed
    cut = money(data.cut_amount)
    if cut > amount:
        raise ValidationFailed(
            code="cut_exceeds_value",
            message_en=f"The cut cannot be more than the returned value {amount}",
            message_ur=f"کٹوتی واپس شدہ مالیت {amount} سے زیادہ نہیں ہو سکتی",
        )
    if refund > amount - cut:
        raise ValidationFailed(code="refund_exceeds_return")
    cash = _cash(db, shop_id, data.cash_account_id) if refund > ZERO else None

    doc = ReturnDoc(
        shop_id=shop_id,
        no=next_number(db, shop, "RET", "next_return_no"),
        kind=ReturnKind.PURCHASE,
        document_id=pur.id,
        document_no=pur.no,
        party_id=party.id,
        date=data.date or shop_today(),
        amount=amount,
        settlement=Settlement.REFUND if refund > ZERO else Settlement.CREDIT,
        refund_amount=refund,
        kept_amount=cut,
        cash_account_id=cash.id if cash else None,
        reason=data.reason,
        reason_code=data.reason_code,
        replaces_id=replaces_id,
        lines=[
            {
                "purchase_line_id": str(ln.id),
                "device_id": str(ln.device_id) if ln.device_id else None,
                "description": ln.description,
                "net_cost": str(ln.net_cost),
            }
            for ln in lines
        ],
        created_by=user_id,
    )
    db.add(doc)
    db.flush()

    posting = Posting(
        document_type="purchase_return", document_id=doc.id, memo=f"{doc.no} return of {pur.no}"
    )
    posting.at = posting.at or at_for(doc.date)
    P = acc.party_account(party.id)
    if amount - cut > ZERO:
        posting.debit(P, amount - cut)
    if cut > ZERO:  # a cost of trading: reaches the profit report
        posting.debit(acc.SysAccount.COGS, cut, memo=f"Cut on return {doc.no}")
    for ln in lines:
        if ln.accessory_id:
            a = acc_stock.get_accessory(db, shop_id, ln.accessory_id)
            mv = acc_stock.move(
                db,
                shop_id,
                user_id,
                a,
                -ln.qty,
                "return",
                document_type="purchase_return",
                document_id=doc.id,
                note=doc.no,
            )
            stock_value = getattr(mv, "cost_total", None) or money(mv.unit_cost * ln.qty)
            if stock_value > ZERO:
                posting.credit(acc.SysAccount.INVENTORY, stock_value, memo=ln.description)
            diff = money(ln.net_cost - stock_value)
            if diff > ZERO:
                posting.credit(
                    acc.SysAccount.COGS, diff, memo=f"{ln.description} returned above cost"
                )
            elif diff < ZERO:
                posting.debit(
                    acc.SysAccount.COGS, -diff, memo=f"{ln.description} returned below cost"
                )
        elif ln.net_cost > ZERO:
            posting.credit(
                acc.SysAccount.INVENTORY if ln.device_id else acc.OTHER_PURCHASES,
                ln.net_cost,
                device_id=ln.device_id,
                memo=ln.description,
            )
        if ln.device_id:
            # owner 2026-11-25: what was spent on the unit after its purchase (a repair, a part —
            # `devices/expenses.py`) is not refunded by the seller: it leaves stock as a cost, so
            # nothing of the unit stays in stock once it is gone (ADR-048)
            unit = db.get(Device, ln.device_id)
            added = money((unit.cost_price or ZERO) - ln.net_cost) if unit else ZERO
            if added > ZERO:
                posting.credit(
                    acc.SysAccount.INVENTORY,
                    added,
                    device_id=ln.device_id,
                    memo=f"{ln.description} added cost",
                ).debit(acc.SysAccount.COGS, added, memo=f"{ln.description} added cost written off")
        ln.returned_at = utcnow()
    if refund > ZERO:
        posting.debit(acc.cash_account(cash.id), refund, memo=f"Refund {doc.no}").credit(P, refund)
    group = post(db, shop_id, user_id, posting)
    doc.ledger_group_id = group.id

    for ln in lines:
        if ln.device_id:
            device = db.get(Device, ln.device_id)
            apply_event(
                db,
                shop_id,
                user_id,
                device,
                EventType.RETURNED_TO_SUPPLIER,
                at=posting.at,
                party_id=party.id,
                amount=ln.net_cost,
                ledger_group_id=group.id,
                document_type="purchase_return",
                document_id=doc.id,
                data={"return_no": doc.no, "reason": data.reason, "reason_code": data.reason_code},
            )
    pur.returned_total = money(pur.returned_total + amount)
    record_audit(
        db,
        shop_id=shop_id,
        user_id=user_id,
        entity="purchase",
        entity_id=pur.id,
        action="return",
        after={"return_no": doc.no, "amount": str(amount), "refund": str(refund), "cut": str(cut)},
    )
    if commit:
        db.commit()
    else:
        db.flush()
    return doc


def get_return(db: Session, shop_id: uuid.UUID, return_id: uuid.UUID) -> ReturnDoc:
    r = db.get(ReturnDoc, return_id)
    if r is None or r.shop_id != shop_id:
        raise NotFound(code="return_not_found")
    return r


def list_returns(db: Session, shop_id: uuid.UUID, *, kind, party_id, limit) -> list[ReturnDoc]:
    stmt = select(ReturnDoc).where(ReturnDoc.shop_id == shop_id)
    if kind:
        stmt = stmt.where(ReturnDoc.kind == kind)
    if party_id:
        stmt = stmt.where(ReturnDoc.party_id == party_id)
    return list(db.scalars(stmt.order_by(ReturnDoc.created_at.desc()).limit(limit)).all())


def to_out(db: Session, r: ReturnDoc) -> dict:
    party = db.get(Party, r.party_id)
    return {
        **{c.name: getattr(r, c.name) for c in ReturnDoc.__table__.columns},
        "party_name": party.name if party else None,
        "party_balance_after": party.balance if party else None,
        # ADR-101: the wrong return this one corrects, and the one that corrected this
        "replaces_no": db.scalar(select(ReturnDoc.no).where(ReturnDoc.id == r.replaces_id))
        if r.replaces_id
        else None,
        "replaced_by_no": db.scalar(
            select(ReturnDoc.no).where(
                ReturnDoc.shop_id == r.shop_id, ReturnDoc.replaces_id == r.id
            )
        ),
    }


__all__ = [
    "Decimal",
    "InvoiceLine",
    "PurchaseLine",
    "get_return",
    "list_returns",
    "purchase_return",
    "sale_return",
    "to_out",
]


# ---- undo a return (owner 2026-11-15, ADR-090) ---------------------------------------------------


def _last_money_event(d: Device):
    from app.modules.devices.state import MONEY_EVENTS

    evs = [e for e in d.events if e.type in MONEY_EVENTS]
    return max(evs, key=lambda e: e.seq) if evs else None


def void_return(
    db: Session,
    shop_id: uuid.UUID,
    ctx,
    return_id: uuid.UUID,
    reason: str,
    *,
    commit: bool = True,
) -> ReturnDoc:
    """A return entered by mistake is undone: everything it did is put back — a customer's phone
    goes back to the customer as sold (the bill as it was), a phone returned to the dealer comes
    back into stock (the purchase as it was), the money handed back and the khata are reversed.
    Refused once a phone has moved on since the return (sold again, sent somewhere). The return
    stays in the list as Deleted, with who, when and why."""
    if not ctx.can(Cap.VOID):
        raise Forbidden()
    doc = get_return(db, shop_id, return_id)
    if doc.status == "voided":
        raise Conflict(
            code="already_voided",
            message_en="This return is already deleted",
            message_ur="یہ واپسی پہلے ہی ڈیلیٹ ہو چکی ہے",
        )
    sale = doc.kind == ReturnKind.SALE
    back_type = EventType.SALE_RETURNED if sale else EventType.RETURNED_TO_SUPPLIER
    devices = []
    for ln in doc.lines:
        if ln.get("device_id"):
            d = db.get(Device, uuid.UUID(ln["device_id"]), with_for_update=True)
            last = _last_money_event(d)
            # ADR-101: a phone that came back damaged sits in Faulty; its return can still be undone
            ok_status = (
                d.status in (DeviceStatus.IN_STOCK, DeviceStatus.FAULTY)
                if sale
                else d.status == DeviceStatus.RETURNED_TO_SUPPLIER
            )
            if (
                not ok_status
                or last is None
                or last.type != back_type
                or last.document_id != doc.id
            ):
                raise Conflict(
                    code="device_changed",
                    message_en=f"Device {d.imei1} has moved since this return; it cannot be undone",
                    message_ur=f"موبائل {d.imei1} اس واپسی کے بعد آگے جا چکا ہے؛ واپسی ختم نہیں ہو سکتی",
                )
            devices.append((d, ln))
    try:
        if doc.ledger_group_id:
            reverse(db, shop_id, ctx.id, doc.ledger_group_id, f"Undo {doc.no}: {reason}")
        if sale:
            inv = db.get(Invoice, doc.document_id)
            ids = {ln["invoice_line_id"] for ln in doc.lines}
            for il in inv.lines:
                if str(il.id) in ids:
                    il.returned_at = None
                    if il.accessory_id:
                        a = acc_stock.get_accessory(db, shop_id, il.accessory_id)
                        acc_stock.move(
                            db,
                            shop_id,
                            ctx.id,
                            a,
                            -il.qty,
                            "void",
                            document_type="sale_return_void",
                            document_id=doc.id,
                            note=doc.no,
                        )
            for d, ln in devices:
                if ln.get("cost_after"):
                    d.cost_price = money(ln["cost"])  # ADR-215: the cost it had before the return
                apply_event(
                    db,
                    shop_id,
                    ctx.id,
                    d,
                    EventType.SOLD,
                    party_id=inv.party_id,
                    amount=money(ln.get("line_total") or 0),
                    document_type="sale_return_void",
                    document_id=doc.id,
                    data={"return_no": doc.no, "undone": True, "reason": reason},
                )
            inv.returned_total = money(inv.returned_total - doc.amount)
            inv.status = status_for(money(inv.total - inv.returned_total), inv.paid)
            entity, entity_id = "invoice", inv.id
        else:
            from app.modules.accessories.models import AccessoryMovement

            pur = db.get(Purchase, doc.document_id)
            ids = {ln["purchase_line_id"] for ln in doc.lines}
            for pl in pur.lines:
                if str(pl.id) in ids:
                    pl.returned_at = None
                    if pl.accessory_id:
                        mv = db.scalar(
                            select(AccessoryMovement).where(
                                AccessoryMovement.document_id == doc.id,
                                AccessoryMovement.accessory_id == pl.accessory_id,
                            )
                        )
                        a = acc_stock.get_accessory(db, shop_id, pl.accessory_id)
                        acc_stock.move(
                            db,
                            shop_id,
                            ctx.id,
                            a,
                            pl.qty,
                            "void",
                            mv.unit_cost if mv else None,
                            document_type="purchase_return_void",
                            document_id=doc.id,
                            note=doc.no,
                        )
            for d, ln in devices:
                apply_event(
                    db,
                    shop_id,
                    ctx.id,
                    d,
                    EventType.PURCHASED,
                    party_id=pur.party_id,
                    amount=money(ln.get("net_cost") or 0),
                    document_type="purchase_return_void",
                    document_id=doc.id,
                    data={"return_no": doc.no, "undone": True, "reason": reason},
                )
            pur.returned_total = money(pur.returned_total - doc.amount)
            entity, entity_id = "purchase", pur.id
        doc.status = "voided"
        doc.void_reason = reason
        doc.voided_by = ctx.id
        doc.voided_at = utcnow()
        record_audit(
            db,
            shop_id=shop_id,
            user_id=ctx.id,
            entity=entity,
            entity_id=entity_id,
            action="return_void",
            after={"return_no": doc.no, "reason": reason},
        )
        if commit:
            db.commit()
        else:
            db.flush()
    except Exception:
        db.rollback()
        raise
    return doc


# ---- correct a return (owner 2026-11-17, ADR-101) ------------------------------------------------


def edit_details(db: Session, shop_id: uuid.UUID, ctx, return_id: uuid.UUID, data) -> ReturnDoc:
    """The reason or the note was wrong: corrected in place. No money, stock or khata moves."""
    if not ctx.can(Cap.VOID):
        raise Forbidden()
    doc = get_return(db, shop_id, return_id)
    if doc.status == "voided":
        raise Conflict(
            code="already_voided",
            message_en="This return is already deleted",
            message_ur="یہ واپسی پہلے ہی ڈیلیٹ ہو چکی ہے",
        )
    before = {"reason": doc.reason, "reason_code": doc.reason_code}
    sent = data.model_dump(exclude_unset=True)
    if "reason" in sent:
        doc.reason = (data.reason or "").strip() or None
    if "reason_code" in sent:
        doc.reason_code = data.reason_code
    record_audit(
        db,
        shop_id=shop_id,
        user_id=ctx.id,
        entity="return",
        entity_id=doc.id,
        action="edit",
        before=before,
        after={"reason": doc.reason, "reason_code": doc.reason_code},
    )
    db.commit()
    return doc


def replace_return(db: Session, shop_id: uuid.UUID, ctx, return_id: uuid.UUID, data) -> ReturnDoc:
    """A return with the wrong amount, phone, person or type is corrected in one step: the old
    one is undone (kept as Deleted, with the reason) and the right one entered, pointing back
    at it. Both happen or neither: one database transaction. Refused when the old one can no
    longer be undone (its phone has moved on) or the new one is not valid."""
    if not ctx.can(Cap.VOID):
        raise Forbidden()
    if (data.sale is None) == (data.purchase is None):
        raise ValidationFailed(
            code="replace_one_kind",
            message_en="Give the corrected return: a customer's return or a return to the seller",
            message_ur="درست واپسی دیں: گاہک کی واپسی یا بیچنے والے کو واپسی",
        )
    try:
        old = void_return(db, shop_id, ctx, return_id, data.reason, commit=False)
        if data.sale is not None:
            new = sale_return(
                db,
                shop_id,
                ctx.id,
                data.sale.model_copy(update={"replaces_id": old.id}),
                commit=False,
            )
        else:
            new = purchase_return(
                db,
                shop_id,
                ctx.id,
                data.purchase.model_copy(update={"replaces_id": old.id}),
                commit=False,
            )
        db.commit()
    except Exception:
        db.rollback()
        raise
    return new
