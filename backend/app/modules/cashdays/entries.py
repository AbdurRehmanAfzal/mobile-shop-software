"""What the shopkeeper writes about his cash besides the daily count (ADR-188):

* the money there was on the first day, every account at once, with the history of each change;
* his notebook from before the software — a record, never a posting;
* his own money put into the shop — cash against the owner's capital;
* an old due that was written as paid from the cash, carried to the khata as an old balance.
"""

import datetime as dt
import uuid

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.clock import local_day
from app.core.clock import today as shop_today
from app.core.errors import Conflict, NotFound, ValidationFailed
from app.db.base import ZERO, utcnow
from app.db.refs import user_name
from app.modules.audit.models import AuditLog
from app.modules.audit.service import record_audit
from app.modules.cashdays import service
from app.modules.cashdays.models import CashNotebookDay
from app.modules.ledger import accounts as acc
from app.modules.ledger.models import CashAccount, LedgerEntry, LedgerGroup
from app.modules.ledger.service import (
    Posting,
    at_for,
    cash_balance,
    money,
    post,
    post_party_opening_balance,
)
from app.modules.parties.models import Party
from app.modules.payments.models import Payment

OWNER_MONEY = "owner_money"
OWNER_MEMO = "Owner put money in"

# ---- the money there was on the first day ------------------------------------------------------


def openings(db: Session, shop_id: uuid.UUID) -> dict:
    accounts = service.accounts_of(db, shop_id)
    names = {a.id: a for a in accounts}
    history = []
    for x in db.scalars(
        select(AuditLog)
        .where(
            AuditLog.shop_id == shop_id,
            AuditLog.entity == "cash_account",
            AuditLog.action.in_(("create", "update")),
        )
        .order_by(AuditLog.at.desc())
    ).all():
        a, new = names.get(x.entity_id), (x.after or {}).get("opening_balance")
        if a is None or new is None:
            continue
        old = money((x.before or {}).get("opening_balance") or 0)
        if money(new) == old:
            continue
        history.append(
            {
                "at": x.at,
                "by": user_name(db, x.user_id),
                "account_id": a.id,
                "account": a.name,
                "account_ur": a.name_ur or a.name,
                "before": old,
                "after": money(new),
            }
        )
    live = [a for a in accounts if a.is_active]
    return {
        "total": money(sum((a.opening_balance for a in live), ZERO)),
        "accounts": [
            {
                "account_id": a.id,
                "name": a.name,
                "name_ur": a.name_ur,
                "kind": a.kind,
                "amount": a.opening_balance,
                "as_of": a.opening_date,
            }
            for a in live
        ],
        "history": history,
    }


def set_openings(db: Session, shop_id: uuid.UUID, user_id: uuid.UUID, data) -> dict:
    """What every account held before its first entry, written at once. Not a posting: the books
    read it as the owner's own money (`reports/accounts`), as before."""
    ids = [r.account_id for r in data.rows]
    accounts = service.own(db, shop_id, ids)
    as_of = min(data.as_of or shop_today(), shop_today())
    for r in data.rows:
        a, new = accounts[r.account_id], money(r.amount)
        first = db.scalar(
            select(func.min(local_day(LedgerEntry.at))).where(
                LedgerEntry.shop_id == shop_id, LedgerEntry.cash_account_id == a.id
            )
        )
        # never dated after the account's own first entry: a report of an earlier day would lose it
        when = min(as_of, service.as_date(first)) if first else as_of
        if new == a.opening_balance and when == a.opening_date:
            continue
        before = {"opening_balance": str(a.opening_balance), "opening_date": str(a.opening_date)}
        a.opening_balance, a.opening_date = new, when
        record_audit(
            db,
            shop_id=shop_id,
            user_id=user_id,
            entity="cash_account",
            entity_id=a.id,
            action="update",
            before=before,
            after={"opening_balance": str(new), "opening_date": str(when)},
        )
    db.commit()
    return openings(db, shop_id)


# ---- the notebook from before the software -----------------------------------------------------


def _of_day(db: Session, shop_id: uuid.UUID, d: dt.date) -> list[CashNotebookDay]:
    return list(
        db.scalars(
            select(CashNotebookDay).where(
                CashNotebookDay.shop_id == shop_id, CashNotebookDay.date == d
            )
        ).all()
    )


def _note(n: CashNotebookDay) -> dict:
    figures = {k: str(getattr(n, k)) for k in ("opening", "cash_in", "cash_out", "closing")}
    return figures | {"lines": n.lines, "notes": n.notes}


def _audit(db: Session, shop_id, user_id, d: dt.date, action: str, before, after: dict) -> None:
    record_audit(
        db,
        shop_id=shop_id,
        user_id=user_id,
        entity="cash_notebook",
        entity_id=None,
        action=action,
        before=before,
        after={"date": d.isoformat(), **after},
    )


