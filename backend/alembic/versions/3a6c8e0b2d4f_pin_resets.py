"""pin_resets: a forgotten security PIN, reset through the provider (owner 2026-11-27, ADR-148)

One new table: the owner's request, the provider's answer and the one-time code (as a hash).
No existing table changes; a shop that never forgets its PIN never gets a row.
Rollback: `alembic downgrade 2f5b7d9e1a3c` drops only this table.

Revision ID: 3a6c8e0b2d4f
Revises: 2f5b7d9e1a3c
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "3a6c8e0b2d4f"
down_revision: str | None = "2f5b7d9e1a3c"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # idempotent: a database that already has the table is left alone
    if "pin_resets" in sa.inspect(op.get_bind()).get_table_names():
        return
    op.create_table(
        "pin_resets",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "shop_id",
            sa.Uuid(),
            sa.ForeignKey("shops.id", ondelete="CASCADE"),
            nullable=False,
            index=True,
        ),
        sa.Column(
            "user_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False
        ),
        sa.Column("status", sa.String(10), nullable=False, server_default="pending"),
        sa.Column("requested_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("decided_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("decided_by", sa.Uuid(), nullable=True),
        sa.Column("code_hash", sa.String(100), nullable=True),
        sa.Column("code_expires_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("used_at", sa.DateTime(timezone=True), nullable=True),
    )


def downgrade() -> None:
    op.drop_table("pin_resets")
