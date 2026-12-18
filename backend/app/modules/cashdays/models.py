"""The shopkeeper's own notebook of cash, day by day, from before the software (ADR-188)."""

import datetime as dt
import uuid
from decimal import Decimal

from sqlalchemy import JSON, Date, DateTime, ForeignKey, Text, UniqueConstraint, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import ZERO, Base, ShopScoped, UUIDPk, utcnow


class CashNotebookDay(UUIDPk, ShopScoped, Base):
    """One money account on one day as the notebook has it. A record only: never a posting, never
    part of a balance, and only for a day the books have no entry of for that account."""

    __tablename__ = "cash_notebook"
    __table_args__ = (
        UniqueConstraint("shop_id", "cash_account_id", "date", name="uq_cash_notebook_day"),
    )

    cash_account_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("cash_accounts.id", ondelete="RESTRICT"), nullable=False
    )
    date: Mapped[dt.date] = mapped_column(Date, nullable=False)
    opening: Mapped[Decimal] = mapped_column(default=ZERO, nullable=False)
    cash_in: Mapped[Decimal] = mapped_column(default=ZERO, nullable=False)
    cash_out: Mapped[Decimal] = mapped_column(default=ZERO, nullable=False)
    closing: Mapped[Decimal] = mapped_column(default=ZERO, nullable=False)
    # who it came from / went to: [{dir: in|out, text, amount}]; their sums are cash_in / cash_out
    lines: Mapped[list[dict]] = mapped_column(JSON, nullable=False, default=list)
    notes: Mapped[str | None] = mapped_column(Text)
    written_by: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="SET NULL")
    )
    written_at: Mapped[dt.datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False
    )
