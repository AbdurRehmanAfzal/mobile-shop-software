"""what kind of unit came in for repair (shopkeepers 2026-12-16, ADR-181)

* repair_jobs.device_type — phone / tablet / watch / laptop / other (NULL = not said)

Nothing existing changes. Rollback: `alembic downgrade 0b3d5f7a9c1e` drops it.

Revision ID: 1c4e6a8b0d2f
Revises: 0b3d5f7a9c1e
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "1c4e6a8b0d2f"
down_revision: str | None = "0b3d5f7a9c1e"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _columns(table: str) -> set[str]:
    return {c["name"] for c in sa.inspect(op.get_bind()).get_columns(table)}


def upgrade() -> None:
    if "device_type" not in _columns("repair_jobs"):
        op.add_column("repair_jobs", sa.Column("device_type", sa.String(12), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("repair_jobs") as t:
        t.drop_column("device_type")
