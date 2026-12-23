"""a person's own types (shopkeepers 2026-12-23, ADR-202)

* parties.tags - the shop's own words for a person ("Committee", "Rider"), beside the five
  built-in kinds; NULL = none, as before

Nothing existing changes. Rollback: `alembic downgrade 3e6a8c0d2f4b` drops the column.

Revision ID: 4f7b9d1e3a5c
Revises: 3e6a8c0d2f4b
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "4f7b9d1e3a5c"
down_revision: str | None = "3e6a8c0d2f4b"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    cols = {c["name"] for c in sa.inspect(op.get_bind()).get_columns("parties")}
    if "tags" not in cols:  # a second run is safe
        with op.batch_alter_table("parties") as b:
            b.add_column(sa.Column("tags", sa.JSON(), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("parties") as b:
        b.drop_column("tags")
