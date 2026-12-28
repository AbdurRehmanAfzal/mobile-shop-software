"""a fee payment can be corrected and undone (owner 2026-12-28, ADR-205)

* fee_payments.period_from / period_to - the days this payment paid for (set when approved)
* fee_payments.undo - the shop's package, fee, modules, special price and end date just before
  the payment was approved, and the end date it gave; an undo puts the first back only while the
  second is still the shop's end date
* fee_payments.voided_at / voided_by / void_reason - a payment taken back ("void"); the row stays
* fee_payments.replaces_id - the payment this one corrected

NULL = as before. Nothing existing changes.
Rollback: `alembic downgrade 5a8c0e2f4b6d` drops the columns.

Revision ID: 6b9d1f3a5c7e
Revises: 5a8c0e2f4b6d
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "6b9d1f3a5c7e"
down_revision: str | None = "5a8c0e2f4b6d"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

COLS = (
    ("period_from", sa.Date()),
    ("period_to", sa.Date()),
    ("undo", sa.JSON()),
    ("voided_at", sa.DateTime(timezone=True)),
    ("voided_by", sa.Uuid()),
    ("void_reason", sa.Text()),
    ("replaces_id", sa.Uuid()),
)


def upgrade() -> None:
    have = {c["name"] for c in sa.inspect(op.get_bind()).get_columns("fee_payments")}
    with op.batch_alter_table("fee_payments") as b:  # a second run is safe
        for name, kind in COLS:
            if name not in have:
                b.add_column(sa.Column(name, kind, nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("fee_payments") as b:
        for name, _ in reversed(COLS):
            b.drop_column(name)