def write_notebook(db: Session, shop_id: uuid.UUID, user_id: uuid.UUID, d: dt.date, data) -> dict:
    """The day as the notebook has it; writing it again corrects it (an account left out of the
    day goes). Never a posting: nobody's khata and no balance moves."""
    service.not_future(d)
    ids = [r.account_id for r in data.rows]
    accounts = service.own(db, shop_id, ids)
    if any(ln.account_id not in accounts for ln in data.lines):
        raise ValidationFailed(code="line_without_account")
    if busy := service.busy_account(db, shop_id, ids, d):
        raise service.books_have_day(accounts[busy])
    old = {n.cash_account_id: n for n in _of_day(db, shop_id, d)}
    before = {str(k): _note(n) for k, n in old.items()} or None
    for aid, n in old.items():
        if aid not in accounts:
            db.delete(n)
    notes = (data.notes or "").strip() or None
    for r in data.rows:
        lines = [x for x in data.lines if x.account_id == r.account_id]
        n = old.get(r.account_id)
        if n is None:
            n = CashNotebookDay(shop_id=shop_id, cash_account_id=r.account_id, date=d)
            db.add(n)
        n.opening, n.closing = money(r.opening), money(r.closing)
        came = [x.amount for x in lines if x.dir == "in"]
        went = [x.amount for x in lines if x.dir == "out"]
        # the lines are the detail of the figure: when there are any, their sum is the figure
        n.cash_in = money(sum(came, ZERO) if came else r.cash_in)
        n.cash_out = money(sum(went, ZERO) if went else r.cash_out)
        n.lines = [
            {"dir": x.dir, "text": x.text.strip(), "amount": str(money(x.amount))} for x in lines
        ]
        n.notes, n.written_by, n.written_at = notes, user_id, utcnow()
    action = "update" if before else "create"
    _audit(db, shop_id, user_id, d, action, before, {"accounts": len(ids)})
    db.commit()
    return service.day(db, shop_id, d)


def drop_notebook(
    db: Session, shop_id: uuid.UUID, user_id: uuid.UUID, d: dt.date, reason: str
) -> None:
    rows = _of_day(db, shop_id, d)
    if not rows:
        raise NotFound(code="notebook_day_not_found")
    before = {str(n.cash_account_id): _note(n) for n in rows}
    _audit(db, shop_id, user_id, d, "delete", before, {"reason": reason})
    for n in rows:
        db.delete(n)
    db.commit()


# ---- the owner's own money put into the shop -------------------------------------------------


def owner_money(db: Session, shop_id: uuid.UUID, user_id: uuid.UUID, data) -> dict:
    """Debit the account, credit the owner's capital: neither a sale nor profit. Taking money out
    stays the "owner drawing" expense; this is undone by a reversing entry like any move."""
    g, a = _post_owner_money(db, shop_id, user_id, data, data.date, "create")
    db.commit()
    return {"id": str(g.id), "balance": str(cash_balance(db, shop_id, a.id))}


def _post_owner_money(db, shop_id, user_id, data, day, action: str, before: dict | None = None):
    a = service.own(db, shop_id, [data.account_id])[data.account_id]
    if day:
        service.not_future(day)
    amount, note = money(data.amount), (data.note or "").strip()
    p = Posting(document_type=OWNER_MONEY, memo=note or OWNER_MEMO, at=at_for(day))
    p.debit(acc.cash_account(a.id), amount).credit(acc.SysAccount.EQUITY, amount)
    g = post(db, shop_id, user_id, p)
    record_audit(
        db,
        shop_id=shop_id,
        user_id=user_id,
        entity="owner_money",
        entity_id=g.id,
        action=action,
        before=before,
        after={"amount": str(amount), "account": str(a.id), "note": note or None},
    )
    return g, a


def _owner_group(db: Session, shop_id: uuid.UUID, group_id: uuid.UUID) -> LedgerGroup:
    g = db.get(LedgerGroup, group_id)
    if g is None or g.shop_id != shop_id or g.document_type != OWNER_MONEY:
        raise NotFound(code="owner_money_not_found")
    return g


def owner_money_out(db: Session, shop_id: uuid.UUID, group_id: uuid.UUID) -> dict:
    from app.core.clock import shop_tz

    g = _owner_group(db, shop_id, group_id)
    line = next(e for e in g.entries if e.cash_account_id is not None)
    return {
        "id": g.id,
        "account_id": line.cash_account_id,
        "amount": line.debit,
        "date": g.at.astimezone(shop_tz()).date(),
        "note": None if g.memo == OWNER_MEMO else g.memo,
        "reversed": g.reversed_by_group_id is not None,
    }


