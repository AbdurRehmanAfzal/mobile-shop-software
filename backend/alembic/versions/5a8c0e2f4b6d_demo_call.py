"""the demo call of a customer (owner 2026-12-28, ADR-204)

* organisations.demo_call_at - when the provider will call the shopkeeper to show the software
* organisations.demo_note - a short note for that call ("wants accessories", "call after Asr")

NULL = no demo call, as before. Nothing existing changes.
Rollback: `alembic downgrade 4f7b9d1e3a5c` drops both columns.

Revision ID: 5a8c0e2f4b6d
Revises: 4f7b9d1e3a5c
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "5a8c0e2f4b6d"
down_revision: str | None = "4f7b9d1e3a5c"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    cols = {c["name"] for c in sa.inspect(op.get_bind()).get_columns("organisations")}
    with op.batch_alter_table("organisations") as b:  # a second run is safe
        if "demo_call_at" not in cols:
            b.add_column(sa.Column("demo_call_at", sa.DateTime(timezone=True), nullable=True))
        if "demo_note" not in cols:
            b.add_column(sa.Column("demo_note", sa.String(200), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("organisations") as b:
        b.drop_column("demo_note")
        b.drop_column("demo_call_at")
