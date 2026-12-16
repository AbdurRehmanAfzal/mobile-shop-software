"""The repairs screen in one place (shopkeepers 2026-12-16, ADR-181): which unit is in for repair and
where it is, whose it is (a customer's or the shop's own), who repairs it (the shop's people or a
lab), the len-den of repairs with how each rupee was paid, and the statistics of a period.

Read-only. Nothing is worked out a second way: what is still owed is `balances.items` (so a payment
made on the khata counts), the money that moved is the ledger's, the statistics are the repairs
audit's (`shopaudit.repairs`)."""

import datetime as dt
import uuid
from collections import Counter, defaultdict
from decimal import Decimal

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core.clock import local_date, local_day
from app.core.clock import today as shop_today
from app.db.base import ZERO
from app.db.refs import user_name
from app.modules.auth.models import User
from app.modules.devices.models import Device
from app.modules.ledger.models import CashAccount, LedgerEntry, LedgerGroup
from app.modules.ledger.service import money
from app.modules.parties.models import Party, PartyKind
from app.modules.payments.models import Payment
from app.modules.paymode.models import PaymentDetail
from app.modules.repairs.models import (
    CLOSED_STATUSES,
    DispatchStatus,
    RepairDispatch,
    RepairJob,
    RepairStatus,
)

VIEWS = ("open", "shop", "lab", "ready", "late", "done", "unfixed", "all")
# the money of repairs in the ledger; a payment to a lab or for a repair bill is a `payment`
REPAIR_DOCS = ("repair_advance", "repair_bill", "repair_lab", "repair_cost")
_CLOSED = {s.value for s in CLOSED_STATUSES}


def _digits(q: str) -> str:
    return "".join(ch for ch in q if ch.isdigit())


def _by_id(db: Session, model, ids) -> dict:
    ids = {i for i in ids if i}
    return (
        {x.id: x for x in db.scalars(select(model).where(model.id.in_(ids))).all()} if ids else {}
    )


def dues(db: Session, shop_id: uuid.UUID) -> list[dict]:
    """what is still open on repairs, either way: customers' repair bills and labs' charges"""
    from app.modules.balances.service import items

    return [r for r in items(db, shop_id, can_cost=True) if r["source"] in ("repair", "lab")]


# ---- the jobs -------------------------------------------------------------------------------------


def board(
    db: Session,
    shop_id: uuid.UUID,
    *,
    view: str = "open",
    side: str | None = None,
    q: str | None = None,
    party_id: uuid.UUID | None = None,
    lab_id: uuid.UUID | None = None,
    technician_id: uuid.UUID | None = None,
    limit: int = 200,
) -> dict:
    """the list of one filter with the count under every filter. `side`: customer | own"""
    today = shop_today()
    at_lab: dict = {
        d.job_id: d
        for d in db.scalars(
            select(RepairDispatch).where(
                RepairDispatch.shop_id == shop_id, RepairDispatch.status == DispatchStatus.AT_LAB
            )
        ).all()
    }
    stmt = select(RepairJob.id, RepairJob.status, RepairJob.party_id, RepairJob.promised_at).where(
        RepairJob.shop_id == shop_id, RepairJob.status != RepairStatus.CANCELLED
    )
    if q and (q := q.strip()):
        like, digits = f"%{q}%", _digits(q)
        stmt = stmt.outerjoin(Party, Party.id == RepairJob.party_id)
        conds = [
            RepairJob.no.ilike(like),
            RepairJob.device_desc.ilike(like),
            Party.name.ilike(like),
        ]
        if len(digits) >= 4:
            conds += [RepairJob.imei.like(f"%{digits}%"), Party.phone.like(f"%{digits}%")]
        stmt = stmt.where(or_(*conds))
    if party_id:
        stmt = stmt.where(RepairJob.party_id == party_id)
    if technician_id:
        stmt = stmt.where(RepairJob.technician_id == technician_id)
    if lab_id:
        stmt = stmt.where(
            RepairJob.id.in_(
                select(RepairDispatch.job_id).where(
                    RepairDispatch.shop_id == shop_id,
                    RepairDispatch.lab_party_id == lab_id,
                    RepairDispatch.status != DispatchStatus.CANCELLED,
                )
            )
        )
    light = db.execute(stmt.order_by(RepairJob.created_at.desc())).all()

    def in_view(r, v: str) -> bool:
        open_ = r.status not in _CLOSED
        trip = at_lab.get(r.id)
        if v == "open":
            return open_
        if v == "ready":
            return r.status == RepairStatus.REPAIRED
        if v == "lab":
            return open_ and trip is not None
        if v == "shop":
            return open_ and trip is None and r.status != RepairStatus.REPAIRED
        if v == "late":
            return open_ and bool(
                (r.promised_at and r.promised_at < today)
                or (trip and trip.expected_back and trip.expected_back < today)
            )
        if v == "done":
            return r.status == RepairStatus.DELIVERED
        if v == "unfixed":
            return r.status in (RepairStatus.RETURNED_UNREPAIRED, RepairStatus.UNCLAIMED)
        return True

    ours = [r for r in light if side is None or (r.party_id is not None) == (side == "customer")]
    picked = [r.id for r in ours if in_view(r, view)]
    return {
        "counts": {v: sum(1 for r in ours if in_view(r, v)) for v in VIEWS},
        "sides": {
            "customer": sum(1 for r in light if r.party_id is not None and in_view(r, "open")),
            "own": sum(1 for r in light if r.party_id is None and in_view(r, "open")),
        },
        "total": len(picked),
        "rows": _rows(db, shop_id, picked[:limit], at_lab, today),
    }