def edit_owner_money(
    db: Session, shop_id: uuid.UUID, user_id: uuid.UUID, group_id: uuid.UUID, data
) -> dict:
    """ADR-191: typed wrong — the old entry is taken back and the right one posted, on the old
    entry's own day unless another is given. One transaction: both or neither."""
    from app.modules.ledger.service import reverse

    old = owner_money_out(db, shop_id, group_id)
    if old["reversed"]:
        raise Conflict(
            code="already_reversed",
            message_en="This entry was already taken back",
            message_ur="یہ اندراج پہلے ہی واپس ہو چکا ہے",
        )
    reverse(db, shop_id, user_id, group_id, f"Corrected: {data.reason.strip()}")
    g, _ = _post_owner_money(
        db,
        shop_id,
        user_id,
        data,
        data.date or old["date"],
        "edit",
        before={
            "amount": str(old["amount"]),
            "account": str(old["account_id"]),
            "was": str(group_id),
        },
    )
    db.commit()
    return owner_money_out(db, shop_id, g.id)


# ---- money written as paid from the cash that was an old due --------------------------------


def _old_due_rows(db: Session, shop_id: uuid.UUID) -> list[tuple[Payment, Party, CashAccount]]:
    """payments out that hang on no bill: the only ones that can have been an old due"""
    rows = db.execute(
        select(Payment, Party, CashAccount)
        .join(Party, Party.id == Payment.party_id)
        .join(CashAccount, CashAccount.id == Payment.cash_account_id)
        .where(
            Payment.shop_id == shop_id,
            Payment.direction == "out",
            Payment.status == "posted",
            CashAccount.kind.not_in(service.UNCOUNTED),
        )
        .order_by(Payment.date.desc(), Payment.created_at.desc())
    ).all()
    return [(p, party, a) for p, party, a in rows if not p.allocations]


def old_dues(db: Session, shop_id: uuid.UUID) -> dict:
    rows = _old_due_rows(db, shop_id)
    return {
        "total": money(sum((p.amount for p, _, _ in rows), ZERO)),
        "rows": [
            {
                "payment_id": p.id,
                "no": p.no,
                "date": p.date,
                "party_id": party.id,
                "party": party.name,
                "account_id": a.id,
                "account": a.name,
                "amount": p.amount,
                "purpose": p.purpose,
                "notes": p.notes,
            }
            for p, party, a in rows
        ],
    }


def move_old_dues(
    db: Session, shop_id: uuid.UUID, ctx, payment_ids: list[uuid.UUID], commit: bool
) -> dict:
    """The payment is cancelled and the same amount is carried on the same khata as an old balance,
    each on the payment's own date, all or none: the person owes exactly what they owed, and the
    cash is as if nothing had left it. The preview is this same run, rolled back."""
    from app.modules.payments.service import void_payment

    able = {p.id: (p, party) for p, party, _ in _old_due_rows(db, shop_id)}
    ids = list(dict.fromkeys(payment_ids))
    if any(i not in able for i in ids):
        raise Conflict(
            code="not_an_old_due",
            message_en="One of these is on a bill or was already changed. Open the list again.",
            message_ur="ان میں سے ایک کسی بل پر ہے یا پہلے بدل چکی ہے۔ فہرست دوبارہ کھولیں۔",
        )
    touched = {able[i][0].cash_account_id for i in ids}
    before = {a: cash_balance(db, shop_id, a) for a in touched}
    total = ZERO
    for i in ids:
        p, party = able[i]
        group = db.get(LedgerGroup, p.ledger_group_id) if p.ledger_group_id else None
        at = group.at if group else None
        amount = money(p.amount)
        total += amount
        words = f"Old balance, not paid from the cash (was {p.no}, {p.date:%d-%m-%Y})"
        if p.due_date:
            words += f" · to return {p.due_date:%d-%m-%Y}"
        if p.notes:
            words += f" · {p.notes.strip()}"
        why = "Old due, not paid from the cash"
        void_payment(db, shop_id, ctx, p.id, why, commit=False, at=at)
        post_party_opening_balance(
            db, shop_id, ctx.id, party.id, amount, True, words, at=at, commit=False
        )
    db.flush()
    accounts = [
        {
            "account_id": a.id,
            "name": a.name,
            "name_ur": a.name_ur,
            "before": before[a.id],
            "after": cash_balance(db, shop_id, a.id),
        }
        for a in service.accounts_of(db, shop_id)
        if a.id in touched
    ]
    if commit:
        db.commit()
    else:
        db.rollback()
    return {"count": len(ids), "total": money(total), "accounts": accounts}
