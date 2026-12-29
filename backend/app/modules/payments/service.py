import datetime as dt
import uuid
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.clock import today as shop_today
from app.core.errors import Conflict, Forbidden, NotFound, ValidationFailed
from app.core.permissions import Cap
from app.db.base import ZERO, utcnow
from app.modules.audit.service import record_audit
from app.modules.auth.models import Shop
from app.modules.ledger import accounts as acc
from app.modules.ledger.service import Posting, at_for, money, post, reverse
from app.modules.notifications import service as notify
from app.modules.parties.models import Party
from app.modules.payments.models import Payment, PaymentDirection, PaymentPurpose
from app.modules.payments.schemas import PaymentCreate
from app.modules.paymode import service as paymode
from app.modules.purchases.models import Purchase, PurchaseStatus
from app.modules.purchases.service import next_number
from app.modules.repairs.models import RepairJob, RepairStatus
from app.modules.sales.models import Invoice, InvoiceStatus
from app.modules.sales.service import status_for


def _open_documents(db: Session, shop_id: uuid.UUID, party_id: uuid.UUID, direction: str) -> list:
    if direction == PaymentDirection.IN:
        rows = db.scalars(
            select(Invoice)
            .where(
                Invoice.shop_id == shop_id,
                Invoice.party_id == party_id,
                Invoice.status.in_([InvoiceStatus.OPEN, InvoiceStatus.PARTIALLY_PAID]),
            )
            .order_by(Invoice.date, Invoice.created_at)
        ).all()
    else:
        rows = db.scalars(
            select(Purchase)
            .where(
                Purchase.shop_id == shop_id,
                Purchase.party_id == party_id,
                Purchase.status == PurchaseStatus.POSTED,
                Purchase.paid < Purchase.total,
            )
            .order_by(Purchase.date, Purchase.created_at)
        ).all()
    return list(rows)


def _apply_allocation(
    db: Session,
    shop_id: uuid.UUID,
    party_id: uuid.UUID,
    direction: str,
    doc_type: str,
    doc_id: uuid.UUID,
    amount: Decimal,
    sign: int,
) -> str:
    """sign=+1 allocate, -1 undo. Returns the document number."""
    if doc_type == "invoice":
        if direction != PaymentDirection.IN:
            raise ValidationFailed(code="allocation_direction")
        doc = db.get(Invoice, doc_id)
        if doc is None or doc.shop_id != shop_id or doc.party_id != party_id:
            raise NotFound(code="invoice_not_found")
        if sign > 0 and money(doc.paid + amount) > doc.total:
            raise ValidationFailed(
                code="over_allocation",
                message_en=f"{doc.no} only has {doc.total - doc.paid} due",
                message_ur=f"{doc.no} پر صرف {doc.total - doc.paid} باقی ہے",
            )
        doc.paid = money(doc.paid + sign * amount)
        if doc.status not in (InvoiceStatus.VOID, InvoiceStatus.RETURNED):
            doc.status = status_for(doc.total, doc.paid)
        return doc.no
    if doc_type == "repair":
        # ADR-181: a customer's payment put on his repair bill
        job = db.get(RepairJob, doc_id)
        if job is None or job.shop_id != shop_id or job.party_id != party_id:
            raise NotFound(code="repair_not_found")
        if direction != PaymentDirection.IN:
            raise ValidationFailed(code="allocation_direction")
        if sign > 0 and (
            job.status != RepairStatus.DELIVERED or money(job.paid + amount) > job.total
        ):
            raise ValidationFailed(
                code="over_allocation",
                message_en=f"{job.no} does not have {amount} left to take",
                message_ur=f"{job.no} پر اتنی رقم باقی نہیں",
            )
        job.paid = money(job.paid + sign * amount)
        return job.no
    doc = db.get(Purchase, doc_id)
    if doc is None or doc.shop_id != shop_id or doc.party_id != party_id:
        raise NotFound(code="purchase_not_found")
    if direction != PaymentDirection.OUT:
        raise ValidationFailed(code="allocation_direction")
    if sign > 0 and money(doc.paid + amount) > doc.total:
        raise ValidationFailed(code="over_allocation")
    doc.paid = money(doc.paid + sign * amount)
    return doc.no


