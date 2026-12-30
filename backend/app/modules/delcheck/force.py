"""Delete with everything that stands in the way (owner 2026-12-02, ADR-165).

The ordinary delete undoes one entry and refuses when later entries hang on it (ADR-090 / 100);
the check says what to undo first. A shopkeeper who entered a demo customer and a demo dealer found
that too much to do by hand. Here the owner asks for all of it at once: the entries that stand in
the way are undone first — each by its own delete, so each is reversed in the ledger and kept as
Deleted — and then the entry itself. Deleting a person undoes every entry of theirs and archives
them.

Nothing is erased and no posting is written here: this only calls the existing deletes in the
right order, in one transaction (all or nothing). `preview` runs the very same code and rolls it
back, so what it lists is what will happen. What cannot be undone by a delete (a repair already
given back, a lab charge, a phone sent to another branch) stops it, and it says so.
"""

import uuid
from contextlib import contextmanager

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import AppError, Conflict, Forbidden, NotFound
from app.core.permissions import Role
from app.modules.audit.service import record_audit
from app.modules.devices.models import Device
from app.modules.devices.state import DeviceStatus as S
from app.modules.devices.state import EventType
from app.modules.ledger.service import money
from app.modules.parties.models import Party

DEPTH = 12  # a chain longer than this is not a mistake being undone


class Stuck(Exception):
    """something in the way cannot be undone by a delete"""

    def __init__(self, blocker: dict):
        super().__init__(blocker.get("code"))
        self.blocker = blocker


@contextmanager
def _one_transaction(db: Session):
    """the deletes called here each end with `db.commit()`; inside this block that only flushes,
    so the whole chain is one transaction for the caller to commit or roll back"""
    real = db.commit
    db.commit = db.flush  # type: ignore[method-assign]
    try:
        yield
    finally:
        db.commit = real  # type: ignore[method-assign]


