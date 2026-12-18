import uuid
from datetime import date
from typing import Annotated

from fastapi import APIRouter, Depends

from app.core.permissions import Cap
from app.core.tenancy import DB, Ctx, require_cap
from app.modules.ledger import service
from app.modules.ledger.schemas import (
    CashAccountCreate,
    CashAccountOut,
    CashAccountUpdate,
    CashBookOut,
    CashBookRow,
    EntryOut,
    GroupOut,
    OldBalanceOut,
    OpeningBalanceRequest,
    ReverseRequest,
    StatementOut,
    TransferCreate,
    TransferEdit,
    TransferOut,
    UndoOpeningRequest,
)

router = APIRouter(prefix="/api/v1/ledger", tags=["ledger"])

Settings = Annotated[Ctx, Depends(require_cap(Cap.MANAGE_SETTINGS))]
Void = Annotated[Ctx, Depends(require_cap(Cap.VOID))]
Cost = Annotated[Ctx, Depends(require_cap(Cap.VIEW_COST))]
# moving money between the shop's own accounts: owner and manager (who also keep expenses)
Money = Annotated[Ctx, Depends(require_cap(Cap.EXPENSES))]


def _group_out(g) -> GroupOut:
    return GroupOut(
        id=g.id,
        document_type=g.document_type,
        document_id=g.document_id,
        memo=g.memo,
        posted_by=g.posted_by,
        at=g.at,
        reverses_group_id=g.reverses_group_id,
        reversed_by_group_id=g.reversed_by_group_id,
        entries=[
            EntryOut(
                id=e.id,
                seq=e.seq,
                account=e.account,
                party_id=e.party_id,
                cash_account_id=e.cash_account_id,
                device_id=e.device_id,
                debit=e.debit,
                credit=e.credit,
                memo=e.memo,
            )
            for e in g.entries
        ],
    )


@router.get("/accounts", response_model=list[CashAccountOut])
def accounts(ctx: Ctx, db: DB):
    service.ensure_default_cash_account(db, ctx.shop_id)
    db.commit()
    rows = service.list_cash_accounts(db, ctx.shop_id)
    if ctx.can(Cap.VIEW_COST):
        return rows
    # owner 2026-11-13 (ADR-072): a salesman picks an account but sees no balances
    return [{**r, "balance": None, "opening_balance": None} for r in rows]


@router.post("/accounts", response_model=CashAccountOut, status_code=201)
def create_account(data: CashAccountCreate, ctx: Settings, db: DB):
    return service.create_cash_account(db, ctx.shop_id, ctx.id, data)


@router.get("/accounts/{account_id}/book", response_model=CashBookOut)
def cash_book(
    account_id: uuid.UUID,
    ctx: Cost,
    db: DB,
    date_from: date | None = None,
    date_to: date | None = None,
):
    book = service.cash_book(db, ctx.shop_id, account_id, date_from, date_to)
    book["rows"] = [CashBookRow(**{**r, "in": r.pop("in_")}) for r in book["rows"]]
    return book


@router.post("/transfers", response_model=TransferOut, status_code=201)
def create_transfer(data: TransferCreate, ctx: Money, db: DB):
    g = service.transfer(
        db,
        ctx.shop_id,
        ctx.id,
        from_account_id=data.from_account_id,
        to_account_id=data.to_account_id,
        amount=data.amount,
        day=data.date,
        note=data.note,
    )
    db.commit()
    return service.transfer_out(db, service.get_group(db, ctx.shop_id, g.id))


@router.get("/transfers", response_model=list[TransferOut])
def transfers(
    ctx: Money,
    db: DB,
    date_from: date | None = None,
    date_to: date | None = None,
    limit: int = 100,
):
    return service.list_transfers(db, ctx.shop_id, date_from, date_to, min(limit, 500))


@router.get("/transfers/{group_id}", response_model=TransferOut)
def one_transfer(group_id: uuid.UUID, ctx: Money, db: DB):
    return service.transfer_out(db, service.get_transfer(db, ctx.shop_id, group_id))


@router.put("/transfers/{group_id}", response_model=TransferOut)
def edit_transfer(group_id: uuid.UUID, data: TransferEdit, ctx: Void, db: DB):
    """ADR-191: correct a move between accounts — the old one is taken back, the right one posted"""
    g = service.replace_transfer(
        db,
        ctx.shop_id,
        ctx.id,
        group_id,
        from_account_id=data.from_account_id,
        to_account_id=data.to_account_id,
        amount=data.amount,
        day=data.date,
        note=data.note,
        reason=data.reason,
    )
    db.commit()
    return service.transfer_out(db, service.get_group(db, ctx.shop_id, g.id))


@router.get("/parties/{party_id}/statement", response_model=StatementOut)
def statement(
    party_id: uuid.UUID,
    ctx: Ctx,
    db: DB,
    date_from: date | None = None,
    date_to: date | None = None,
):
    return service.party_statement(db, ctx.shop_id, party_id, date_from, date_to)


@router.post("/parties/{party_id}/opening-balance", response_model=GroupOut, status_code=201)
def opening_balance(party_id: uuid.UUID, data: OpeningBalanceRequest, ctx: Void, db: DB):
    amount, memo = data.amount, data.memo
    if data.items:  # ADR-110: goods that went before the software; the server adds them up
        amount, memo = service.old_dealing(data.items, data.settled, data.as_of, data.memo)
    g = service.post_party_opening_balance(
        db, ctx.shop_id, ctx.id, party_id, amount, data.party_owes, memo
    )
    return _group_out(g)


@router.get("/parties/{party_id}/opening-balances", response_model=list[OldBalanceOut])
def opening_balances(party_id: uuid.UUID, ctx: Ctx, db: DB):
    """the balances carried over for this person from before the software (ADR-110)"""
    return service.party_old_balances(db, ctx.shop_id, party_id)


@router.post("/opening-balances/{group_id}/undo", response_model=GroupOut)
def undo_opening_balance(group_id: uuid.UUID, data: UndoOpeningRequest, ctx: Void, db: DB):
    return _group_out(
        service.undo_party_opening_balance(db, ctx.shop_id, ctx.id, group_id, data.reason)
    )


@router.get("/groups/{group_id}", response_model=GroupOut)
def group(group_id: uuid.UUID, ctx: Cost, db: DB):
    return _group_out(service.get_group(db, ctx.shop_id, group_id))


@router.post("/groups/{group_id}/reverse", response_model=GroupOut, status_code=201)
def reverse(group_id: uuid.UUID, data: ReverseRequest, ctx: Void, db: DB):
    g = service.reverse(db, ctx.shop_id, ctx.id, group_id, data.reason)
    db.commit()
    return _group_out(g)


@router.patch("/accounts/{account_id}", response_model=CashAccountOut)
def update_account(account_id: uuid.UUID, data: CashAccountUpdate, ctx: Settings, db: DB):
    return service.update_cash_account(db, ctx.shop_id, ctx.id, account_id, data)


@router.delete("/accounts/{account_id}")
def delete_account(account_id: uuid.UUID, ctx: Settings, db: DB):
    return {"result": service.delete_cash_account(db, ctx.shop_id, ctx.id, account_id)}
