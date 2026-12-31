import datetime as dt
import uuid
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app.modules.paymode.schemas import PaymentInfo
from app.modules.purchases.schemas import DeviceLineIn
from app.modules.sales.schemas import DeviceSaleLineIn, MiscSaleLineIn


class TakeBackIn(BaseModel):
    """ADR-213: a phone this shop sold to the customer, handed in on the exchange — it comes back
    as a return of that bill line (the sale's profit undone, back in stock at its cost) less the
    shop's cut, and what it frees on the old bill pays the new one"""

    invoice_id: uuid.UUID
    line_id: uuid.UUID
    cut: Decimal = Field(default=Decimal(0), ge=0)
    # ADR-215: the cost the phone keeps once back — as before, or after the cut when lower
    restock: Literal["old", "after_cut"] = "old"


class ExchangeCreate(BaseModel):
    party_id: uuid.UUID
    trade_in: list[DeviceLineIn] = Field(
        default_factory=list,
        description="Old device(s) the customer hands in that were not sold by this shop; cost = trade-in value",
    )
    take_back: list[TakeBackIn] = Field(default_factory=list, max_length=10)
    devices: list[DeviceSaleLineIn] = Field(default_factory=list)
    misc: list[MiscSaleLineIn] = Field(default_factory=list)
    discount: Decimal = Field(default=Decimal(0), ge=0)
    paid: Decimal = Field(
        default=Decimal(0), ge=0, description="Cash the customer pays now (after trade-in credit)"
    )
    refund: Decimal = Field(
        default=Decimal(0),
        ge=0,
        description="Cash the shop pays out when trade-in exceeds the new price",
    )
    cash_account_id: uuid.UUID | None = None
    # how the money paid now (by the customer) or paid back (by the shop) moved: cash, online, cheque
    payment: PaymentInfo | None = None
    override_reason: str | None = Field(default=None, max_length=500)
    notes: str | None = None


class ExchangeOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    no: str
    party_id: uuid.UUID
    party_name: str | None = None
    date: dt.date
    purchase_id: uuid.UUID | None = None
    purchase_no: str | None = None
    invoice_id: uuid.UUID
    invoice_no: str | None = None
    trade_in_value: Decimal
    new_total: Decimal
    previous_balance: Decimal
    paid: Decimal
    new_balance: Decimal
    original_invoice_id: uuid.UUID | None = None
    original_invoice_no: str | None = None
    # ADR-213: the shop's own phones taken back, as returns
    returns: list[dict] = []
    trade_in_applied: Decimal = Decimal(0)
    refund: Decimal = Decimal(0)
    notes: str | None
    deleted: bool = False  # ADR-090: the exchange was deleted (its sale is cancelled)
    created_at: dt.datetime
