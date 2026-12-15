"""staff on expenses, staff's own-pocket spending, PTA tax paid on a phone (owner 2026-12-15, ADR-179)

* parties.user_id — the khata of a staff login (NULL for everyone else)
* expenses.paid_by_party_id — spent from a staff member's own pocket; the shop owes him (NULL = the
  shop's own cash, as every expense until now)
* devices.pta_tax_paid — the PTA tax of this phone is paid (NULL = not said)
* staff_claims — what a staff member says he spent, waiting for the owner's yes

Nothing existing changes. Rollback: `alembic downgrade 9a2c4e6b8d0f` drops them.

Revision ID: 0b3d5f7a9c1e
Revises: 9a2c4e6b8d0f
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0b3d5f7a9c1e"
down_revision: str | None = "9a2c4e6b8d0f"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _columns(table: str) -> set[str]:
    return {c["name"] for c in sa.inspect(op.get_bind()).get_columns(table)}


def upgrade() -> None:
    # idempotent: a database that already has them is left alone
    if "user_id" not in _columns("parties"):
        with op.batch_alter_table("parties") as t:
            t.add_column(sa.Column("user_id", sa.Uuid(), nullable=True))
            t.create_foreign_key(
                "fk_parties_user_id_users", "users", ["user_id"], ["id"], ondelete="SET NULL"
            )
        op.create_index("ix_parties_user_id", "parties", ["user_id"])
    if "paid_by_party_id" not in _columns("expenses"):
        with op.batch_alter_table("expenses") as t:
            t.add_column(sa.Column("paid_by_party_id", sa.Uuid(), nullable=True))
            t.create_foreign_key(
                "fk_expenses_paid_by_party_id_parties",
                "parties",
                ["paid_by_party_id"],
                ["id"],
                ondelete="RESTRICT",
            )
        op.create_index("ix_expenses_paid_by_party_id", "expenses", ["paid_by_party_id"])
    if "pta_tax_paid" not in _columns("devices"):
        op.add_column("devices", sa.Column("pta_tax_paid", sa.Boolean(), nullable=True))
    if "staff_claims" not in sa.inspect(op.get_bind()).get_table_names():
        op.create_table(
            "staff_claims",
            sa.Column("id", sa.Uuid(), primary_key=True),
            sa.Column(
                "shop_id", sa.Uuid(), sa.ForeignKey("shops.id", ondelete="RESTRICT"), nullable=False
            ),
            sa.Column(
                "user_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False
            ),
            sa.Column(
                "category_id",
                sa.Uuid(),
                sa.ForeignKey("expense_categories.id", ondelete="RESTRICT"),
                nullable=False,
            ),
            sa.Column("amount", sa.Numeric(14, 2), nullable=False),
            sa.Column("date", sa.Date(), nullable=False),
            sa.Column("description", sa.String(200), nullable=True),
            sa.Column("status", sa.String(10), nullable=False, server_default="pending"),
            sa.Column("reason", sa.String(200), nullable=True),
            sa.Column(
                "expense_id",
                sa.Uuid(),
                sa.ForeignKey("expenses.id", ondelete="SET NULL"),
                nullable=True,
            ),
            sa.Column(
                "decided_by",
                sa.Uuid(),
                sa.ForeignKey("users.id", ondelete="SET NULL"),
                nullable=True,
            ),
            sa.Column("decided_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        )
        op.create_index("ix_staff_claims_shop_id", "staff_claims", ["shop_id"])
        op.create_index("ix_staff_claims_user_id", "staff_claims", ["user_id"])


def downgrade() -> None:
    op.drop_table("staff_claims")
    op.drop_column("devices", "pta_tax_paid")
    op.drop_index("ix_expenses_paid_by_party_id", table_name="expenses")
    with op.batch_alter_table("expenses") as t:
        t.drop_constraint("fk_expenses_paid_by_party_id_parties", type_="foreignkey")
        t.drop_column("paid_by_party_id")
    op.drop_index("ix_parties_user_id", table_name="parties")
    with op.batch_alter_table("parties") as t:
        t.drop_constraint("fk_parties_user_id_users", type_="foreignkey")
        t.drop_column("user_id")
