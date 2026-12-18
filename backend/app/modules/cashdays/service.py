"""Cash and bank day by day, in the shopkeeper's own words (shopkeepers 2026-12-17, ADR-188):
what was there in the morning, what came in, what went out, what should be there, what was counted.

Everything read here is derived: the ledger gives a day's opening, in and out; `day_closes` the
count at night (ADR-177: a note, never a posting); `cash_notebook` the days from before the
software. So opening + in − out is always the next line, for one account and for all together.

A deleted entry and its reversal meet in the same place with opposite signs, so money that never
moved is in neither "came in" nor "went out". Money moved between the shop's own accounts shows on
each account and not in the figures of all of them together.
"""

import datetime as dt
import uuid
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.clock import local_date, local_day
from app.core.clock import today as shop_today
from app.core.errors import Conflict, NotFound, ValidationFailed
from app.db.base import ZERO
from app.db.refs import user_name
from app.modules.cashdays.models import CashNotebookDay
from app.modules.expenses import service as closes
from app.modules.expenses.models import DayClose
from app.modules.expenses.schemas import DayCloseIn
from app.modules.ledger.models import CashAccount, LedgerEntry, LedgerGroup
from app.modules.ledger.service import money
from app.modules.reports.service import came_key, went_key

REV = "reversal:"
# a cheque in hand or money on its way from abroad is not counted in the drawer at night
UNCOUNTED = {"cheque", "remittance"}


def split(doc: str, dr: Decimal, cr: Decimal) -> tuple[Decimal, Decimal]:
    """(came in, went out) of a movement; a reversal takes back what its original said"""
    return (money(-cr), money(-dr)) if doc.startswith(REV) else (money(dr), money(cr))


def accounts_of(db: Session, shop_id: uuid.UUID) -> list[CashAccount]:
    return list(
        db.scalars(
            select(CashAccount)
            .where(CashAccount.shop_id == shop_id)
            .order_by(CashAccount.is_default.desc(), CashAccount.created_at)
        ).all()
    )


def own(db: Session, shop_id: uuid.UUID, ids: list[uuid.UUID]) -> dict[uuid.UUID, CashAccount]:
    """these accounts of the shop, each named once"""
    if len(ids) != len(set(ids)):
        raise ValidationFailed(code="account_twice")
    rows = db.scalars(
        select(CashAccount).where(
            CashAccount.shop_id == shop_id,
            CashAccount.id.in_(ids),
            CashAccount.is_active.is_(True),
        )
    ).all()
    if len(rows) != len(ids):
        raise NotFound(code="cash_account_not_found")
    return {a.id: a for a in rows}


def not_future(day: dt.date) -> None:
    if day > shop_today():
        raise ValidationFailed(
            code="future_date",
            message_en="This day has not come yet",
            message_ur="یہ دن ابھی نہیں آیا",
        )


def as_date(v) -> dt.date:
    return v if isinstance(v, dt.date) else dt.date.fromisoformat(str(v)[:10])


def _is_move(doc: str) -> bool:
    return doc.removeprefix(REV) == "transfer"


