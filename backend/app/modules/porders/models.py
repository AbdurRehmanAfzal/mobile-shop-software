"""Purchase orders (shopkeepers 2026-12-19, ADR-192): what the shop asked a supplier to send,
before any goods or money moved. An order is a note — it posts nothing, makes no stock and no
khata line; the goods arrive on an ordinary purchase bill, and the order is then marked received."""

import datetime as dt
import uuid
from decimal import Decimal

from sqlalchemy import JSON, Date, DateTime, ForeignKey, String, Text, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import ZERO, Base, ShopScoped, Timestamped, UUIDPk

STATUSES = ("open", "received", "cancelled")


class PurchaseOrder(UUIDPk, ShopScoped, Timestamped, Base):
    __tablename__ = "purchase_orders"

    no: Mapped[str] = mapped_column(String(20), nullable=False, index=True)
    party_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("parties.id", ondelete="CASCADE"), nullable=False, index=True
    )
    date: Mapped[dt.date] = mapped_column(Date, nullable=False)
    expected_date: Mapped[dt.date | None] = mapped_column(Date)
    # [{"name": "...", "qty": 10, "rate": "1200.00"}] — words and numbers only, never a stock row
    lines: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    total: Mapped[Decimal] = mapped_column(default=ZERO, nullable=False)
    notes: Mapped[str | None] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(12), nullable=False, default="open", index=True)
    purchase_id: Mapped[uuid.UUID | None] = mapped_column(Uuid)  # the bill the goods came on
    closed_at: Mapped[dt.datetime | None] = mapped_column(DateTime(timezone=True))
    closed_by: Mapped[uuid.UUID | None] = mapped_column(Uuid)
    close_reason: Mapped[str | None] = mapped_column(String(300))
    created_by: Mapped[uuid.UUID | None] = mapped_column(Uuid)
