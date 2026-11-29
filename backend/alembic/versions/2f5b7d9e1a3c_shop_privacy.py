"""shop_privacy: the owner's security PIN and what it locks (owner 2026-11-27, ADR-147)

One new table, one row per shop that sets a PIN. A shop without a row — every existing shop — is
not locked anywhere and runs as before. The PIN is kept only as a bcrypt hash.
Rollback: `alembic downgrade 1e4a6c8f0b2d` drops only this table.

Revision ID: 2f5b7d9e1a3c
Revises: 1e4a6c8f0b2d
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "2f5b7d9e1a3c"
down_revision: str | None = "1e4a6c8f0b2d"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # idempotent: a database that already has the table is left alone
    if "shop_privacy" in sa.inspect(op.get_bind()).get_table_names():
        return
    op.create_table(
        "shop_privacy",
        sa.Column(
            "shop_id", sa.Uuid(), sa.ForeignKey("shops.id", ondelete="CASCADE"), primary_key=True
        ),
        sa.Column("pin_hash", sa.String(100), nullable=True),
        sa.Column("areas", sa.JSON(), nullable=True),
        sa.Column("timeout_min", sa.Integer(), nullable=False, server_default="5"),
        sa.Column("fails", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("locked_until", sa.DateTime(timezone=True), nullable=True),
        sa.Column("pin_version", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )


def downgrade() -> None:
    op.drop_table("shop_privacy")