class _Run:
    def __init__(self, db: Session, shop_id: uuid.UUID, ctx, reason: str):
        self.db, self.shop_id, self.ctx, self.reason = db, shop_id, ctx, reason
        self.steps: list[dict] = []
        self.names: dict = {}

    # ---- what was undone, in order ----------------------------------------------------------
    def _who(self, party_id) -> str | None:
        if party_id is None:
            return None
        if party_id not in self.names:
            p = self.db.get(Party, party_id)
            self.names[party_id] = p.name if p else None
        return self.names[party_id]

    def _fresh(self, row) -> None:
        """send what the last delete changed to the database, then read the row again — the next
        delete's own checks ask the database, and a refresh must not lose a pending change"""
        self.db.flush()
        self.db.refresh(row)

    def done(self, kind: str, no: str, party_id=None, amount=None, date=None) -> None:
        self.db.flush()
        self.steps.append(
            {
                "kind": kind,
                "no": no,
                "party_id": party_id,
                "party_name": self._who(party_id),
                "amount": money(amount) if amount is not None else None,
                "date": date,
            }
        )

    # ---- the entries ---------------------------------------------------------------------
    def payments_on(self, party_id, document_id) -> None:
        from app.modules.payments.models import Payment

        if party_id is None:
            return
        rows = self.db.scalars(
            select(Payment).where(
                Payment.shop_id == self.shop_id,
                Payment.party_id == party_id,
                Payment.status != "voided",
            )
        ).all()
        for p in rows:
            if any(str(a.get("document_id")) == str(document_id) for a in (p.allocations or [])):
                self.payment(p.id)

    def payment(self, payment_id) -> None:
        from app.modules.payments.models import Payment
        from app.modules.payments.service import void_payment

        p = self.db.get(Payment, payment_id)
        if p is None or p.shop_id != self.shop_id or p.status == "voided":
            return
        void_payment(self.db, self.shop_id, self.ctx, p.id, self.reason, commit=False)
        kind = "lending" if p.purpose == "lending" else "payment"
        self.done(kind, p.no, p.party_id, p.amount, p.date)

    def returns_of(self, document_id) -> None:
        from app.modules.returns.models import ReturnDoc

        rows = self.db.scalars(
            select(ReturnDoc)
            .where(
                ReturnDoc.shop_id == self.shop_id,
                ReturnDoc.document_id == document_id,
                ReturnDoc.status != "voided",
            )
            .order_by(ReturnDoc.created_at.desc())
        ).all()
        for r in rows:
            self.a_return(r.id)

    def a_return(self, return_id, depth: int = 0) -> None:
        from app.modules.returns.models import ReturnDoc, ReturnKind
        from app.modules.returns.service import void_return

        r = self.db.get(ReturnDoc, return_id)
        if r is None or r.shop_id != self.shop_id or r.status == "voided":
            return
        if r.kind == ReturnKind.SALE:
            # a phone that came back and was sold again: that later sale goes first
            for ln in r.lines or []:
                if ln.get("device_id"):
                    self.free_device(uuid.UUID(str(ln["device_id"])), depth + 1, keep=r.document_id)
        void_return(self.db, self.shop_id, self.ctx, r.id, self.reason, commit=False)
        self.done("return", r.no, r.party_id, r.amount, r.date)

    def free_device(self, device_id, depth: int, keep=None) -> None:
        """bring a phone back into the shop: undo the sale, loan, repair or reserve it is under"""
        from app.modules.sales.models import Invoice

        d = self.db.get(Device, device_id)
        if d is None:
            return
        self._fresh(d)
        if d.status == S.SOLD:
            sold = [e for e in d.events if e.type == EventType.SOLD and e.document_id]
            last = max(sold, key=lambda e: e.seq) if sold else None
            if last is not None and last.document_id != keep:
                inv = self.db.get(Invoice, last.document_id)
                if inv is not None:
                    self.sale(inv.id, depth + 1)
        elif d.status == S.ON_LOAN:
            from app.modules.loans.models import Loan
            from app.modules.loans.service import cancel_loan

            loan = self.db.scalar(
                select(Loan).where(
                    Loan.shop_id == self.shop_id, Loan.device_id == d.id, Loan.status == "out"
                )
            )
            if loan is not None:
                cancel_loan(self.db, self.shop_id, self.ctx, loan.id, self.reason)
                self.done("loan", "", loan.party_id)
        elif d.status == S.IN_REPAIR:
            from app.modules.repairs.models import RepairJob

            job = self.db.scalar(
                select(RepairJob)
                .where(RepairJob.shop_id == self.shop_id, RepairJob.device_id == d.id)
                .order_by(RepairJob.created_at.desc())
            )
            if job is not None:
                self.repair(job.id)
        elif d.status in (S.IN_STOCK, S.FAULTY) and d.reserved_party_id is not None:
            from app.modules.reserve.service import release_device

            release_device(self.db, self.shop_id, self.ctx.id, d.id, self.reason)
        self._fresh(d)

    def repair(self, job_id) -> None:
        from app.modules.repairs.models import RepairJob
        from app.modules.repairs.service import cancel_job

        job = self.db.get(RepairJob, job_id)
        if job is None or job.shop_id != self.shop_id or job.status == "cancelled":
            return
        if job.status == "delivered":
            raise Stuck({"code": "repair_given_back", "ref": job.no, "to": f"/repairs/{job.id}"})
        cancel_job(self.db, self.shop_id, self.ctx, job.id, self.reason)
        self.done("repair", job.no, job.party_id)

    def _exchange_of(self, **where):
        from app.modules.exchanges.models import Exchange

        cond = [getattr(Exchange, k) == v for k, v in where.items()]
        return self.db.scalar(select(Exchange).where(Exchange.shop_id == self.shop_id, *cond))

    def exchange(self, ex, depth: int) -> None:
        from app.modules.exchanges.service import void_exchange
        from app.modules.purchases.models import Purchase

        self.payments_on(ex.party_id, ex.invoice_id)
        self.returns_of(ex.invoice_id)
        old = None
        if ex.purchase_id:  # ADR-213: an exchange that only took back the shop's own phone
            self.payments_on(ex.party_id, ex.purchase_id)
            self.returns_of(ex.purchase_id)
            old = self.db.get(Purchase, ex.purchase_id)
        for ln in old.lines if old else []:
            if ln.device_id:
                self.free_device(ln.device_id, depth + 1)
        void_exchange(self.db, self.shop_id, self.ctx, ex.id, self.reason)
        self.done("exchange", ex.no, ex.party_id, ex.new_total, ex.date)

    def sale(self, invoice_id, depth: int = 0) -> None:
        from app.modules.installments.models import InstallmentPlan
        from app.modules.installments.service import cancel_plan
        from app.modules.sales.models import Invoice, InvoiceStatus
        from app.modules.sales.service import void_invoice

        if depth > DEPTH:
            raise Stuck({"code": "too_deep"})
        inv = self.db.get(Invoice, invoice_id)
        if inv is None or inv.shop_id != self.shop_id:
            raise NotFound(code="invoice_not_found")
        self._fresh(inv)
        if inv.status == InvoiceStatus.VOID:
            return
        ex = self._exchange_of(invoice_id=inv.id)
        if ex is not None:
            return self.exchange(ex, depth)
        if inv.moved_in or inv.moved_out:  # ADR-209: the bills' paid as it was before the move
            from app.modules.payments.service import undo_moves

            undo_moves(self.db, self.shop_id, self.ctx.id, inv.id, commit=False)
            self.done("bill_move", inv.no, inv.party_id)
        self.returns_of(inv.id)
        self.payments_on(inv.party_id, inv.id)
        plan = self.db.scalar(
            select(InstallmentPlan).where(
                InstallmentPlan.invoice_id == inv.id, InstallmentPlan.cancelled_at.is_(None)
            )
        )
        if plan is not None:
            cancel_plan(self.db, self.shop_id, self.ctx, plan.id, self.reason)
        self._fresh(inv)
        void_invoice(self.db, self.shop_id, self.ctx, inv.id, self.reason, commit=False)
        self.done("sale", inv.no, inv.party_id, inv.total, inv.date)

    def purchase(self, purchase_id, depth: int = 0) -> None:
        from app.modules.purchases.models import Purchase, PurchaseStatus
        from app.modules.purchases.service import void_purchase

        if depth > DEPTH:
            raise Stuck({"code": "too_deep"})
        p = self.db.get(Purchase, purchase_id)
        if p is None or p.shop_id != self.shop_id:
            raise NotFound(code="purchase_not_found")
        self._fresh(p)
        if p.status == PurchaseStatus.VOIDED:
            return
        ex = self._exchange_of(purchase_id=p.id)
        if ex is not None:
            return self.exchange(ex, depth)
        self.returns_of(p.id)
        for ln in p.lines:
            if ln.device_id:
                self.free_device(ln.device_id, depth + 1)
        self.payments_on(p.party_id, p.id)
        self._fresh(p)
        void_purchase(self.db, self.shop_id, self.ctx, p.id, self.reason, commit=False)
        self.done("purchase", p.no, p.party_id, p.total, p.date)

    def party(self, party_id) -> None:
        """every entry of this person, newest first, then the person is archived"""
        from app.modules.exchanges.models import Exchange
        from app.modules.expenses.models import Expense
        from app.modules.expenses.service import void_expense
        from app.modules.ledger.service import (
            party_old_balances,
            refresh_party_balance,
            undo_party_opening_balance,
        )
        from app.modules.loans.models import Loan
        from app.modules.loans.service import cancel_loan
        from app.modules.parties.service import delete_party, get_party
        from app.modules.payments.models import Payment
        from app.modules.purchases.models import Purchase, PurchaseStatus
        from app.modules.repairs.models import RepairJob
        from app.modules.returns.models import ReturnDoc
        from app.modules.sales.models import Invoice, InvoiceStatus

        party = get_party(self.db, self.shop_id, party_id)
        todo: list[tuple] = []

        def add(model, kind, *cond):
            rows = self.db.scalars(
                select(model).where(
                    model.shop_id == self.shop_id, model.party_id == party.id, *cond
                )
            ).all()
            todo.extend((r.created_at, kind, r.id) for r in rows)

        add(Payment, "payment", Payment.status != "voided")
        add(ReturnDoc, "return", ReturnDoc.status != "voided")
        add(Exchange, "exchange")
        add(Invoice, "sale", Invoice.status != InvoiceStatus.VOID)
        add(Purchase, "purchase", Purchase.status != PurchaseStatus.VOIDED)
        add(RepairJob, "repair", RepairJob.status != "cancelled")
        add(Loan, "loan", Loan.status == "out")
        # ADR-179: what he spent from his own pocket stands on his khata
        for x in self.db.scalars(
            select(Expense).where(
                Expense.shop_id == self.shop_id,
                Expense.paid_by_party_id == party.id,
                Expense.status != "voided",
            )
        ).all():
            todo.append((x.created_at, "expense", x.id))
        for _at, kind, doc_id in sorted(todo, key=lambda x: x[0], reverse=True):
            if kind == "payment":
                self.payment(doc_id)
            elif kind == "return":
                self.a_return(doc_id)
            elif kind == "exchange":
                ex = self.db.get(Exchange, doc_id)
                inv = self.db.get(Invoice, ex.invoice_id)
                if inv is not None and inv.status != InvoiceStatus.VOID:
                    self.exchange(ex, 0)
            elif kind == "sale":
                self.sale(doc_id)
            elif kind == "purchase":
                self.purchase(doc_id)
            elif kind == "repair":
                self.repair(doc_id)
            elif kind == "expense":
                x = void_expense(self.db, self.shop_id, self.ctx, doc_id, self.reason, commit=False)
                self.done("expense", x.no, party.id, x.amount, x.date)
            elif kind == "loan":
                loan = self.db.get(Loan, doc_id)
                self._fresh(loan)
                if loan.status == "out":
                    cancel_loan(self.db, self.shop_id, self.ctx, loan.id, self.reason)
                    self.done("loan", "", loan.party_id)
        for old in party_old_balances(self.db, self.shop_id, party.id):
            if not old["deleted"]:
                undo_party_opening_balance(
                    self.db, self.shop_id, self.ctx.id, old["group_id"], self.reason
                )
                self.done("old_balance", "", party.id, old["amount"], old["at"].date())
        left = refresh_party_balance(self.db, self.shop_id, party.id)
        if left != 0:
            raise Stuck({"code": "party_has_balance", "amount": money(abs(left))})
        delete_party(self.db, self.shop_id, self.ctx, party.id)
        self.done("party", party.name, party.id)


