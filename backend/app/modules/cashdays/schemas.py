import datetime as dt
import uuid
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, Field


class Figures(BaseModel):
    opening: Decimal
    cash_in: Decimal
    cash_out: Decimal
    expected: Decimal
    counted: Decimal | None = None
    difference: Decimal | None = None


class AccountDay(Figures):
    account_id: uuid.UUID
    name: str
    name_ur: str | None
    kind: str
    countable: bool
    notebook: bool = False
    changed: bool = False
    close_id: uuid.UUID | None = None
    notes: str | None = None
    closed_by: str | None = None
    closed_at: dt.datetime | None = None


class DayRow(Figures):
    date: dt.date
    status: Literal["closed", "part", "open", "notebook"]
    changed: bool
    accounts: list[AccountDay]


class AccountSpan(BaseModel):
    account_id: uuid.UUID
    name: str
    name_ur: str | None
    kind: str
    is_default: bool
    countable: bool
    opening: Decimal
    cash_in: Decimal
    cash_out: Decimal
    closing: Decimal
    last_count: Decimal | None
    last_count_date: dt.date | None


class NotebookSum(BaseModel):
    days: int
    cash_in: Decimal
    cash_out: Decimal


class DaysOut(BaseModel):
    date_from: dt.date
    date_to: dt.date
    started: dt.date
    totals: Figures
    days_closed: int
    days_open: int
    came_in: dict[str, Decimal]
    went_out: dict[str, Decimal]
    accounts: list[AccountSpan]
    notebook: NotebookSum
    days: list[DayRow]


class Entry(BaseModel):
    entry_id: uuid.UUID
    group_id: uuid.UUID
    at: dt.datetime
    account_id: uuid.UUID
    account: str
    account_ur: str
    document_type: str
    document_id: uuid.UUID | None
    text: str | None
    reason: str
    cash_in: Decimal
    cash_out: Decimal
    undone: bool  # a deleted entry, or the line that took one back


class NotebookLine(BaseModel):
    account_id: uuid.UUID
    dir: Literal["in", "out"]
    text: str = Field(default="", max_length=120)
    amount: Decimal = Field(gt=0)


class DayOut(BaseModel):
    day: DayRow
    came_in: dict[str, Decimal]
    went_out: dict[str, Decimal]
    entries: list[Entry]
    lines: list[NotebookLine]
    previous: dict[uuid.UUID, Decimal]  # what each account was last counted at before this day


class CountIn(BaseModel):
    account_id: uuid.UUID
    counted: Decimal = Field(ge=0)


class CloseIn(BaseModel):
    date: dt.date | None = None
    rows: list[CountIn] = Field(min_length=1, max_length=60)
    notes: str | None = Field(default=None, max_length=300)


class OpeningRow(BaseModel):
    account_id: uuid.UUID
    amount: Decimal = Field(ge=0)


class OpeningIn(BaseModel):
    as_of: dt.date | None = None
    rows: list[OpeningRow] = Field(min_length=1, max_length=60)


class OpeningChange(BaseModel):
    at: dt.datetime
    by: str | None
    account_id: uuid.UUID
    account: str
    account_ur: str
    before: Decimal
    after: Decimal


class OpeningNow(BaseModel):
    account_id: uuid.UUID
    name: str
    name_ur: str | None
    kind: str
    amount: Decimal
    as_of: dt.date | None


class OpeningOut(BaseModel):
    total: Decimal
    accounts: list[OpeningNow]
    history: list[OpeningChange]


class NotebookRow(BaseModel):
    account_id: uuid.UUID
    opening: Decimal = Field(ge=0)
    cash_in: Decimal = Field(default=Decimal(0), ge=0)
    cash_out: Decimal = Field(default=Decimal(0), ge=0)
    closing: Decimal = Field(ge=0)


class NotebookIn(BaseModel):
    rows: list[NotebookRow] = Field(min_length=1, max_length=60)
    lines: list[NotebookLine] = Field(default_factory=list, max_length=300)
    notes: str | None = Field(default=None, max_length=300)


class OwnerMoneyIn(BaseModel):
    account_id: uuid.UUID
    amount: Decimal = Field(gt=0)
    date: dt.date | None = None
    note: str | None = Field(default=None, max_length=200)


class OwnerMoneyEdit(OwnerMoneyIn):
    reason: str = Field(min_length=3, max_length=300)


class OwnerMoneyOut(BaseModel):
    id: uuid.UUID
    account_id: uuid.UUID
    amount: Decimal
    date: dt.date
    note: str | None
    reversed: bool


class OldDue(BaseModel):
    payment_id: uuid.UUID
    no: str
    date: dt.date
    party_id: uuid.UUID
    party: str
    account_id: uuid.UUID
    account: str
    amount: Decimal
    purpose: str
    notes: str | None


class OldDuesOut(BaseModel):
    total: Decimal
    rows: list[OldDue]


class OldDuesIn(BaseModel):
    payment_ids: list[uuid.UUID] = Field(min_length=1, max_length=1000)


class OldDuesAccount(BaseModel):
    account_id: uuid.UUID
    name: str
    name_ur: str | None
    before: Decimal
    after: Decimal


class OldDuesResult(BaseModel):
    count: int
    total: Decimal
    accounts: list[OldDuesAccount]
