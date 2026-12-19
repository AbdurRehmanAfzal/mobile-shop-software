"""What the shop agreed with a staff member (shopkeepers 2026-12-19, ADR-194): the monthly salary
and the commission. Only the terms are stored; the month's sheet is derived from the sale bills,
the salary / advance expenses and the attendance, and it posts nothing."""

from decimal import Decimal

from sqlalchemy import Numeric, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import ZERO, Base, ShopScoped, Timestamped, UUIDPk

BASES = ("sales", "profit")


class StaffTerms(UUIDPk, ShopScoped, Timestamped, Base):
    __tablename__ = "staff_terms"
    __table_args__ = (UniqueConstraint("shop_id", "ref", name="uq_staff_terms_ref"),)

    ref: Mapped[str] = mapped_column(String(48), nullable=False)  # user:<id> | party:<id>
    salary: Mapped[Decimal] = mapped_column(default=ZERO, nullable=False)
    commission_pct: Mapped[Decimal] = mapped_column(Numeric(5, 2), default=ZERO, nullable=False)
    commission_on: Mapped[str] = mapped_column(String(8), default="sales", nullable=False)