KINDS = ("sale", "purchase", "party")


def _go(db: Session, shop_id: uuid.UUID, ctx, kind: str, doc_id: uuid.UUID, reason: str) -> dict:
    """run the chain inside the open transaction; the caller commits or rolls back"""
    if ctx.role != Role.OWNER:
        raise Forbidden(
            code="owner_only",
            message_en="Only the owner can delete with everything attached.",
            message_ur="صرف مالک سب کچھ ساتھ حذف کر سکتا ہے۔",
        )
    run = _Run(db, shop_id, ctx, reason)
    blockers: list[dict] = []
    try:
        with _one_transaction(db):
            getattr(run, kind)(doc_id)
    except Stuck as e:
        blockers.append(e.blocker)
    except Conflict as e:
        # a delete's own refusal (a phone that went out and came back, a lab charge booked, …)
        blockers.append({"code": e.code, "message_en": e.message_en, "message_ur": e.message_ur})
    return {"ok": not blockers, "steps": run.steps, "blockers": blockers}


def preview(db: Session, shop_id: uuid.UUID, ctx, kind: str, doc_id: uuid.UUID) -> dict:
    """what the delete would undo, by doing it and rolling it back: nothing is written"""
    try:
        return _go(db, shop_id, ctx, kind, doc_id, "preview")
    finally:
        db.rollback()


def run(db: Session, shop_id: uuid.UUID, ctx, kind: str, doc_id: uuid.UUID, reason: str) -> dict:
    """do it: all of it, or — when something cannot be undone — none of it"""
    try:
        out = _go(db, shop_id, ctx, kind, doc_id, reason)
    except AppError:
        db.rollback()
        raise
    if not out["ok"]:
        db.rollback()
        return out
    record_audit(
        db,
        shop_id=shop_id,
        user_id=ctx.id,
        entity=kind,
        entity_id=doc_id,
        action="force_delete",
        after={
            "reason": reason,
            "undone": [f"{s['kind']} {s['no']}".strip() for s in out["steps"]],
        },
    )
    db.commit()
    return out
