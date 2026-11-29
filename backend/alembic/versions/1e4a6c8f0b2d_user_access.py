"""users: what the owner switched off for one staff member (owner 2026-11-27, ADR-146)

One nullable JSON column. NULL — every existing user — means "what the role allows", exactly as
before; the owner's switches are stored as {"can_export_share": false, …} and can only take away.
Rollback: `alembic downgrade b4d6f8a0c2e4` drops only this column.

Revision ID: 1e4a6c8f0b2d
Revises: b4d6f8a0c2e4
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "1e4a6c8f0b2d"
down_revision: str | None = "b4d6f8a0c2e4"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # idempotent: a database where the column is already there is left alone
    cols = {c["name"] for c in sa.inspect(op.get_bind()).get_columns("users")}
    if "access" in cols:
        return
    with op.batch_alter_table("users") as b:
        b.add_column(sa.Column("access", sa.JSON(), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("users") as b:
        b.drop_column("access")
