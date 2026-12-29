"""The shop's own people on an expense (owner 2026-12-15, ADR-179).

* **Who works here** — one list: the staff logins of this shop and the helpers without a login (a
  person of the shop with the kind ``staff``). A salary or an advance says whose it is.
* **Spent from his own pocket** — "bring this, I will give you the money later": the expense is the
  shop's, but no cash of the shop moved, so it is posted Dr the expense, Cr *his khata*. The shop
  then owes him, exactly like any other person it owes, and giving the money back is an ordinary
  payment to him. A login's khata is a person row linked by ``parties.user_id``, made when first
  needed.
* **A claim** — a staff member without the expenses right writes what he spent himself; it is a
  request and posts nothing until the owner / manager says yes (then it is the expense above).

A person is named by a reference: ``user:<id>`` for a login, ``party:<id>`` for a helper.
"""

import uuid
from decimal import Decimal

from sqlalchemy import String, cast, func, select
from sqlalchemy.orm import Session

from app.core.clock import today as shop_today
from app.core.errors import Conflict, NotFound, ValidationFailed
from app.core.permissions import Role
from app.db.base import ZERO, utcnow
from app.modules.audit.service import record_audit
from app.modules.auth.models import User, UserShop
from app.modules.expenses.models import Expense, ExpenseCategory, StaffClaim
from app.modules.ledger.service import money
from app.modules.parties.models import Party, PartyKind

PAY_KEYS = ("salary", "advance")
OWNER_MSG = {
    "code": "owner_is_not_staff",
    "message_en": "This is the owner. What the owner spends himself is his own money in the shop, not money the shop owes to staff",
    "message_ur": "یہ مالک ہیں۔ مالک اپنی جیب سے جو خرچ کرے وہ دکان میں ان کا اپنا پیسہ ہے، عملے کا قرض نہیں",
}


def _given(db: Session, shop_id: uuid.UUID) -> tuple[dict, dict]:
    """salary and advance written this month, per login and per helper"""
    users: dict[uuid.UUID, Decimal] = {}
    parties: dict[uuid.UUID, Decimal] = {}
    for uid, pid, total in db.execute(
        select(Expense.staff_user_id, Expense.party_id, func.sum(Expense.amount))
        .where(
            Expense.shop_id == shop_id,
            Expense.status != "voided",
            Expense.category_key.in_(PAY_KEYS),
            Expense.date >= shop_today().replace(day=1),
        )
        .group_by(Expense.staff_user_id, Expense.party_id)
    ).all():
        if uid is not None:
            users[uid] = users.get(uid, ZERO) + money(total)
        elif pid is not None:
            parties[pid] = parties.get(pid, ZERO) + money(total)
    return users, parties


def people(db: Session, shop_id: uuid.UUID) -> list[dict]:
    """who works here, with what the shop owes each and what he was given this month"""
    users = db.scalars(
        select(User)
        .join(UserShop, UserShop.user_id == User.id)
        .where(UserShop.shop_id == shop_id, User.is_active.is_(True), User.role != Role.OWNER)
        .order_by(User.name)
    ).all()
    helpers = db.scalars(
        select(Party)
        .where(
            Party.shop_id == shop_id,
            Party.is_active.is_(True),
            Party.user_id.is_(None),
            # the kinds list is tiny and JSON containment is dialect-specific (as in the people list)
            cast(Party.kinds, String).like(f'%"{PartyKind.STAFF.value}"%'),
        )
        .order_by(Party.name)
    ).all()
    khata = {
        p.user_id: p
        for p in db.scalars(
            select(Party).where(Party.shop_id == shop_id, Party.user_id.is_not(None))
        ).all()
    }
    by_user, by_party = _given(db, shop_id)

    def row(ref: str, who, role: str | None, party: Party | None, given: Decimal) -> dict:
        return {
            "ref": ref,
            "name": who.name,
            "phone": who.phone,
            "role": role,
            "party_id": party.id if party else None,
            "owed": money(max(-party.balance, ZERO)) if party else ZERO,
            "given_this_month": money(given),
        }

    return [
        row(f"user:{u.id}", u, u.role, khata.get(u.id), by_user.get(u.id, ZERO)) for u in users
    ] + [row(f"party:{p.id}", p, None, p, by_party.get(p.id, ZERO)) for p in helpers]