def create_split(
    db: Session, shop_id: uuid.UUID, user_id: uuid.UUID, data: PaymentCreate
) -> list[Payment]:
    """ADR-211: money given or taken in several ways at once — each part becomes its own payment
    (its own money account, receipt, correction and delete), all in one transaction. Bills named
    in `allocations` are shared out over the parts in order; without them each part goes on the
    oldest open bills, as one payment would."""
    parts = data.parts or []
    if len(parts) < 2:
        raise ValidationFailed(code="parts_needed", message_en="Give at least two ways of paying")
    paymode.split(db, shop_id, parts, data.amount)  # checks the sum and the number of parts
    left = [[a, money(a.amount)] for a in data.allocations or []]
    out = []
    for part in parts:
        mine, need = [], money(part.amount)
        for slot in left:
            if need <= ZERO:
                break
            take = min(slot[1], need)
            if take > ZERO:
                mine.append(slot[0].model_copy(update={"amount": take}))
                slot[1], need = money(slot[1] - take), money(need - take)
        one = data.model_copy(
            update={
                "amount": part.amount,
                "payment": part.payment,
                "cash_account_id": part.cash_account_id,
                "allocations": mine if data.allocations else None,
                "parts": None,
            }
        )
        out.append(create_payment(db, shop_id, user_id, one, commit=False))
    db.commit()
    return out


def create_payment(
    db: Session, shop_id: uuid.UUID, user_id: uuid.UUID, data: PaymentCreate, commit: bool = True
) -> Payment:
    shop = db.get(Shop, shop_id)
    party = db.get(Party, data.party_id)
    if party is None or party.shop_id != shop_id:
        raise NotFound(code="party_not_found")
    amount = money(data.amount)
    cash = paymode.account_for(db, shop_id, data.payment, data.cash_account_id)
    method = data.payment.method if data.payment and data.payment.method != "cash" else data.method
    lending = data.purpose == PaymentPurpose.LENDING

    # allocations (len-den is money with no bill: it is never put on a bill when it is made)
    allocations: list[dict] = []
    if lending and data.allocations:
        raise ValidationFailed(
            code="lending_no_bills",
            message_en="Money lent or borrowed is not paid against a bill",
            message_ur="لین دین کی رقم کسی بل کے بدلے نہیں ہوتی",
        )
    if data.due_date is not None and not lending:
        raise ValidationFailed(
            code="due_date_lending_only",
            message_en="A return date is only for a len-den entry",
            message_ur="واپسی کی تاریخ صرف لین دین پر ہوتی ہے",
        )
    if lending:
        pass
    elif data.allocations is not None:
        total_alloc = sum((money(a.amount) for a in data.allocations), ZERO)
        if total_alloc > amount:
            raise ValidationFailed(
                code="allocation_exceeds_amount",
                message_en="Allocated more than paid",
                message_ur="تقسیم شدہ رقم ادائیگی سے زیادہ ہے",
            )
        for a in data.allocations:
            no = _apply_allocation(
                db,
                shop_id,
                party.id,
                data.direction,
                a.document_type,
                a.document_id,
                money(a.amount),
                +1,
            )
            allocations.append(
                {
                    "document_type": a.document_type,
                    "document_id": str(a.document_id),
                    "document_no": no,
                    "amount": str(money(a.amount)),
                }
            )
    else:
        remaining = amount
        for doc in _open_documents(db, shop_id, party.id, data.direction):
            if remaining <= ZERO:
                break
            due = money(doc.total - doc.paid)
            take = min(due, remaining)
            if take <= ZERO:
                continue
            kind = "invoice" if isinstance(doc, Invoice) else "purchase"
            _apply_allocation(db, shop_id, party.id, data.direction, kind, doc.id, take, +1)
            allocations.append(
                {
                    "document_type": kind,
                    "document_id": str(doc.id),
                    "document_no": doc.no,
                    "amount": str(take),
                }
            )
            remaining = money(remaining - take)

    payment = Payment(
        shop_id=shop_id,
        no=next_number(db, shop, "PAY", "next_payment_no"),
        party_id=party.id,
        direction=data.direction,
        purpose=data.purpose,
        amount=amount,
        cash_account_id=cash.id,
        method=method,
        reference=data.reference or (data.payment.reference if data.payment else None),
        date=data.date or shop_today(),
        notes=data.notes,
        due_date=data.due_date,
        allocations=allocations,
        created_by=user_id,
    )
    db.add(payment)
    db.flush()
    paymode.save(db, shop_id, "payment", payment.id, data.payment, amount)
    # the same khata either way, so len-den nets against the person's later bills; its own
    # document type keeps it apart from bill money in every cash and party report
    posting = Posting(
        document_type="lending" if lending else "payment",
        document_id=payment.id,
        memo=f"{payment.no} {party.name}",
    )
    posting.at = posting.at or at_for(payment.date)
    if data.direction == PaymentDirection.IN:
        memo = f"Borrowed from {party.name}" if lending else f"Received from {party.name}"
        posting.debit(acc.cash_account(cash.id), amount, memo=memo).credit(
            acc.party_account(party.id), amount
        )
    else:
        memo = f"Lent to {party.name}" if lending else f"Paid to {party.name}"
        posting.debit(acc.party_account(party.id), amount).credit(
            acc.cash_account(cash.id), amount, memo=memo
        )
    group = post(db, shop_id, user_id, posting)
    payment.ledger_group_id = group.id
    if data.direction == PaymentDirection.IN:
        notify.on_payment_in(db, shop, payment, party)
    record_audit(
        db,
        shop_id=shop_id,
        user_id=user_id,
        entity="payment",
        entity_id=payment.id,
        action="create",
        after={
            "no": payment.no,
            "direction": data.direction,
            "purpose": data.purpose,
            "amount": str(amount),
        },
    )
    if commit:
        db.commit()
    else:
        db.flush()
    return payment


