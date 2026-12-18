"""the shopkeeper's notebook of cash from before the software (shopkeepers 2026-12-17, ADR-188)

* cash_notebook — one money account on one day as the notebook has it; a record, never a posting

Nothing existing changes. Rollback: `alembic downgrade 1c4e6a8b0d2f` drops the table.

Revision ID: 2d5f7b9c1e3a
Revises: 1c4e6a8b0d2f
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "2d5f7b9c1e3a"
down_revision: str | None = "1c4e6a8b0d2f"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _money(name: str) -> sa.Column:
    return sa.Column(name, sa.Numeric(14, 2), nullable=False)


def upgrade() -> None:
    if sa.inspect(op.get_bind()).has_table("cash_notebook"):
        return
    op.create_table(
        "cash_notebook",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "shop_id",
            sa.Uuid(),
            sa.ForeignKey("shops.id", ondelete="CASCADE"),
            nullable=False,
            index=True,
        ),
        sa.Column(
            "cash_account_id",
            sa.Uuid(),
            sa.ForeignKey("cash_accounts.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("date", sa.Date(), nullable=False),
        _money("opening"),
        _money("cash_in"),
        _money("cash_out"),
        _money("closing"),
        sa.Column("lines", sa.JSON(), nullable=False),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column(
            "written_by", sa.Uuid(), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True
        ),
        sa.Column("written_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("shop_id", "cash_account_id", "date", name="uq_cash_notebook_day"),
    )


def downgrade() -> None:
    op.drop_table("cash_notebook")
