"""Expenses, categories and day-close (FR-TXN-09, FR-TXN-10)."""

import datetime as dt
import uuid
from decimal import Decimal

from sqlalchemy import (
    Boolean,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    Uuid,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import ZERO, Base, ShopScoped, Timestamped, UUIDPk, utcnow


class ExpenseCategory(UUIDPk, Base):
    __tablename__ = "expense_categories"
    # ADR-089: one global category per key (two workers once seeded the list twice)
    __table_args__ = (
        Index(
            "uq_expense_categories_global_key",
            "key",
            unique=True,
            sqlite_where=text("shop_id IS NULL"),
            postgresql_where=text("shop_id IS NULL"),
        ),
    )

    shop_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("shops.id", ondelete="CASCADE"), index=True
    )
    key: Mapped[str] = mapped_column(String(40), nullable=False)  # ledger account suffix, e.g. rent
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    name_ur: Mapped[str | None] = mapped_column(String(100))
    sort_order: Mapped[int] = mapped_column(Integer, default=100, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class Expense(UUIDPk, ShopScoped, Timestamped, Base):
    __tablename__ = "expenses"
    __table_args__ = (
        UniqueConstraint("shop_id", "no", name="uq_expenses_shop_no"),
        Index("ix_expenses_shop_date", "shop_id", "date"),
    )

    no: Mapped[str] = mapped_column(String(20), nullable=False)
    category_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("expense_categories.id", ondelete="RESTRICT"), nullable=False
    )
    category_key: Mapped[str] = mapped_column(String(40), nullable=False)
    amount: Mapped[Decimal] = mapped_column(default=ZERO, nullable=False)
    cash_account_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("cash_accounts.id", ondelete="RESTRICT"), nullable=False
    )
    date: Mapped[dt.date] = mapped_column(Date, nullable=False)
    party_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("parties.id", ondelete="SET NULL")
    )  # e.g. technician
    staff_user_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="SET NULL")
    )  # salary / advance
    # ADR-169: the partner whose expense this is — who spent it for the shop, or (owner's drawing)
    # who took it. A mark on the document only: the posting is the same with or without it.
    partner_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("partners.id", ondelete="SET NULL"), index=True
    )
    # ADR-179: a staff member paid it from his own pocket — the shop owes him and no cash moved
    # (the cash account above then says nothing)
    paid_by_party_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("parties.id", ondelete="RESTRICT"), index=True
    )
    description: Mapped[str | None] = mapped_column(String(200))
    receipt_path: Mapped[str | None] = mapped_column(String(300))
    notes: Mapped[str | None] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(10), nullable=False, default="posted")
    ledger_group_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("ledger_groups.id", ondelete="SET NULL")
    )
    created_by: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="SET NULL")
    )
    void_reason: Mapped[str | None] = mapped_column(Text)


class ExpenseShare(UUIDPk, ShopScoped, Base):
    """A partner's part of one expense (ADR-173): rent 50,000 — 30,000 is A's, 20,000 is B's.
    A mark like `expenses.partner_id`, never a posting; the parts add up to the expense's amount."""

    __tablename__ = "expense_shares"
    __table_args__ = (UniqueConstraint("expense_id", "partner_id", name="uq_expense_share"),)

    expense_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("expenses.id", ondelete="CASCADE"), nullable=False, index=True
    )
    partner_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("partners.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    amount: Mapped[Decimal] = mapped_column(default=ZERO, nullable=False)
    seq: Mapped[int] = mapped_column(Integer, default=0, nullable=False)  # the order written
    created_at: Mapped[dt.datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False
    )


class Partner(UUIDPk, ShopScoped, Base):
    """A partner of the shop (ADR-169). A shop without partners has no rows and runs as before."""

    __tablename__ = "partners"

    name: Mapped[str] = mapped_column(String(80), nullable=False)
    phone: Mapped[str | None] = mapped_column(String(20))
    # his share of the business, when the partners agreed one (0-100); never used for a posting
    share_pct: Mapped[Decimal | None] = mapped_column(Numeric(5, 2))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[dt.datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False
    )


class StaffClaim(UUIDPk, ShopScoped, Base):
    """What a staff member says he spent from his own pocket (ADR-179). It posts nothing; the
    owner's yes makes the expense."""

    __tablename__ = "staff_claims"

    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    category_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("expense_categories.id", ondelete="RESTRICT"), nullable=False
    )
    amount: Mapped[Decimal] = mapped_column(nullable=False)
    date: Mapped[dt.date] = mapped_column(Date, nullable=False)
    description: Mapped[str | None] = mapped_column(String(200))
    status: Mapped[str] = mapped_column(String(10), default="pending", nullable=False)
    reason: Mapped[str | None] = mapped_column(String(200))
    expense_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("expenses.id", ondelete="SET NULL")
    )
    decided_by: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="SET NULL")
    )
    decided_at: Mapped[dt.datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[dt.datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False
    )


class DayClose(UUIDPk, ShopScoped, Base):
    __tablename__ = "day_closes"
    __table_args__ = (UniqueConstraint("shop_id", "cash_account_id", "date", name="uq_day_close"),)

    cash_account_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("cash_accounts.id", ondelete="RESTRICT"), nullable=False
    )
    date: Mapped[dt.date] = mapped_column(Date, nullable=False)
    opening: Mapped[Decimal] = mapped_column(default=ZERO, nullable=False)
    cash_in: Mapped[Decimal] = mapped_column(default=ZERO, nullable=False)
    cash_out: Mapped[Decimal] = mapped_column(default=ZERO, nullable=False)
    expected: Mapped[Decimal] = mapped_column(default=ZERO, nullable=False)
    counted: Mapped[Decimal] = mapped_column(default=ZERO, nullable=False)
    difference: Mapped[Decimal] = mapped_column(default=ZERO, nullable=False)
    notes: Mapped[str | None] = mapped_column(Text)
    closed_by: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="SET NULL")
    )
    closed_at: Mapped[dt.datetime] = mapped_column(
        nullable=False, default=lambda: dt.datetime.now(dt.UTC)
    )
