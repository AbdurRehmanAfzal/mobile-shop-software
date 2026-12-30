"""an exchange may take back a phone the shop sold to that customer, as a return (owner 2026-12-30, ADR-213)

* exchanges.return_ids - the return documents the exchange made (a phone of the shop's own,
  taken back with its cut); NULL = none, as before
* exchanges.purchase_id may be empty - an exchange that only takes back the shop's own phone buys
  nothing (every existing row keeps its purchase)

Nothing existing changes.
Rollback: `alembic downgrade 8d1f3b5c7e9a` drops the column (purchase_id stays nullable: making it
NOT NULL again would fail once such an exchange exists).

Revision ID: 9e2a4c6d8f0b
Revises: 8d1f3b5c7e9a
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "9e2a4c6d8f0b"
down_revision: str | None = "8d1f3b5c7e9a"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    cols = {c["name"]: c for c in sa.inspect(op.get_bind()).get_columns("exchanges")}
    with op.batch_alter_table("exchanges") as b:  # a second run is safe
        if "return_ids" not in cols:
            b.add_column(sa.Column("return_ids", sa.JSON(), nullable=True))
        if not cols["purchase_id"]["nullable"]:
            b.alter_column("purchase_id", existing_type=sa.Uuid(), nullable=True)


def downgrade() -> None:
    with op.batch_alter_table("exchanges") as b:
        b.drop_column("return_ids")