def _rows(db: Session, shop_id: uuid.UUID, ids: list, at_lab: dict, today: dt.date) -> list[dict]:
    if not ids:
        return []
    jobs = _by_id(db, RepairJob, ids)
    trips: dict = defaultdict(list)
    for d in db.scalars(
        select(RepairDispatch)
        .where(RepairDispatch.job_id.in_(ids), RepairDispatch.status != DispatchStatus.CANCELLED)
        .order_by(RepairDispatch.sent_on, RepairDispatch.created_at)
    ).all():
        trips[d.job_id].append(d)
    want = {j.party_id for j in jobs.values()} | {d.lab_party_id for t in trips.values() for d in t}
    parties = _by_id(db, Party, want)
    users = _by_id(db, User, {j.technician_id for j in jobs.values()})
    devices = _by_id(db, Device, {j.device_id for j in jobs.values()})
    left: dict = {}
    if any(j.status == RepairStatus.DELIVERED and j.total > j.paid for j in jobs.values()):
        left = {r["source_id"]: r["amount"] for r in dues(db, shop_id) if r["source"] == "repair"}
    out = []
    for i in ids:
        j = jobs[i]
        p, u, dev = parties.get(j.party_id), users.get(j.technician_id), devices.get(j.device_id)
        open_ = j.status not in _CLOSED
        trip = at_lab.get(j.id) if open_ else None
        last = trips[j.id][-1] if trips[j.id] else None
        lab = parties.get(last.lab_party_id) if last else None
        given = j.status == RepairStatus.DELIVERED
        bill = j.total if given or j.total > ZERO else j.estimate
        if not j.party_id:
            due = ZERO
        elif given:
            due = left.get(j.id, ZERO)
        else:
            due = money(max(ZERO, bill - j.paid)) if open_ else ZERO
        end = local_date(j.delivered_at) if j.delivered_at else today
        out.append(
            {
                "id": j.id,
                "no": j.no,
                "side": "customer" if j.party_id else "own",
                "party_id": j.party_id,
                "party_name": p.name if p else None,
                "party_phone": p.phone if p else None,
                "device_id": j.device_id,
                "device_type": dev.category if dev else j.device_type,
                "device_desc": j.device_desc,
                "imei": j.imei,
                "fault_codes": j.fault_codes or [],
                "fault_text": j.fault_text,
                "status": j.status,
                "taken_on": local_date(j.created_at),
                "days": (end - local_date(j.created_at)).days,
                "promised_at": j.promised_at,
                "overdue": open_ and j.promised_at is not None and j.promised_at < today,
                "technician_id": j.technician_id,
                "technician_name": u.name if u else None,
                "lab_id": last.lab_party_id if last else None,
                "lab_name": lab.name if lab else None,
                "lab_phone": lab.phone if lab else None,
                "at_lab": trip is not None,
                "sent_on": last.sent_on if last else None,
                "expected_back": trip.expected_back if trip else None,
                "lab_days": (today - trip.sent_on).days if trip else None,
                "lab_late": bool(trip and trip.expected_back and trip.expected_back < today),
                "bill": bill,
                "estimated": not given and not j.total > ZERO,
                "paid": j.paid,
                "due": due,
            }
        )
    return out


