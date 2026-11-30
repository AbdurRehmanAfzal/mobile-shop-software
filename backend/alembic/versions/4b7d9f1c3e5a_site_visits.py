"""site_visits + shop_requests.source / .landing: which channel brings visitors (owner 2026-11-30, ADR-156)

One new table of daily counts (a day, a public page, a source, how many) — no visitor, address or
device is stored. Two nullable columns on `shop_requests` say where a request came from; old
requests keep NULL. No existing row changes.
Rollback: `alembic downgrade 3a6c8e0b2d4f` drops the table and the two columns.

Revision ID: 4b7d9f1c3e5a
Revises: 3a6c8e0b2d4f
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "4b7d9f1c3e5a"
down_revision: str | None = "3a6c8e0b2d4f"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # idempotent: what is already there is left alone
    insp = sa.inspect(op.get_bind())
    if "site_visits" not in insp.get_table_names():
        op.create_table(
            "site_visits",
            sa.Column("id", sa.Uuid(), primary_key=True),
            sa.Column("day", sa.Date(), nullable=False, index=True),
            sa.Column("path", sa.String(80), nullable=False),
            sa.Column("source", sa.String(40), nullable=False),
            sa.Column("count", sa.Integer(), nullable=False, server_default="0"),
            sa.UniqueConstraint("day", "path", "source", name="uq_site_visits_day_path_source"),
        )
    have = {c["name"] for c in insp.get_columns("shop_requests")}
    if "source" not in have:
        op.add_column("shop_requests", sa.Column("source", sa.String(40), nullable=True))
    if "landing" not in have:
        op.add_column("shop_requests", sa.Column("landing", sa.String(80), nullable=True))


def downgrade() -> None:
    op.drop_column("shop_requests", "landing")
    op.drop_column("shop_requests", "source")
    op.drop_table("site_visits")
