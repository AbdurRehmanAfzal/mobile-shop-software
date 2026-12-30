"""Exchange / upgrade (FR-TXN-07, scenario S5): a trade-in purchase and a sale to the same customer, posted atomically."""

import datetime as dt
import uuid
from decimal import Decimal

from sqlalchemy import JSON, Date, ForeignKey, String, Text, UniqueConstraint, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import ZERO, Base, ShopScoped, Timestamped, UUIDPk


class Exchange(UUIDPk, ShopScoped, Timestamped, Base):
    __tablename__ = "exchanges"
    __table_args__ = (UniqueConstraint("shop_id", "no", name="uq_exchanges_shop_no"),)

    no: Mapped[str] = mapped_column(String(20), nullable=False)
    party_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("parties.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    date: Mapped[dt.date] = mapped_column(Date, nullable=False)
    # ADR-213: empty when the exchange only took back the shop's own phone (a return, no purchase)
    purchase_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("purchases.id", ondelete="RESTRICT"), nullable=True
    )
    invoice_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("invoices.id", ondelete="RESTRICT"), nullable=False
    )
    trade_in_value: Mapped[Decimal] = mapped_column(default=ZERO, nullable=False)
    new_total: Mapped[Decimal] = mapped_column(default=ZERO, nullable=False)
    previous_balance: Mapped[Decimal] = mapped_column(default=ZERO, nullable=False)
    paid: Mapped[Decimal] = mapped_column(default=ZERO, nullable=False)
    new_balance: Mapped[Decimal] = mapped_column(default=ZERO, nullable=False)
    # owner 2026-11-10 (ADR-057): the bill the old phone was sold on (when this shop sold it), the
    # trade-in value put against the new bill (no money moves), and the money the shop paid back
    original_invoice_id: Mapped[uuid.UUID | None] = mapped_column(Uuid)
    trade_in_applied: Mapped[Decimal] = mapped_column(default=ZERO, nullable=False)
    refund: Mapped[Decimal] = mapped_column(default=ZERO, nullable=False)
    # ADR-213: the returns this exchange made — the shop's own phones taken back with their cut
    return_ids: Mapped[list | None] = mapped_column(JSON)
    notes: Mapped[str | None] = mapped_column(Text)
    created_by: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="SET NULL")
    )
