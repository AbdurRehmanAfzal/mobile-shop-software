"""organisations.frozen_at / frozen_by / frozen_reason: a customer the provider froze (owner 2026-12-05, ADR-170)

Three nullable columns. NULL = not frozen (every shop before this). No existing row changes.
Rollback: `alembic downgrade 6d9f1b3e5a7c` drops the columns.

Revision ID: 7e0a2c4f6b8d
Revises: 6d9f1b3e5a7c
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "7e0a2c4f6b8d"
down_revision: str | None = "6d9f1b3e5a7c"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

COLS = (
    ("frozen_at", sa.DateTime(timezone=True)),
    ("frozen_by", sa.Uuid()),
    ("frozen_reason", sa.String(200)),
)


def upgrade() -> None:
    # idempotent: a database that already has a column is left alone
    have = {c["name"] for c in sa.inspect(op.get_bind()).get_columns("organisations")}
    for name, kind in COLS:
        if name not in have:
            op.add_column("organisations", sa.Column(name, kind, nullable=True))


def downgrade() -> None:
    for name, _ in reversed(COLS):
        op.drop_column("organisations", name)