def get_payment(db: Session, shop_id: uuid.UUID, payment_id: uuid.UUID) -> Payment:
    p = db.get(Payment, payment_id)
    if p is None or p.shop_id != shop_id:
        raise NotFound(code="payment_not_found")
    return p


def list_payments(
    db: Session,
    shop_id: uuid.UUID,
    *,
    party_id,
    direction,
    date_from,
    date_to,
    limit,
    purpose=None,
) -> list[Payment]:
    stmt = select(Payment).where(Payment.shop_id == shop_id)
    if purpose:
        stmt = stmt.where(Payment.purpose == purpose)
    if party_id:
        stmt = stmt.where(Payment.party_id == party_id)
    if direction:
        stmt = stmt.where(Payment.direction == direction)
    if date_from:
        stmt = stmt.where(Payment.date >= date_from)
    if date_to:
        stmt = stmt.where(Payment.date <= date_to)
    return list(db.scalars(stmt.order_by(Payment.created_at.desc()).limit(limit)).all())


def to_out(db: Session, p: Payment) -> dict:
    party = db.get(Party, p.party_id)
    allocated = sum((money(a["amount"]) for a in p.allocations), ZERO)
    return {
        "payment": paymode.detail_for(db, p.shop_id, "payment", p.id),
        **{c.name: getattr(p, c.name) for c in Payment.__table__.columns},
        "party_name": party.name if party else None,
        "party_balance_after": party.balance if party else None,
        "unallocated": money(p.amount - allocated) if p.status == "posted" else ZERO,
    }


def void_payment(
    db: Session,
    shop_id: uuid.UUID,
    ctx,
    payment_id: uuid.UUID,
    reason: str,
    commit: bool = True,
    at: dt.datetime | None = None,
) -> Payment:
    if not ctx.can(Cap.VOID):
        raise Forbidden()
    p = get_payment(db, shop_id, payment_id)
    if p.status == "voided":
        raise Conflict(code="already_voided")
    for a in p.allocations:
        _apply_allocation(
            db,
            shop_id,
            p.party_id,
            p.direction,
            a["document_type"],
            uuid.UUID(a["document_id"]),
            money(a["amount"]),
            -1,
        )
    if p.ledger_group_id:
        reverse(db, shop_id, ctx.id, p.ledger_group_id, f"Void {p.no}: {reason}", at=at)
    p.status = "voided"
    p.void_reason = reason
    p.updated_at = utcnow()
    record_audit(
        db,
        shop_id=shop_id,
        user_id=ctx.id,
        entity="payment",
        entity_id=p.id,
        action="void",
        after={"reason": reason},
    )
    if commit:
        db.commit()
    return p


