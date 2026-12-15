import datetime as dt
import uuid
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field


class CategoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    key: str
    name: str
    name_ur: str | None
    is_global: bool = False


class CategoryCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    name_ur: str | None = Field(default=None, max_length=100)


class ShareIn(BaseModel):
    partner_id: uuid.UUID
    amount: Decimal = Field(gt=0)


class ShareOut(BaseModel):
    partner_id: uuid.UUID
    partner_name: str | None = None
    amount: Decimal


class ExpenseCreate(BaseModel):
    category_id: uuid.UUID
    amount: Decimal = Field(gt=0)
    cash_account_id: uuid.UUID | None = None
    date: dt.date | None = None
    party_id: uuid.UUID | None = None
    staff_user_id: uuid.UUID | None = None
    # ADR-179: "user:<id>" a staff login, "party:<id>" a helper without one
    staff: str | None = Field(default=None, max_length=60)  # whose salary / advance it is
    paid_by: str | None = Field(default=None, max_length=60)  # spent from his own pocket
    partner_id: uuid.UUID | None = None  # ADR-169
    # ADR-173: the expense divided between partners; the parts add up to the amount
    shares: list[ShareIn] | None = Field(default=None, max_length=20)
    description: str | None = Field(default=None, max_length=200)
    receipt_path: str | None = None
    notes: str | None = None


class ExpenseOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    no: str
    category_id: uuid.UUID
    category_key: str
    category_name: str | None = None
    amount: Decimal
    cash_account_id: uuid.UUID
    date: dt.date
    party_id: uuid.UUID | None
    party_name: str | None = None
    staff_user_id: uuid.UUID | None
    staff_name: str | None = None
    staff: str | None = None
    paid_by: str | None = None
    paid_by_party_id: uuid.UUID | None = None
    paid_by_name: str | None = None
    partner_id: uuid.UUID | None = None
    partner_name: str | None = None
    shares: list[ShareOut] = []
    description: str | None
    receipt_path: str | None
    notes: str | None
    status: str
    ledger_group_id: uuid.UUID | None
    created_by: uuid.UUID | None
    created_at: dt.datetime
    void_reason: str | None


class VoidIn(BaseModel):
    reason: str = Field(min_length=3, max_length=300)


class DayCloseIn(BaseModel):
    date: dt.date | None = None
    cash_account_id: uuid.UUID | None = None
    counted: Decimal = Field(ge=0)
    notes: str | None = None


class DayRecountIn(BaseModel):
    counted: Decimal = Field(ge=0)
    notes: str | None = Field(default=None, max_length=300)


class DayCloseOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    cash_account_id: uuid.UUID
    date: dt.date
    opening: Decimal
    cash_in: Decimal
    cash_out: Decimal
    expected: Decimal
    counted: Decimal
    difference: Decimal
    notes: str | None
    closed_by: uuid.UUID | None
    closed_at: dt.datetime


class DayPreviewOut(BaseModel):
    cash_account_id: uuid.UUID
    date: dt.date
    opening: Decimal
    cash_in: Decimal
    cash_out: Decimal
    expected: Decimal
    closed: bool


class CategoryUpdate(BaseModel):
    name: str = Field(min_length=1, max_length=100)


# ---- the figures (ADR-173) ----------------------------------------------------------------


class SumOut(BaseModel):
    spent: Decimal
    took: Decimal
    count: int


class QuickOut(BaseModel):
    today: SumOut
    yesterday: SumOut
    this_week: SumOut
    this_month: SumOut
    last_month: SumOut


class StatCatOut(BaseModel):
    category_id: uuid.UUID
    key: str
    name: str
    name_ur: str | None
    amount: Decimal
    count: int
    pct: Decimal


class StatPartnerOut(BaseModel):
    partner_id: uuid.UUID | None
    name: str | None
    spent: Decimal
    took: Decimal
    count: int
    pct: Decimal


class StatDayOut(BaseModel):
    date: dt.date
    amount: Decimal
    count: int


class StatMonthOut(BaseModel):
    month: str
    amount: Decimal
    count: int


class StatBigOut(BaseModel):
    id: uuid.UUID
    no: str
    date: dt.date
    category: str
    category_ur: str | None
    description: str | None
    amount: Decimal
    divided: bool
    whole: Decimal


class StatsOut(BaseModel):
    date_from: dt.date
    date_to: dt.date
    days: int
    today: dt.date
    spent: Decimal
    took: Decimal
    count: int
    per_day: Decimal
    quick: QuickOut
    by_category: list[StatCatOut]
    by_partner: list[StatPartnerOut]
    has_partners: bool
    by_day: list[StatDayOut]
    by_month: list[StatMonthOut]
    top_day: StatDayOut | None
    biggest: list[StatBigOut]