def add_person(
    db: Session, shop_id: uuid.UUID, user_id: uuid.UUID, name: str, phone: str | None
) -> dict:
    """a helper without a login, named right where his salary is being written"""
    from app.modules.parties.schemas import PartyCreate
    from app.modules.parties.service import create_party

    name = " ".join(name.split())
    if any(p["name"].casefold() == name.casefold() for p in people(db, shop_id)):
        raise Conflict(
            code="staff_exists",
            message_en="This name is already in the staff list",
            message_ur="یہ نام عملے کی فہرست میں پہلے سے ہے",
        )
    p = create_party(
        db, shop_id, user_id, PartyCreate(name=name, phone=phone, kinds=[PartyKind.STAFF])
    )
    return next(x for x in people(db, shop_id) if x["ref"] == f"party:{p.id}")


def resolve(db: Session, shop_id: uuid.UUID, ref: str) -> tuple[User | None, Party | None]:
    """the login or the helper behind a reference, of this shop only"""
    kind, _, raw = ref.partition(":")
    try:
        rid = uuid.UUID(raw)
    except ValueError:
        raise NotFound(code="staff_not_found") from None
    if kind == "user":
        u = db.get(User, rid)
        here = u is not None and db.scalar(
            select(UserShop.user_id).where(UserShop.user_id == rid, UserShop.shop_id == shop_id)
        )
        if here and u.role == Role.OWNER:
            raise ValidationFailed(**OWNER_MSG)
        if here:
            return u, None
    elif kind == "party":
        p = db.get(Party, rid)
        if p is not None and p.shop_id == shop_id and PartyKind.STAFF in (p.kinds or []):
            return None, p
    raise NotFound(code="staff_not_found")


def khata_of(db: Session, shop_id: uuid.UUID, user: User) -> Party:
    """The person row that is this login's khata; made (or found by his number) when first needed.
    Caller commits."""
    p = db.scalar(select(Party).where(Party.shop_id == shop_id, Party.user_id == user.id))
    if p is None and user.phone:
        p = db.scalar(
            select(Party).where(
                Party.shop_id == shop_id, Party.phone == user.phone, Party.user_id.is_(None)
            )
        )
        if p is not None:  # he already has a khata here (he bought something): the same one
            p.user_id = user.id
            if PartyKind.STAFF not in (p.kinds or []):
                p.kinds = [*(p.kinds or []), PartyKind.STAFF.value]
    if p is None:
        p = Party(
            shop_id=shop_id,
            name=user.name,
            phone=user.phone,
            kinds=[PartyKind.STAFF.value],
            user_id=user.id,
        )
        db.add(p)
    p.is_active = True
    db.flush()
    return p


def payer(db: Session, shop_id: uuid.UUID, ref: str) -> Party:
    """whose khata an own-pocket expense goes on"""
    user, party = resolve(db, shop_id, ref)
    return party if party is not None else khata_of(db, shop_id, user)


# ---- claims ---------------------------------------------------------------------------------


def _category(db: Session, shop_id: uuid.UUID, category_id: uuid.UUID) -> ExpenseCategory:
    c = db.get(ExpenseCategory, category_id)
    if c is None or c.shop_id not in (None, shop_id) or not c.is_active:
        raise NotFound(code="category_not_found")
    if c.key in (*PAY_KEYS, "owner_drawing"):
        raise ValidationFailed(
            code="claim_category",
            message_en="Salary, advance and owner drawing are written by the owner",
            message_ur="تنخواہ، ایڈوانس اور مالک کے نکالے پیسے مالک خود لکھتا ہے",
        )
    return c


def claim_out(db: Session, c: StaffClaim) -> dict:
    u = db.get(User, c.user_id)
    cat = db.get(ExpenseCategory, c.category_id)
    e = db.get(Expense, c.expense_id) if c.expense_id else None
    return {
        "id": c.id,
        "staff_name": u.name if u else "",
        "category_id": c.category_id,
        "category_name": cat.name if cat else "",
        "category_name_ur": cat.name_ur if cat else None,
        "amount": c.amount,
        "date": c.date,
        "description": c.description,
        # an accepted one whose expense was deleted later counts for nothing any more
        "status": "deleted" if e is not None and e.status == "voided" else c.status,
        "reason": c.reason,
        "expense_no": e.no if e else None,
        "created_at": c.created_at,
    }


def add_claim(db: Session, shop_id: uuid.UUID, user: User, data) -> dict:
    if user.role == Role.OWNER:
        raise ValidationFailed(**OWNER_MSG)
    day = data.date or shop_today()
    if day > shop_today():
        raise ValidationFailed(
            code="future_date",
            message_en="The date cannot be later than today",
            message_ur="تاریخ آج کے بعد کی نہیں ہو سکتی",
        )
    c = StaffClaim(
        shop_id=shop_id,
        user_id=user.id,
        category_id=_category(db, shop_id, data.category_id).id,
        amount=money(data.amount),
        date=day,
        description=(data.description or "").strip() or None,
    )
    db.add(c)
    db.commit()
    return claim_out(db, c)