def edit_payment(db: Session, shop_id: uuid.UUID, ctx, payment_id: uuid.UUID, data) -> Payment:
    """Correct a payment or len-den (owner 2026-11-15, ADR-090): the old one is cancelled (its bills
    unpaid again, its ledger reversed) and a corrected one is posted for the same person, way and
    purpose — in one go, so the khata never shows half of it. The old one stays as Deleted with
    \"Edited, replaced by …\"; nothing is wiped."""
    from app.modules.payments.schemas import PaymentCreate

    if not ctx.can(Cap.VOID):
        raise Forbidden()
    old = get_payment(db, shop_id, payment_id)
    if old.status == "voided":
        raise Conflict(code="already_voided")
    try:
        void_payment(db, shop_id, ctx, old.id, f"Edited: {data.reason}", commit=False)
        new = create_payment(
            db,
            shop_id,
            ctx.id,
            PaymentCreate(
                party_id=old.party_id,
                direction=old.direction,
                purpose=old.purpose,
                amount=data.amount,
                cash_account_id=data.cash_account_id or old.cash_account_id,
                method=data.method or old.method,
                reference=old.reference if data.reference is None else data.reference,
                date=data.date or old.date,
                notes=old.notes if data.notes is None else data.notes,
                due_date=old.due_date if data.due_date is None else data.due_date,
            ),
            commit=False,
        )
        old.void_reason = f"Edited, replaced by {new.no}: {data.reason}"
        db.commit()
    except Exception:
        db.rollback()
        raise
    return new


# ---- len-den (docs/32) ----------------------------------------------------------------------------


def _unallocated(p: Payment) -> Decimal:
    return money(p.amount - sum((money(a["amount"]) for a in p.allocations), ZERO))


def lending_balances(
    db: Session, shop_id: uuid.UUID, party_ids: list[uuid.UUID] | None = None, until=None
) -> dict[uuid.UUID, Decimal]:
    """Len-den still open per person: money lent minus money borrowed, less what was later put on a
    bill. Positive = the person owes the shop, negative = the shop owes the person. It is a part of
    the khata balance, never a second balance."""
    stmt = select(Payment).where(
        Payment.shop_id == shop_id,
        Payment.purpose == PaymentPurpose.LENDING,
        Payment.status == "posted",
    )
    if until is not None:
        stmt = stmt.where(Payment.date <= until)
    if party_ids is not None:
        if not party_ids:
            return {}
        stmt = stmt.where(Payment.party_id.in_(party_ids))
    out: dict[uuid.UUID, Decimal] = {}
    for p in db.scalars(stmt).all():
        sign = 1 if p.direction == PaymentDirection.OUT else -1
        out[p.party_id] = money(out.get(p.party_id, ZERO) + sign * _unallocated(p))
    return {k: v for k, v in out.items() if v != ZERO}


def _bill_due(d) -> Decimal:
    """What is still to pay on a bill; a sale bill's returned lines are not owed (ADR-209)."""
    back = getattr(d, "returned_total", ZERO) if isinstance(d, Invoice) else ZERO
    return money(d.total - (back or ZERO) - d.paid)


def _bill_status(d) -> None:
    """A sale bill is paid when what is left of it after returns is paid (as the return itself
    works it out, `returns.service.sale_return`)."""
    if isinstance(d, Invoice) and d.status not in (InvoiceStatus.VOID, InvoiceStatus.RETURNED):
        d.status = status_for(money(d.total - (d.returned_total or ZERO)), d.paid)


def _return_credits(db: Session, shop_id: uuid.UUID, party_id: uuid.UUID) -> list:
    """ADR-209: what was paid on a sale bill whose phone or item came back, that the return neither
    handed back nor kept as a cut, stays on that bill as paid. It is already in the khata (the
    return credited it), so it may pay the person's other open bills — the bills' paid moves, the
    khata balance and the books do not."""
    from app.modules.returns.models import ReturnDoc, ReturnKind  # here: an import cycle

    bills = db.scalars(
        select(Invoice)
        .where(
            Invoice.shop_id == shop_id,
            Invoice.party_id == party_id,
            Invoice.returned_total > ZERO,
            Invoice.status != InvoiceStatus.VOID,
        )
        .order_by(Invoice.date, Invoice.created_at)
    ).all()
    out = []
    for inv in bills:
        rets = db.scalars(
            select(ReturnDoc).where(
                ReturnDoc.shop_id == shop_id,
                ReturnDoc.kind == ReturnKind.SALE,
                ReturnDoc.document_id == inv.id,
                ReturnDoc.status != "voided",
            )
        ).all()
        handed = money(sum((money(r.refund_amount + r.kept_amount) for r in rets), ZERO))
        free = money(inv.paid - max(ZERO, money(inv.total - inv.returned_total)) - handed)
        if free > ZERO:
            out.append((inv, free))
    return out


