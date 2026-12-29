"""a fee given on credit or a late fee can be waived (owner 2026-12-29, ADR-208)

* fee_dues.voided_at / voided_by / void_reason - a fee put in by mistake, waived; the row stays
  and is left out of every sum, the shop's fees page and its invoice

NULL = as before. Nothing existing changes.
Rollback: `alembic downgrade 6b9d1f3a5c7e` drops the columns.

Revision ID: 7c0e2a4b6d8f
Revises: 6b9d1f3a5c7e
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "7c0e2a4b6d8f"
down_revision: str | None = "6b9d1f3a5c7e"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

COLS = (
    ("voided_at", sa.DateTime(timezone=True)),
    ("voided_by", sa.Uuid()),
    ("void_reason", sa.Text()),
)


def upgrade() -> None:
    have = {c["name"] for c in sa.inspect(op.get_bind()).get_columns("fee_dues")}
    with op.batch_alter_table("fee_dues") as b:  # a second run is safe
        for name, kind in COLS:
            if name not in have:
                b.add_column(sa.Column(name, kind, nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("fee_dues") as b:
        for name, _ in reversed(COLS):
            b.drop_column(name)