class _Books:
    """one read of everything the day figures are made of"""

    def __init__(
        self, db: Session, shop_id: uuid.UUID, upto: dt.date, account_id: uuid.UUID | None = None
    ):
        self.db = db
        self.one = account_id is not None
        self.accounts = [
            a for a in accounts_of(db, shop_id) if account_id is None or a.id == account_id
        ]
        if self.one and not self.accounts:
            raise NotFound(code="cash_account_not_found")
        ids = {a.id for a in self.accounts}
        # an account's first day here: opened, its opening balance, or an older entry
        self.start = {
            a.id: min(local_date(a.created_at), a.opening_date or dt.date.max)
            for a in self.accounts
        }
        self.moves: dict[tuple[uuid.UUID, dt.date], list] = {}
        day = local_day(LedgerEntry.at)
        for aid, d, doc, dr, cr in db.execute(
            select(
                LedgerEntry.cash_account_id,
                day,
                LedgerGroup.document_type,
                func.coalesce(func.sum(LedgerEntry.debit), 0),
                func.coalesce(func.sum(LedgerEntry.credit), 0),
            )
            .join(LedgerGroup, LedgerGroup.id == LedgerEntry.group_id)
            .where(
                LedgerEntry.shop_id == shop_id,
                LedgerEntry.cash_account_id.in_(ids),
                day <= upto,
            )
            .group_by(LedgerEntry.cash_account_id, day, LedgerGroup.document_type)
        ).all():
            self.moves.setdefault((aid, as_date(d)), []).append((doc, money(dr), money(cr)))
        self.closes = {
            (c.cash_account_id, c.date): c
            for c in db.scalars(
                select(DayClose).where(
                    DayClose.shop_id == shop_id,
                    DayClose.date <= upto,
                    DayClose.cash_account_id.in_(ids),
                )
            ).all()
        }
        for aid, d in (*self.moves, *self.closes):
            self.start[aid] = min(self.start[aid], d)
        self.notes = {
            (n.cash_account_id, n.date): n
            for n in db.scalars(
                select(CashNotebookDay).where(
                    CashNotebookDay.shop_id == shop_id,
                    CashNotebookDay.date <= upto,
                    CashNotebookDay.cash_account_id.in_(ids),
                )
            ).all()
        }
        self.dates = {d for _, d in (*self.moves, *self.closes, *self.notes)}
        self._names: dict[uuid.UUID, str | None] = {}

    def who(self, user_id: uuid.UUID | None) -> str | None:
        if user_id is None:
            return None
        if user_id not in self._names:
            self._names[user_id] = user_name(self.db, user_id)
        return self._names[user_id]

    def net(self, account_id: uuid.UUID, day: dt.date) -> Decimal:
        return sum((dr - cr for _, dr, cr in self.moves.get((account_id, day), [])), ZERO)

    def opening(self, a: CashAccount, day: dt.date) -> Decimal:
        """what the account held when the day began"""
        before = (self.net(aid, d) for aid, d in self.moves if aid == a.id and d < day)
        return money(a.opening_balance + sum(before, ZERO))

    def account_day(self, a: CashAccount, day: dt.date, opening: Decimal) -> dict | None:
        ms = self.moves.get((a.id, day))
        c, n = self.closes.get((a.id, day)), self.notes.get((a.id, day))
        row = {
            "account_id": a.id,
            "name": a.name,
            "name_ur": a.name_ur,
            "kind": a.kind,
            "countable": a.kind not in UNCOUNTED,
        }
        if n is not None and not ms and c is None:
            expected = money(n.opening + n.cash_in - n.cash_out)
            return row | {
                "opening": n.opening,
                "cash_in": n.cash_in,
                "cash_out": n.cash_out,
                "moved": (ZERO, ZERO),
                "expected": expected,
                "counted": n.closing,
                "difference": money(n.closing - expected),
                "notebook": True,
                "notes": n.notes,
                "closed_by": self.who(n.written_by),
                "closed_at": n.written_at,
            }
        if day < self.start[a.id] or (not a.is_active and not ms and c is None):
            return None
        came = went = moved_in = moved_out = ZERO
        for doc, dr, cr in ms or []:
            i, o = split(doc, dr, cr)
            came, went = came + i, went + o
            if _is_move(doc):
                moved_in, moved_out = moved_in + i, moved_out + o
        expected = money(opening + came - went)
        counted = c.counted if c else n.closing if n else None
        return row | {
            "opening": opening,
            "cash_in": money(came),
            "cash_out": money(went),
            "moved": (moved_in, moved_out),
            "expected": expected,
            "counted": counted,
            "difference": None if counted is None else money(counted - expected),
            # an entry of that day was made, corrected or deleted after it was counted
            "changed": c is not None and c.expected != expected,
            "close_id": c.id if c else None,
            "notes": c.notes if c else None,
            "closed_by": self.who(c.closed_by) if c else None,
            "closed_at": c.closed_at if c else None,
        }

    def day(self, day: dt.date, openings: dict[uuid.UUID, Decimal] | None = None) -> dict:
        rows = []
        for a in self.accounts:
            start = openings[a.id] if openings else self.opening(a, day)
            if r := self.account_day(a, day, start):
                rows.append(r)

        def add(key: str, of: list[dict]) -> Decimal:
            return money(sum((r[key] for r in of), ZERO))

        # moves between the shop's own accounts are on each account, not in all of them together
        both = [] if self.one else [r["moved"] for r in rows]
        counted = [r for r in rows if r["counted"] is not None]
        waiting = [
            r
            for r in rows
            if r["countable"]
            and r["counted"] is None
            and any(r[k] != ZERO for k in ("expected", "cash_in", "cash_out"))
        ]
        if counted and not waiting and all(r.get("notebook") for r in counted):
            status = "notebook"
        else:
            status = "open" if not counted else "part" if waiting else "closed"
        return {
            "date": day,
            "opening": add("opening", rows),
            "cash_in": money(add("cash_in", rows) - sum((m[0] for m in both), ZERO)),
            "cash_out": money(add("cash_out", rows) - sum((m[1] for m in both), ZERO)),
            "expected": add("expected", rows),
            "counted": add("counted", counted) if counted else None,
            "difference": add("difference", counted) if counted else None,
            "status": status,
            "changed": any(r.get("changed") for r in rows),
            "accounts": rows,
        }

    def reasons(self, d_from: dt.date, d_to: dt.date) -> tuple[dict, dict]:
        """what it came in for and what it went out for"""
        came: dict[str, Decimal] = {}
        went: dict[str, Decimal] = {}
        for (_, d), ms in self.moves.items():
            if not d_from <= d <= d_to:
                continue
            for doc, dr, cr in ms:
                if _is_move(doc) and not self.one:
                    continue
                i, o = split(doc, dr, cr)
                base = doc.removeprefix(REV)
                for out, key, v in ((came, came_key(base), i), (went, went_key(base), o)):
                    out[key] = money(out.get(key, ZERO) + v)
        return (
            {k: v for k, v in came.items() if v != ZERO},
            {k: v for k, v in went.items() if v != ZERO},
        )


