"""organisations.signup_source: a shop its owner opened himself, and from which channel (owner 2026-11-30, ADR-157)

One nullable column. NULL = opened by the provider (every shop before this). No existing row changes.
Rollback: `alembic downgrade 4b7d9f1c3e5a` drops the column.

Revision ID: 5c8e0a2d4f6b
Revises: 4b7d9f1c3e5a
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "5c8e0a2d4f6b"
down_revision: str | None = "4b7d9f1c3e5a"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # idempotent: a database that already has the column is left alone
    have = {c["name"] for c in sa.inspect(op.get_bind()).get_columns("organisations")}
    if "signup_source" not in have:
        op.add_column("organisations", sa.Column("signup_source", sa.String(40), nullable=True))


def downgrade() -> None:
    op.drop_column("organisations", "signup_source")