# ---- who gives us work, who does it ---------------------------------------------------------------


def customers(db: Session, shop_id: uuid.UUID, q: str | None = None) -> list[dict]:
    """everyone who gave something for repair: how many, what is still here, what he still owes
    for repairs (`due`) and his whole khata (`balance`)"""
    by: dict = defaultdict(list)
    for j in db.scalars(
        select(RepairJob)
        .where(
            RepairJob.shop_id == shop_id,
            RepairJob.party_id.is_not(None),
            RepairJob.status != RepairStatus.CANCELLED,
        )
        .order_by(RepairJob.created_at)
    ).all():
        by[j.party_id].append(j)
    parties = _by_id(db, Party, by)
    owed: dict = defaultdict(lambda: ZERO)
    for r in dues(db, shop_id):
        if r["source"] == "repair":
            owed[r["party_id"]] += r["amount"]
    ql, digits = (q or "").strip().lower(), _digits(q or "")
    out = []
    for pid, jobs in by.items():
        p = parties[pid]
        if ql and ql not in p.name.lower() and not (digits and digits in (p.phone or "")):
            continue
        last = jobs[-1]
        out.append(
            {
                "party_id": pid,
                "name": p.name,
                "phone": p.phone,
                "jobs": len(jobs),
                "open": sum(1 for j in jobs if j.status not in _CLOSED),
                "ready": sum(1 for j in jobs if j.status == RepairStatus.REPAIRED),
                "billed": money(
                    sum((j.total for j in jobs if j.status == RepairStatus.DELIVERED), ZERO)
                ),
                "due": money(owed[pid]),
                "balance": money(p.balance or ZERO),
                "last_on": local_date(last.created_at),
                "last_device": last.device_desc,
            }
        )
    out.sort(key=lambda r: (-r["open"], -r["due"], -r["last_on"].toordinal(), r["name"]))
    return out


def staff(db: Session, shop_id: uuid.UUID, organisation_id: uuid.UUID) -> dict:
    """the shop's own people who repair, with what each has in hand; and the jobs nobody has yet"""
    from app.modules.repairs.service import technicians

    away = set(
        db.scalars(
            select(RepairDispatch.job_id).where(
                RepairDispatch.shop_id == shop_id, RepairDispatch.status == DispatchStatus.AT_LAB
            )
        ).all()
    )
    by: dict = defaultdict(Counter)
    today = shop_today()
    for i, st, tech, promised in db.execute(
        select(
            RepairJob.id, RepairJob.status, RepairJob.technician_id, RepairJob.promised_at
        ).where(RepairJob.shop_id == shop_id, RepairJob.status != RepairStatus.CANCELLED)
    ).all():
        c = by[tech]
        c["jobs"] += 1
        if st not in _CLOSED:
            c["open"] += 1
            c["late"] += int(bool(promised and promised < today))
            c["loose"] += int(i not in away and st != RepairStatus.REPAIRED)
        c["ready"] += int(st == RepairStatus.REPAIRED)
        c["done"] += int(st == RepairStatus.DELIVERED)
        c["not_fixed"] += int(st == RepairStatus.RETURNED_UNREPAIRED)
    people = technicians(db, organisation_id)
    known = {p["id"] for p in people}
    # someone who left, or whose role changed, still has his record
    people += [
        {"id": i, "name": user_name(db, i) or "—", "role": None} for i in by if i and i not in known
    ]
    keys = ("jobs", "open", "ready", "late", "done", "not_fixed")
    return {
        "people": [{**p, **{k: by[p["id"]][k] for k in keys}} for p in people],
        "nobody": by[None]["loose"],
    }