def my_claims(db: Session, shop_id: uuid.UUID, user: User) -> dict:
    rows = db.scalars(
        select(StaffClaim)
        .where(StaffClaim.shop_id == shop_id, StaffClaim.user_id == user.id)
        .order_by(StaffClaim.created_at.desc())
        .limit(100)
    ).all()
    khata = db.scalar(select(Party).where(Party.shop_id == shop_id, Party.user_id == user.id))
    return {
        "rows": [claim_out(db, c) for c in rows],
        "waiting": money(sum((c.amount for c in rows if c.status == "pending"), ZERO)),
        "owed": money(max(-khata.balance, ZERO)) if khata else ZERO,
    }


def waiting(db: Session, shop_id: uuid.UUID) -> list[dict]:
    return [
        claim_out(db, c)
        for c in db.scalars(
            select(StaffClaim)
            .where(StaffClaim.shop_id == shop_id, StaffClaim.status == "pending")
            .order_by(StaffClaim.created_at)
        ).all()
    ]


def _pending(db: Session, shop_id: uuid.UUID, claim_id: uuid.UUID) -> StaffClaim:
    c = db.scalar(
        select(StaffClaim)
        .where(StaffClaim.id == claim_id, StaffClaim.shop_id == shop_id)
        .with_for_update()
    )
    if c is None:
        raise NotFound(code="claim_not_found")
    if c.status != "pending":
        raise Conflict(
            code="claim_decided",
            message_en="This one was already answered",
            message_ur="اس کا جواب پہلے ہی دیا جا چکا ہے",
        )
    return c


def decide(
    db: Session, shop_id: uuid.UUID, ctx, claim_id: uuid.UUID, *, accept: bool, reason: str | None
) -> dict:
    """the owner's / manager's answer; a yes makes the expense in the same transaction"""
    from app.modules.expenses.schemas import ExpenseCreate
    from app.modules.expenses.service import create_expense

    c = _pending(db, shop_id, claim_id)
    c.status = "accepted" if accept else "rejected"
    c.reason = (reason or "").strip() or None
    c.decided_by, c.decided_at = ctx.id, utcnow()
    if accept:
        data = ExpenseCreate(
            category_id=c.category_id,
            amount=c.amount,
            date=c.date,
            description=c.description,
            paid_by=f"user:{c.user_id}",
        )
        c.expense_id = create_expense(db, shop_id, ctx.id, data, commit=False).id
    record_audit(
        db,
        shop_id=shop_id,
        user_id=ctx.id,
        entity="staff_claim",
        entity_id=c.id,
        action=c.status,
        after={"amount": str(c.amount), "reason": c.reason},
    )
    db.commit()
    return claim_out(db, c)


def edit_claim(db: Session, shop_id: uuid.UUID, user: User, claim_id: uuid.UUID, data) -> dict:
    """he wrote it wrongly and nobody has answered yet: his own claim is corrected in place
    (ADR-208) — nothing was posted, so there is nothing to undo"""
    c = _pending(db, shop_id, claim_id)
    if c.user_id != user.id:
        raise NotFound(code="claim_not_found")
    day = data.date or c.date
    if day > shop_today():
        raise ValidationFailed(
            code="future_date",
            message_en="The date cannot be later than today",
            message_ur="تاریخ آج کے بعد کی نہیں ہو سکتی",
        )
    before = {"amount": str(c.amount), "date": str(c.date), "description": c.description}
    c.category_id = _category(db, shop_id, data.category_id).id
    c.amount = money(data.amount)
    c.date = day
    c.description = (data.description or "").strip() or None
    record_audit(
        db,
        shop_id=shop_id,
        user_id=user.id,
        entity="staff_claim",
        entity_id=c.id,
        action="edit",
        before=before,
        after={"amount": str(c.amount), "date": str(c.date), "description": c.description},
    )
    db.commit()
    return claim_out(db, c)


def withdraw(db: Session, shop_id: uuid.UUID, user: User, claim_id: uuid.UUID) -> None:
    """he wrote it wrongly: his own, and only while nobody has answered"""
    c = _pending(db, shop_id, claim_id)
    if c.user_id != user.id:
        raise NotFound(code="claim_not_found")
    db.delete(c)
    db.commit()
