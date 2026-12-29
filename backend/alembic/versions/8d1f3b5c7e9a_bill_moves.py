"""what a return left on a bill can pay another open bill (owner 2026-12-29, ADR-209)

* invoices.moved_in / moved_out - a note on both bills of paid moved from a bill whose goods came
  back onto another open bill of the same person (no money, no posting)

NULL = as before. Nothing existing changes.
Rollback: `alembic downgrade 7c0e2a4b6d8f` drops the columns.

Revision ID: 8d1f3b5c7e9a
Revises: 7c0e2a4b6d8f
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "8d1f3b5c7e9a"
down_revision: str | None = "7c0e2a4b6d8f"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

COLS = ("moved_in", "moved_out")


def upgrade() -> None:
    have = {c["name"] for c in sa.inspect(op.get_bind()).get_columns("invoices")}
    with op.batch_alter_table("invoices") as b:  # a second run is safe
        for name in COLS:
            if name not in have:
                b.add_column(sa.Column(name, sa.JSON(), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("invoices") as b:
        for name in reversed(COLS):
            b.drop_column(name)