# ---- len-den of repairs ---------------------------------------------------------------------------


def money_in_out(
    db: Session, shop_id: uuid.UUID, d_from: dt.date, d_to: dt.date, *, can_cost: bool
) -> dict:
    """what is still owed on repairs either way, and every rupee that moved for repairs in the
    period with how it was paid. What labs get is a cost: only with VIEW_COST."""
    open_ = [r for r in dues(db, shop_id) if can_cost or r["source"] == "repair"]
    jobs = _by_id(db, RepairJob, {r["source_id"] for r in open_})
    owed = [
        {
            "side": "lab" if r["source"] == "lab" else "customer",
            "party_id": r["party_id"],
            "party_name": r["party_name"],
            "party_phone": r["party_phone"],
            "job_id": r["source_id"],
            "no": r["no"],
            "device_desc": jobs[r["source_id"]].device_desc if r["source_id"] in jobs else None,
            "date": r["date"],
            "total": r["total"],
            "paid": r["paid"],
            "left": r["amount"],
        }
        for r in open_
    ]
    owed.sort(key=lambda r: r["date"] or dt.date.min)
    entries = _entries(db, shop_id, d_from, d_to, can_cost)

    def left(side: str) -> Decimal:
        return money(sum((r["left"] for r in owed if r["side"] == side), ZERO))

    came = money(sum((r["amount"] for r in entries if r["side"] == "in"), ZERO))
    went = money(-sum((r["amount"] for r in entries if r["side"] == "out"), ZERO))
    by_method: dict = defaultdict(lambda: {"in": ZERO, "out": ZERO})
    for r in entries:
        by_method[r["method"]][r["side"]] += r["amount"] if r["side"] == "in" else -r["amount"]
    return {
        "to_get": left("customer"),
        "to_give": left("lab") if can_cost else None,
        "came_in": came,
        "went_out": went if can_cost else None,
        "methods": [{"method": m, **v} for m, v in sorted(by_method.items())],
        "owed": owed,
        "entries": entries,
    }