def _move(src: Invoice, dst: Invoice, amount: Decimal, user_id) -> None:
    """`amount` of what was paid on `src` is now paid on `dst` — both bills keep a note of it, so
    neither is deleted or corrected while the move stands (`sales._later_links`, delete-check)."""
    src.paid = money(src.paid - amount)
    dst.paid = money(dst.paid + amount)
    at = utcnow().isoformat()
    note = {"amount": str(amount), "at": at, "by": str(user_id) if user_id else None}
    src.moved_out = [*(src.moved_out or []), {**note, "invoice_id": str(dst.id), "no": dst.no}]
    dst.moved_in = [*(dst.moved_in or []), {**note, "invoice_id": str(src.id), "no": src.no}]
    _bill_status(src)
    _bill_status(dst)


def undo_moves(db: Session, shop_id: uuid.UUID, user_id, invoice_id: uuid.UUID, *, commit=True):
    """Every move this bill took part in, either way, taken back: each bill's paid as it was."""
    inv = db.get(Invoice, invoice_id)
    if inv is None or inv.shop_id != shop_id:
        raise NotFound(code="invoice_not_found")
    pairs = [(db.get(Invoice, uuid.UUID(m["invoice_id"])), inv) for m in inv.moved_in or []]
    pairs += [(inv, db.get(Invoice, uuid.UUID(m["invoice_id"]))) for m in inv.moved_out or []]
    undone = []
    for src, dst in pairs:
        if src is None or dst is None:
            continue
        mine = [m for m in dst.moved_in or [] if m["invoice_id"] == str(src.id)]
        amount = money(sum((money(m["amount"]) for m in mine), ZERO))
        if amount <= ZERO:
            continue
        if amount > dst.paid:
            raise Conflict(code="move_used", message_en=f"{dst.no} was changed since")
        dst.paid = money(dst.paid - amount)
        src.paid = money(src.paid + amount)
        dst.moved_in = [m for m in dst.moved_in if m["invoice_id"] != str(src.id)] or None
        src.moved_out = [m for m in src.moved_out or [] if m["invoice_id"] != str(dst.id)] or None
        _bill_status(src)
        _bill_status(dst)
        undone.append({"from": src.no, "to": dst.no, "amount": amount})
    if not undone:
        raise ValidationFailed(code="nothing_to_undo")
    record_audit(
        db,
        shop_id=shop_id,
        user_id=user_id,
        entity="invoice",
        entity_id=inv.id,
        action="undo_bill_move",
        after={"moves": [{**u, "amount": str(u["amount"])} for u in undone]},
    )
    if commit:
        db.commit()
    return {"lines": undone, "total": money(sum((u["amount"] for u in undone), ZERO))}


def _settle_plan(db: Session, shop_id: uuid.UUID, party_id: uuid.UUID) -> dict:
    """What can be put on the person's open bills from money already given / taken with no bill:
    money they gave the shop (advance or len-den) against their unpaid sale bills, money the shop
    gave them against its unpaid purchase bills. Len-den both ways counts only its net."""
    pays = db.scalars(
        select(Payment)
        .where(
            Payment.shop_id == shop_id,
            Payment.party_id == party_id,
            Payment.status == "posted",
        )
        .order_by(Payment.date, Payment.created_at)
    ).all()
    lend = {"in": ZERO, "out": ZERO}
    for p in pays:
        if p.purpose == PaymentPurpose.LENDING:
            lend[p.direction] = money(lend[p.direction] + _unallocated(p))
    out = {}
    for direction in ("in", "out"):
        other = "out" if direction == "in" else "in"
        lend_free = max(ZERO, money(lend[direction] - lend[other]))
        sources = []
        # advances first, len-den after
        for p in sorted(pays, key=lambda x: x.purpose == PaymentPurpose.LENDING):
            if p.direction != direction:
                continue
            free = _unallocated(p)
            if p.purpose == PaymentPurpose.LENDING:
                free = min(free, lend_free)
                lend_free = money(lend_free - free)
            if free > ZERO:
                sources.append((p, free))
        docs = _open_documents(db, shop_id, party_id, direction)
        if direction == PaymentDirection.IN:
            docs = [d for d in docs if _bill_due(d) > ZERO]
        from_returns = (
            _return_credits(db, shop_id, party_id) if direction == PaymentDirection.IN else []
        )
        sources = [*from_returns, *sources]  # what a return left on a bill goes first
        due = money(sum((_bill_due(d) for d in docs), ZERO))
        free_total = money(sum((f for _, f in sources), ZERO))
        out[direction] = {
            "sources": sources,
            "docs": docs,
            "amount": min(due, free_total),
            "open_bills": due,
            "free": free_total,
            "from_returns": min(due, money(sum((f for _, f in from_returns), ZERO))),
        }
    return out


