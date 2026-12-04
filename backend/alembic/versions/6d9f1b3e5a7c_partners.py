"""partners of a shop, and the partner an expense is marked with (shopkeepers 2026-12-04, ADR-169)

A new table and one nullable column. No existing row changes: an expense without a partner means
what it meant before, and a shop without partners sees nothing new.
Rollback: `alembic downgrade 5c8e0a2d4f6b` drops the column and the table.

Revision ID: 6d9f1b3e5a7c
Revises: 5c8e0a2d4f6b
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "6d9f1b3e5a7c"
down_revision: str | None = "5c8e0a2d4f6b"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # idempotent: a database that already has them is left alone
    insp = sa.inspect(op.get_bind())
    if "partners" not in insp.get_table_names():
        op.create_table(
            "partners",
            sa.Column("id", sa.Uuid(), primary_key=True),
            sa.Column(
                "shop_id", sa.Uuid(), sa.ForeignKey("shops.id", ondelete="RESTRICT"), nullable=False
            ),
            sa.Column("name", sa.String(80), nullable=False),
            sa.Column("phone", sa.String(20), nullable=True),
            sa.Column("share_pct", sa.Numeric(5, 2), nullable=True),
            sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
            sa.Column(
                "created_at",
                sa.DateTime(timezone=True),
                nullable=False,
                server_default=sa.func.now(),
            ),
        )
        op.create_index("ix_partners_shop_id", "partners", ["shop_id"])
    if "partner_id" not in {c["name"] for c in insp.get_columns("expenses")}:
        op.add_column("expenses", sa.Column("partner_id", sa.Uuid(), nullable=True))
        op.create_index("ix_expenses_partner_id", "expenses", ["partner_id"])
        if op.get_bind().dialect.name != "sqlite":
            op.create_foreign_key(
                "fk_expenses_partner",
                "expenses",
                "partners",
                ["partner_id"],
                ["id"],
                ondelete="SET NULL",
            )


def downgrade() -> None:
    if op.get_bind().dialect.name != "sqlite":
        op.drop_constraint("fk_expenses_partner", "expenses", type_="foreignkey")
    op.drop_index("ix_expenses_partner_id", table_name="expenses")
    op.drop_column("expenses", "partner_id")
    op.drop_index("ix_partners_shop_id", table_name="partners")
    op.drop_table("partners")