def _entries(
    db: Session, shop_id: uuid.UUID, d_from: dt.date, d_to: dt.date, can_cost: bool
) -> list[dict]:
    """`side` in = from customers, out = to labs; an undone entry stays on its side with the
    opposite sign, so the totals are what really stayed in the till"""
    accounts = {
        a.id: a for a in db.scalars(select(CashAccount).where(CashAccount.shop_id == shop_id)).all()
    }
    details = {
        (d.document_type, d.document_id): d
        for d in db.scalars(
            select(PaymentDetail).where(
                PaymentDetail.shop_id == shop_id,
                PaymentDetail.document_type.in_([*REPAIR_DOCS, "payment"]),
            )
        ).all()
    }
    found = db.execute(
        select(LedgerEntry, LedgerGroup)
        .join(LedgerGroup, LedgerGroup.id == LedgerEntry.group_id)
        .where(
            LedgerEntry.shop_id == shop_id,
            LedgerEntry.cash_account_id.is_not(None),
            LedgerGroup.document_type.in_([*REPAIR_DOCS, *(f"reversal:{d}" for d in REPAIR_DOCS)]),
            local_day(LedgerEntry.at) >= d_from,
            local_day(LedgerEntry.at) <= d_to,
        )
    ).all()
    trips = _by_id(
        db,
        RepairDispatch,
        {g.document_id for _, g in found if g.document_type.endswith("repair_lab")},
    )
    jobs = _by_id(
        db, RepairJob, {g.document_id for _, g in found} | {t.job_id for t in trips.values()}
    )

    def row(at, kind, side, amount, party_id, job, no, detail, account, **extra) -> dict:
        return {
            "at": at,
            "kind": kind,
            "side": side,
            "amount": money(amount),
            "party_id": party_id,
            "job_id": job.id if job else None,
            "no": job.no if job else no,
            "device_desc": job.device_desc if job else None,
            "method": detail.method if detail else (account.kind if account else "cash"),
            "bank": detail.bank if detail else None,
            "reference": detail.reference if detail else None,
            "account": account.name if account else None,
            "undone": False,
            "payment_id": None,
            **extra,
        }

    rows = []
    for e, g in found:
        doc = g.document_type.removeprefix("reversal:")
        trip = trips.get(g.document_id) if doc == "repair_lab" else None
        job = jobs.get(trip.job_id if trip else g.document_id)
        rows.append(
            row(
                e.at,
                doc,
                "in" if doc in ("repair_advance", "repair_bill") else "out",
                e.debit - e.credit,
                trip.lab_party_id if trip else (job.party_id if job else None),
                job,
                None,
                details.get((doc, g.document_id)),
                accounts.get(e.cash_account_id),
                undone=doc != g.document_type,
            )
        )
    # paid later: to a lab's khata, or a customer's payment put on a repair bill
    labs = {
        p.id
        for p in db.scalars(select(Party).where(Party.shop_id == shop_id)).all()
        if PartyKind.TECHNICIAN in (p.kinds or [])
    }
    for p in db.scalars(
        select(Payment).where(
            Payment.shop_id == shop_id,
            Payment.status == "posted",
            Payment.purpose == "bill",
            Payment.date >= d_from,
            Payment.date <= d_to,
        )
    ).all():
        on = [a for a in (p.allocations or []) if a.get("document_type") == "repair"]
        other = sum(
            (Decimal(a["amount"]) for a in (p.allocations or []) if a not in on), ZERO
        )  # a lab that also sold the shop something: that part paid its purchase bill
        to_lab = p.party_id in labs and p.direction == "out"
        amount = -(p.amount - other) if to_lab else sum((Decimal(a["amount"]) for a in on), ZERO)
        if amount == ZERO:
            continue
        rows.append(
            row(
                p.created_at
                if local_date(p.created_at) == p.date
                else dt.datetime.combine(p.date, dt.time(12), dt.UTC),
                "paid_lab" if to_lab else "paid_bill",
                "out" if to_lab else "in",
                amount,
                p.party_id,
                db.get(RepairJob, uuid.UUID(on[0]["document_id"])) if len(on) == 1 else None,
                p.no,
                details.get(("payment", p.id)),
                accounts.get(p.cash_account_id),
                payment_id=p.id,
            )
        )
    if not can_cost:
        rows = [r for r in rows if r["side"] == "in"]
    names = _by_id(db, Party, {r["party_id"] for r in rows})
    for r in rows:
        r["party_name"] = names[r["party_id"]].name if r["party_id"] in names else None
    rows.sort(key=lambda r: r["at"].replace(tzinfo=None), reverse=True)
    return rows


# ---- statistics -----------------------------------------------------------------------------------


def stats(
    db: Session, shop_id: uuid.UUID, d_from: dt.date, d_to: dt.date, *, can_cost: bool
) -> dict:
    """the repairs audit's figures of the period, with whose and what kind the units were"""
    from app.core.periods import resolve
    from app.modules.shopaudit.repairs import repairs

    out = repairs(db, shop_id, resolve("custom", d_from, d_to), can_cost=can_cost)
    came = [
        j
        for j in db.scalars(
            select(RepairJob).where(
                RepairJob.shop_id == shop_id, RepairJob.status != RepairStatus.CANCELLED
            )
        ).all()
        if d_from <= local_date(j.created_at) <= d_to
    ]
    devices = _by_id(db, Device, {j.device_id for j in came})
    parties = _by_id(db, Party, {j.party_id for j in came})
    kinds = Counter(
        (devices[j.device_id].category if j.device_id in devices else j.device_type) or "unsaid"
        for j in came
    )
    best = Counter(j.party_id for j in came if j.party_id)
    out["sides"] = {
        "customer": sum(1 for j in came if j.party_id),
        "own": sum(1 for j in came if not j.party_id),
    }
    out["kinds"] = [{"kind": k, "count": n} for k, n in kinds.most_common()]
    out["customers"] = [
        {"party_id": i, "name": parties[i].name, "count": n} for i, n in best.most_common(8)
    ]
    return out
