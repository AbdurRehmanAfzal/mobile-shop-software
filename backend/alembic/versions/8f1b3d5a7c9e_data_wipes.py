"""data_wipes: what the provider cleared or removed for ever, and the copy taken first (owner 2026-12-06, ADR-171)

A new table of the provider's own; no existing table or row changes.
Rollback: `alembic downgrade 7e0a2c4f6b8d` drops the table (the copies on disk stay).

Revision ID: 8f1b3d5a7c9e
Revises: 7e0a2c4f6b8d
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "8f1b3d5a7c9e"
down_revision: str | None = "7e0a2c4f6b8d"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # idempotent: a database that already has the table is left alone
    if "data_wipes" in sa.inspect(op.get_bind()).get_table_names():
        return
    op.create_table(
        "data_wipes",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("organisation_id", sa.Uuid(), nullable=False),
        sa.Column("kind", sa.String(10), nullable=False),
        sa.Column("name", sa.String(200), nullable=False),
        sa.Column("shops", sa.JSON(), nullable=False),
        sa.Column("owner_name", sa.String(200)),
        sa.Column("owner_phone", sa.String(20)),
        sa.Column("reason", sa.String(200), nullable=False),
        sa.Column("done_by", sa.Uuid()),
        sa.Column("done_by_name", sa.String(200)),
        sa.Column("done_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("rows", sa.JSON(), nullable=False),
        sa.Column("total_rows", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("copy_path", sa.String(300), nullable=False),
        sa.Column("copy_bytes", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("files_moved", sa.Integer(), nullable=False, server_default="0"),
    )
    op.create_index("ix_data_wipes_organisation_id", "data_wipes", ["organisation_id"])


def downgrade() -> None:
    op.drop_index("ix_data_wipes_organisation_id", table_name="data_wipes")
    op.drop_table("data_wipes")
