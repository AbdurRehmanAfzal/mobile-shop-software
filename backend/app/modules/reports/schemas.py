"""Typed answers of the reports (money as Decimal, never a float)."""

import datetime as dt
import uuid
from decimal import Decimal

from pydantic import BaseModel


class WhyStep(BaseModel):
    key: str
    amount: Decimal  # signed: the steps add up to the figure


class WhyExpense(BaseModel):
    key: str
    name: str
    name_ur: str | None
    amount: Decimal


class WhyLoss(BaseModel):
    invoice_id: uuid.UUID
    device_id: uuid.UUID | None
    name: str
    date: dt.date
    sold: Decimal
    cost: Decimal
    loss: Decimal


class WhyAccount(BaseModel):
    id: uuid.UUID
    name: str
    name_ur: str
    opening: Decimal
    balance: Decimal


class WhyPayment(BaseModel):
    reason: str
    document_type: str
    document_id: uuid.UUID | None
    text: str | None
    date: dt.date
    account: str
    account_ur: str
    amount: Decimal


class WhyPosition(BaseModel):
    cash: Decimal
    to_get: Decimal
    stock: Decimal
    to_give: Decimal
    other: Decimal
    net: Decimal
    profit_ever: Decimal | None


class WhyOut(BaseModel):
    figure: str
    date_from: dt.date
    date_to: dt.date
    amount: Decimal
    steps: list[WhyStep]
    margin: Decimal | None
    expenses: list[WhyExpense]
    losses: list[WhyLoss]
    losses_count: int
    losses_total: Decimal
    accounts: list[WhyAccount]
    biggest: list[WhyPayment]
    position: WhyPosition | None