def days(
    db: Session,
    shop_id: uuid.UUID,
    d_from: dt.date | None,
    d_to: dt.date | None,
    account_id: uuid.UUID | None = None,
) -> dict:
    today = shop_today()
    d_to = min(d_to or today, today)
    b = _Books(db, shop_id, d_to, account_id)
    started = min([*b.start.values(), *b.dates, today])
    d_from = min(d_from or started, d_to)
    run = {a.id: b.opening(a, d_from) for a in b.accounts}
    first = dict(run)
    dates = {d for d in b.dates if d >= d_from} | ({today} if d_to == today else set())
    rows = []
    for d in sorted(dates):
        rows.append(b.day(d, run))
        for a in b.accounts:
            run[a.id] = money(run[a.id] + b.net(a.id, d))

    spans, total_in, total_out = [], ZERO, ZERO
    for a in b.accounts:
        came = went = ZERO
        for (aid, d), ms in b.moves.items():
            if aid != a.id or d < d_from:
                continue
            for doc, dr, cr in ms:
                i, o = split(doc, dr, cr)
                came, went = came + i, went + o
                if b.one or not _is_move(doc):
                    total_in, total_out = total_in + i, total_out + o
        if not a.is_active and came == went == first[a.id] == ZERO:
            continue
        counts = [c for (aid, _), c in b.closes.items() if aid == a.id]
        last = max(counts, key=lambda c: c.date, default=None)
        spans.append(
            {
                "account_id": a.id,
                "name": a.name,
                "name_ur": a.name_ur,
                "kind": a.kind,
                "is_default": a.is_default,
                "countable": a.kind not in UNCOUNTED,
                "opening": first[a.id],
                "cash_in": money(came),
                "cash_out": money(went),
                "closing": run[a.id],
                "last_count": last.counted if last else None,
                "last_count_date": last.date if last else None,
            }
        )
    came_in, went_out = b.reasons(d_from, d_to)
    noted = [r for d in rows for r in d["accounts"] if r.get("notebook")]
    return {
        "date_from": d_from,
        "date_to": d_to,
        "started": started,
        "totals": {
            "opening": money(sum((s["opening"] for s in spans), ZERO)),
            "cash_in": money(total_in),
            "cash_out": money(total_out),
            "expected": money(sum((s["closing"] for s in spans), ZERO)),
        },
        "days_closed": sum(1 for r in rows if r["status"] == "closed"),
        "days_open": sum(1 for r in rows if r["status"] in ("open", "part") and r["date"] < today),
        "came_in": came_in,
        "went_out": went_out,
        "accounts": spans,
        # the notebook's days are no part of the balances above, so they are added up apart
        "notebook": {
            "days": sum(1 for d in rows if any(r.get("notebook") for r in d["accounts"])),
            "cash_in": money(sum((r["cash_in"] for r in noted), ZERO)),
            "cash_out": money(sum((r["cash_out"] for r in noted), ZERO)),
        },
        "days": rows[::-1],
    }


