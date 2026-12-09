"""expense_shares: one expense divided between partners (shopkeepers 2026-12-09, ADR-173)

A new table; no existing table or row changes. An expense without rows here is read as before
(its one partner, or nobody).
Rollback: `alembic downgrade 8f1b3d5a7c9e` drops the table.

Revision ID: 9a2c4e6b8d0f
Revises: 8f1b3d5a7c9e
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "9a2c4e6b8d0f"
down_revision: str | None = "8f1b3d5a7c9e"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # idempotent: a database that already has the table is left alone
    if "expense_shares" in sa.inspect(op.get_bind()).get_table_names():
        return
    op.create_table(
        "expense_shares",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "shop_id", sa.Uuid(), sa.ForeignKey("shops.id", ondelete="RESTRICT"), nullable=False
        ),
        sa.Column(
            "expense_id",
            sa.Uuid(),
            sa.ForeignKey("expenses.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "partner_id",
            sa.Uuid(),
            sa.ForeignKey("partners.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("amount", sa.Numeric(14, 2), nullable=False, server_default="0"),
        sa.Column("seq", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("expense_id", "partner_id", name="uq_expense_share"),
    )
    op.create_index("ix_expense_shares_shop_id", "expense_shares", ["shop_id"])
    op.create_index("ix_expense_shares_expense_id", "expense_shares", ["expense_id"])
    op.create_index("ix_expense_shares_partner_id", "expense_shares", ["partner_id"])


def downgrade() -> None:
    for ix in ("partner_id", "expense_id", "shop_id"):
        op.drop_index(f"ix_expense_shares_{ix}", table_name="expense_shares")
    op.drop_table("expense_shares")
