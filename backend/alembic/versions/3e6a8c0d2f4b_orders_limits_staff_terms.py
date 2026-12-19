"""purchase orders, a customer's udhaar limit, an item's sub-category, staff terms
(shopkeepers 2026-12-19, ADR-192 to ADR-195)

* purchase_orders — an order to a supplier; a note, never a posting
* staff_terms — the agreed monthly salary and commission of a staff member
* parties.credit_limit — NULL = no limit, as before
* accessories.subcategory — NULL = none, as before

Nothing existing changes. Rollback: `alembic downgrade 2d5f7b9c1e3a` drops the two tables and
the two columns.

Revision ID: 3e6a8c0d2f4b
Revises: 2d5f7b9c1e3a
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "3e6a8c0d2f4b"
down_revision: str | None = "2d5f7b9c1e3a"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _base() -> list[sa.Column]:
    return [
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "shop_id",
            sa.Uuid(),
            sa.ForeignKey("shops.id", ondelete="CASCADE"),
            nullable=False,
            index=True,
        ),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
    ]


def upgrade() -> None:
    insp = sa.inspect(op.get_bind())
    if not insp.has_table("purchase_orders"):
        op.create_table(
            "purchase_orders",
            *_base(),
            sa.Column("no", sa.String(20), nullable=False, index=True),
            sa.Column(
                "party_id",
                sa.Uuid(),
                sa.ForeignKey("parties.id", ondelete="CASCADE"),
                nullable=False,
                index=True,
            ),
            sa.Column("date", sa.Date(), nullable=False),
            sa.Column("expected_date", sa.Date()),
            sa.Column("lines", sa.JSON(), nullable=False),
            sa.Column("total", sa.Numeric(14, 2), nullable=False, server_default="0"),
            sa.Column("notes", sa.Text()),
            sa.Column("status", sa.String(12), nullable=False, server_default="open", index=True),
            sa.Column("purchase_id", sa.Uuid()),
            sa.Column("closed_at", sa.DateTime(timezone=True)),
            sa.Column("closed_by", sa.Uuid()),
            sa.Column("close_reason", sa.String(300)),
            sa.Column("created_by", sa.Uuid()),
        )
    if not insp.has_table("staff_terms"):
        op.create_table(
            "staff_terms",
            *_base(),
            sa.Column("ref", sa.String(48), nullable=False),
            sa.Column("salary", sa.Numeric(14, 2), nullable=False, server_default="0"),
            sa.Column("commission_pct", sa.Numeric(5, 2), nullable=False, server_default="0"),
            sa.Column("commission_on", sa.String(8), nullable=False, server_default="sales"),
            sa.UniqueConstraint("shop_id", "ref", name="uq_staff_terms_ref"),
        )
    if "credit_limit" not in {c["name"] for c in insp.get_columns("parties")}:
        op.add_column("parties", sa.Column("credit_limit", sa.Numeric(14, 2)))
    if "subcategory" not in {c["name"] for c in insp.get_columns("accessories")}:
        op.add_column("accessories", sa.Column("subcategory", sa.String(40)))


def downgrade() -> None:
    op.drop_column("accessories", "subcategory")
    op.drop_column("parties", "credit_limit")
    op.drop_table("staff_terms")
    op.drop_table("purchase_orders")