def day(db: Session, shop_id: uuid.UUID, d: dt.date) -> dict:
    """one day: each account, where the money came from and went, and every entry"""
    not_future(d)
    b = _Books(db, shop_id, d)
    came_in, went_out = b.reasons(d, d)
    names = {a.id: a for a in b.accounts}
    found = db.execute(
        select(LedgerEntry, LedgerGroup)
        .join(LedgerGroup, LedgerGroup.id == LedgerEntry.group_id)
        .where(
            LedgerEntry.shop_id == shop_id,
            LedgerEntry.cash_account_id.is_not(None),
            local_day(LedgerEntry.at) == d,
        )
        .order_by(LedgerEntry.at.desc(), LedgerEntry.seq)
    ).all()
    here = {g.id for _, g in found}
    entries = []
    for e, g in found:
        # made and deleted on the same day: it never happened, for the cash
        if g.reversed_by_group_id in here or g.reverses_group_id in here:
            continue
        i, o = split(g.document_type, e.debit, e.credit)
        base = g.document_type.removeprefix(REV)
        a = names[e.cash_account_id]
        entries.append(
            {
                "entry_id": e.id,
                "group_id": g.id,
                "at": e.at,
                "account_id": a.id,
                "account": a.name,
                "account_ur": a.name_ur or a.name,
                "document_type": g.document_type,
                "document_id": g.document_id,
                "text": e.memo or g.memo,
                "reason": came_key(base) if i != ZERO else went_key(base),
                "cash_in": i,
                "cash_out": o,
                "undone": bool(g.reverses_group_id or g.reversed_by_group_id),
            }
        )
    previous = {}
    for a in b.accounts:
        known = {x: n.closing for (aid, x), n in b.notes.items() if aid == a.id and x < d}
        known |= {x: c.counted for (aid, x), c in b.closes.items() if aid == a.id and x < d}
        if known:
            previous[a.id] = known[max(known)]
    return {
        "day": b.day(d),
        "came_in": came_in,
        "went_out": went_out,
        "entries": entries,
        "lines": [
            {"account_id": aid, **ln}
            for (aid, x), n in b.notes.items()
            if x == d
            for ln in n.lines or []
        ],
        "previous": previous,
    }


# ---- closing a day: every account at once ---------------------------------------------------


def close(db: Session, shop_id: uuid.UUID, ctx, data) -> dict:
    """The counts of one evening, all accounts together or none. An account already closed that
    day is counted again (owner / manager, as ADR-177 has it)."""
    d = data.date or shop_today()
    not_future(d)
    ids = [r.account_id for r in data.rows]
    own(db, shop_id, ids)
    done = {
        c.cash_account_id: c.id
        for c in db.scalars(
            select(DayClose).where(
                DayClose.shop_id == shop_id, DayClose.date == d, DayClose.cash_account_id.in_(ids)
            )
        ).all()
    }
    notes = (data.notes or "").strip() or None
    for r in data.rows:
        if cid := done.get(r.account_id):
            closes.recount_day(db, shop_id, ctx, cid, r.counted, notes, commit=False)
        else:
            row = DayCloseIn(date=d, cash_account_id=r.account_id, counted=r.counted, notes=notes)
            closes.close_day(db, shop_id, ctx.id, row, commit=False)
    db.commit()
    return day(db, shop_id, d)


def reopen(db: Session, shop_id: uuid.UUID, ctx, d: dt.date, reason: str) -> None:
    ids = db.scalars(
        select(DayClose.id).where(DayClose.shop_id == shop_id, DayClose.date == d)
    ).all()
    if not ids:
        raise NotFound(code="day_close_not_found")
    for cid in ids:
        closes.reopen_day(db, shop_id, ctx, cid, reason, commit=False)
    db.commit()


def busy_account(
    db: Session, shop_id: uuid.UUID, ids: list[uuid.UUID], d: dt.date
) -> uuid.UUID | None:
    """an account the books already know that day of: it is closed, not copied from the notebook"""
    return db.scalar(
        select(LedgerEntry.cash_account_id).where(
            LedgerEntry.shop_id == shop_id,
            LedgerEntry.cash_account_id.in_(ids),
            local_day(LedgerEntry.at) == d,
        )
    ) or db.scalar(
        select(DayClose.cash_account_id).where(
            DayClose.shop_id == shop_id, DayClose.cash_account_id.in_(ids), DayClose.date == d
        )
    )


def books_have_day(a: CashAccount) -> Conflict:
    return Conflict(
        code="books_have_day",
        message_en=(
            f"The software already has this day for {a.name}. "
            "Close the day instead of writing it from the notebook."
        ),
        message_ur=(
            f"{a.name_ur or a.name} کا یہ دن سافٹ ویئر میں پہلے سے ہے۔ "
            "کاپی سے لکھنے کے بجائے دن بند کریں۔"
        ),
    )
