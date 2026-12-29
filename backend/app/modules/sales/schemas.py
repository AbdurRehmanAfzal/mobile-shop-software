import datetime as dt
import uuid
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.modules.installments.schemas import InstallmentPlanIn
from app.modules.paymode.schemas import PaymentDetailOut, PaymentInfo, PayPart
from app.modules.sales.models import InvoiceStatus


class PendingAccessoryIn(BaseModel):
    kind: str = Field(pattern="^(box|charger|cable|earphones|airpods|other)$")
    label: str | None = Field(default=None, max_length=80)
    promised_at: dt.date | None = None


class DeviceSaleLineIn(BaseModel):
    device_id: uuid.UUID
    price: Decimal = Field(ge=0)
    # owner 2026-10-30: revise the asking price at checkout (recorded as a price event, rule-gated)
    new_asking_price: Decimal | None = Field(default=None, ge=0)
    asking_reason: str | None = Field(default=None, max_length=300)
    warranty_days: int = Field(default=0, ge=0, le=3660)
    accessories_given: list[str] = Field(default_factory=list)
    accessories_pending: list[PendingAccessoryIn] = Field(default_factory=list)


class MiscSaleLineIn(BaseModel):
    description: str = Field(min_length=1, max_length=200)
    accessory_id: uuid.UUID | None = None
    qty: int = Field(default=1, ge=1, le=10000)
    unit_price: Decimal = Field(ge=0)
    cost: Decimal = Field(default=Decimal(0), ge=0)
    # owner addendum 5: the item's warranty (days) can be shortened / extended on the line
    warranty_days: int | None = Field(default=None, ge=0, le=3660)


class SaleCreate(BaseModel):
    due_date: dt.date | None = None  # udhaar: when the customer promised to pay
    party_id: uuid.UUID | None = None
    date: dt.date | None = None
    devices: list[DeviceSaleLineIn] = Field(default_factory=list)
    misc: list[MiscSaleLineIn] = Field(default_factory=list)
    discount: Decimal = Field(default=Decimal(0), ge=0)
    paid: Decimal = Field(default=Decimal(0), ge=0)
    cash_account_id: uuid.UUID | None = None
    payment: PaymentInfo | None = None  # how the money paid now was paid
    parts: list[PayPart] | None = None  # ADR-211: paid in several ways (they add up to `paid`)
    # owner 2026-10-28: tax is chosen per sale (a checkbox, off by default). A rate here is added on top
    # of the bill (0 = no tax); left out, the shop's settings apply as before.
    tax_rate: Decimal | None = Field(default=None, ge=0, le=100)
    # docs/36: cash handed over by the customer (optional); the bill prints the change
    cash_tendered: Decimal | None = Field(default=None, ge=0)
    # owner 2026-11-06: the extra cash (above this bill) kept against the customer's old udhaar
    khata_adjust: Decimal | None = Field(default=None, gt=0)
    # owner 2026-10-29: sold on installments; `paid` is the advance, the rest comes monthly
    installments: InstallmentPlanIn | None = None
    notes: str | None = None
    override_reason: str | None = Field(default=None, max_length=500)
    # owner/manager confirms a sale below the phone's buying price (a loss)
    below_cost_ok: bool = False
    # ADR-193: the owner / manager lets this bill take the customer above their udhaar limit
    over_limit_ok: bool = False
    # the owner's PIN, when the shop's price rules ask for it (below asking / asking change)
    approval_pin: str | None = Field(default=None, max_length=8)

    @model_validator(mode="after")
    def _lines(self):
        if not self.devices and not self.misc:
            raise ValueError("Add at least one device or item")
        ids = [d.device_id for d in self.devices]
        if len(ids) != len(set(ids)):
            raise ValueError("Duplicate device in the same sale")
        return self


class SaleLineOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    line_no: int
    kind: str
    device_id: uuid.UUID | None
    accessory_id: uuid.UUID | None = None
    imei1: str | None = None
    device_label: str | None = None
    # owner addendum 6: what the bill says about the unit
    category: str | None = None
    storage_name: str | None = None
    ram_gb: int | None = None
    colour_name: str | None = None
    pta_status: str | None = None
    condition: str | None = None
    grade: str | None = None
    serial: str | None = None
    description: str | None
    qty: int
    unit_price: Decimal
    discount_share: Decimal
    tax_share: Decimal
    line_total: Decimal
    cost: Decimal | None
    profit: Decimal | None = None
    warranty_days: int
    accessories_given: list[str]
    accessories_pending: list[dict]
    returned_at: dt.datetime | None = None


class SaleOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    no: str
    party_id: uuid.UUID | None
    party_name: str | None = None
    payment: PaymentDetailOut | None = None
    pay_parts: list[dict] = []  # ADR-211: the money accounts of what was paid at the counter
    exchange_id: uuid.UUID | None = None  # ADR-090: this sale is the new half of an exchange
    created_by_name: str | None = None
    party_balance_after: Decimal | None = None
    date: dt.date
    due_date: dt.date | None = None
    subtotal: Decimal
    discount: Decimal
    tax_rate: Decimal
    tax_inclusive: bool
    tax_amount: Decimal
    total: Decimal
    paid: Decimal
    cash_tendered: Decimal | None = None
    khata_adjusted: Decimal | None = None
    moved_in: list[dict] | None = None  # ADR-209: paid moved here from a returned bill
    moved_out: list[dict] | None = None  # ADR-209: paid moved from here to another bill
    balance_due: Decimal
    cost_total: Decimal | None
    returned_total: Decimal
    profit: Decimal | None
    cash_account_id: uuid.UUID | None
    status: InvoiceStatus
    ledger_group_id: uuid.UUID | None
    loan_id: uuid.UUID | None
    notes: str | None
    created_by: uuid.UUID | None
    created_at: dt.datetime
    void_reason: str | None
    lines: list[SaleLineOut] = Field(default_factory=list)


class VoidIn(BaseModel):
    reason: str = Field(min_length=3, max_length=300)


class HeldSaleIn(BaseModel):
    """the sale screen's cart as it is; the server only keeps it for the shop"""

    label: str | None = Field(default=None, max_length=80)
    total: Decimal = Field(default=Decimal(0), ge=0)
    items: int = Field(default=0, ge=0)
    cart: dict


class HeldSaleOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    label: str | None
    total: Decimal
    items: int
    cart: dict
    created_at: dt.datetime
    created_by_name: str | None = None
