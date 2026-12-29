"""Staff on expenses: who works here, a helper added on the spot, and what a staff member spent from
his own pocket (ADR-179). Mounted before the expenses router (its `/{expense_id}` takes any word)."""

import datetime as dt
import uuid
from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field, field_validator

from app.core.permissions import Cap
from app.core.pk import normalise_phone
from app.core.tenancy import DB, Ctx, require_cap
from app.modules.expenses import staff

router = APIRouter(prefix="/api/v1/expenses", tags=["expenses"])
Exp = Annotated[Ctx, Depends(require_cap(Cap.EXPENSES))]


class PersonIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    phone: str | None = None

    @field_validator("phone")
    @classmethod
    def _phone(cls, v: str | None) -> str | None:
        return normalise_phone(v) if v else None


class PersonOut(BaseModel):
    ref: str
    name: str
    phone: str | None
    role: str | None  # None = a helper without a login
    party_id: uuid.UUID | None
    owed: Decimal  # what the shop has to give back to him
    given_this_month: Decimal  # salary and advance


class ClaimIn(BaseModel):
    category_id: uuid.UUID
    amount: Decimal = Field(gt=0, max_digits=14, decimal_places=2)
    date: dt.date | None = None
    description: str | None = Field(default=None, max_length=200)


class ClaimOut(BaseModel):
    id: uuid.UUID
    staff_name: str
    category_id: uuid.UUID
    category_name: str
    category_name_ur: str | None
    amount: Decimal
    date: dt.date
    description: str | None
    status: str  # pending | accepted | rejected | deleted
    reason: str | None
    expense_no: str | None
    created_at: dt.datetime


class MineOut(BaseModel):
    rows: list[ClaimOut]
    waiting: Decimal
    owed: Decimal


class DecideIn(BaseModel):
    accept: bool
    reason: str | None = Field(default=None, max_length=200)


@router.get("/staff", response_model=list[PersonOut])
def staff_people(ctx: Exp, db: DB):
    return staff.people(db, ctx.shop_id)


@router.post("/staff", response_model=PersonOut, status_code=201)
def add_staff_person(data: PersonIn, ctx: Exp, db: DB):
    return staff.add_person(db, ctx.shop_id, ctx.id, data.name, data.phone)


@router.get("/claims/mine", response_model=MineOut)
def my_claims(ctx: Ctx, db: DB):
    return staff.my_claims(db, ctx.shop_id, ctx.user)


@router.post("/claims", response_model=ClaimOut, status_code=201)
def add_claim(data: ClaimIn, ctx: Ctx, db: DB):
    return staff.add_claim(db, ctx.shop_id, ctx.user, data)


@router.patch("/claims/{claim_id}", response_model=ClaimOut)
def edit_claim(claim_id: uuid.UUID, data: ClaimIn, ctx: Ctx, db: DB):
    """his own claim corrected while it waits (ADR-208)"""
    return staff.edit_claim(db, ctx.shop_id, ctx.user, claim_id, data)


@router.delete("/claims/{claim_id}", status_code=204)
def withdraw_claim(claim_id: uuid.UUID, ctx: Ctx, db: DB):
    staff.withdraw(db, ctx.shop_id, ctx.user, claim_id)


@router.get("/claims", response_model=list[ClaimOut])
def waiting_claims(ctx: Exp, db: DB):
    return staff.waiting(db, ctx.shop_id)


@router.post("/claims/{claim_id}/decide", response_model=ClaimOut)
def decide_claim(claim_id: uuid.UUID, data: DecideIn, ctx: Exp, db: DB):
    return staff.decide(db, ctx.shop_id, ctx, claim_id, accept=data.accept, reason=data.reason)