def settle_summary(db: Session, shop_id: uuid.UUID, party_id: uuid.UUID) -> dict:
    s = _settle_plan(db, shop_id, party_id)
    return {
        d: {
            "amount": s[d]["amount"],
            "open_bills": s[d]["open_bills"],
            "free": s[d]["free"],
            "from_returns": s[d]["from_returns"],
        }
        for d in ("in", "out")
    }


def settle(db: Session, shop_id: uuid.UUID, user_id: uuid.UUID, party_id: uuid.UUID) -> dict:
    """Put money already given / taken with no bill on the person's open bills, oldest first. The
    khata balance does not move (the money is already in it); only the bills show as paid."""
    party = db.get(Party, party_id)
    if party is None or party.shop_id != shop_id:
        raise NotFound(code="party_not_found")
    plan = _settle_plan(db, shop_id, party_id)
    done: list[dict] = []
    for direction in ("in", "out"):
        docs = [[d, _bill_due(d)] for d in plan[direction]["docs"]]
        for p, free in plan[direction]["sources"]:
            for slot in docs:
                if free <= ZERO:
                    break
                doc, due = slot
                take = min(due, free)
                if take <= ZERO:
                    continue
                kind = "invoice" if isinstance(doc, Invoice) else "purchase"
                if isinstance(p, Invoice):  # ADR-209: what a return left on a bill
                    _move(p, doc, take, user_id)
                    done.append({"payment_no": p.no, "document_no": doc.no, "amount": take})
                    slot[1] = money(due - take)
                    free = money(free - take)
                    continue
                no = _apply_allocation(db, shop_id, party_id, direction, kind, doc.id, take, +1)
                p.allocations = [
                    *p.allocations,
                    {
                        "document_type": kind,
                        "document_id": str(doc.id),
                        "document_no": no,
                        "amount": str(take),
                        "settled": True,
                    },
                ]
                p.updated_at = utcnow()
                _bill_status(doc)
                slot[1] = money(due - take)
                free = money(free - take)
                done.append({"payment_no": p.no, "document_no": no, "amount": take})
    if not done:
        raise ValidationFailed(
            code="nothing_to_settle",
            message_en="Nothing to adjust: no open bill, or no money given or taken without a bill",
            message_ur="ایڈجسٹ کرنے کو کچھ نہیں: کوئی کھلا بل یا بغیر بل کی رقم نہیں",
        )
    record_audit(
        db,
        shop_id=shop_id,
        user_id=user_id,
        entity="party",
        entity_id=party_id,
        action="settle",
        after={"lines": [{**d, "amount": str(d["amount"])} for d in done]},
    )
    db.commit()
    return {"lines": done, "total": money(sum((d["amount"] for d in done), ZERO))}


def party_lending(db: Session, shop_id: uuid.UUID, party_id: uuid.UUID) -> dict:
    party = db.get(Party, party_id)
    if party is None or party.shop_id != shop_id:
        raise NotFound(code="party_not_found")
    rows = db.scalars(
        select(Payment)
        .where(
            Payment.shop_id == shop_id,
            Payment.party_id == party_id,
            Payment.purpose == PaymentPurpose.LENDING,
        )
        .order_by(Payment.date.desc(), Payment.created_at.desc())
    ).all()
    lending = lending_balances(db, shop_id, [party_id]).get(party_id, ZERO)
    posted = [p for p in rows if p.status == "posted"]
    return {
        "party_id": party_id,
        "balance": money(party.balance),
        "lending": lending,
        "bills": money(party.balance - lending),
        "lent": money(sum((p.amount for p in posted if p.direction == "out"), ZERO)),
        "borrowed": money(sum((p.amount for p in posted if p.direction == "in"), ZERO)),
        "settle": settle_summary(db, shop_id, party_id),
        "due": _due(db, shop_id, party_id),
        "entries": [
            {
                "id": p.id,
                "no": p.no,
                "direction": p.direction,
                "amount": p.amount,
                "open": _unallocated(p) if p.status == "posted" else ZERO,
                "date": p.date,
                "method": p.method,
                "notes": p.notes,
                "status": p.status,
                "due_date": p.due_date,
            }
            for p in rows
        ],
    }


def _due(db: Session, shop_id: uuid.UUID, party_id: uuid.UUID) -> dict | None:
    from app.modules.payments.lending_due import due_by_party

    row = due_by_party(db, shop_id, [party_id]).get(party_id)
    return {k: v for k, v in row.items() if k != "entries"} if row else None
