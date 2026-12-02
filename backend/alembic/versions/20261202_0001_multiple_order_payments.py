"""Allow multiple payment receipts per order.

Revision ID: 20261202_0001
Revises: 20261201_0001
"""
from alembic import op

revision = "20261202_0001"
down_revision = "20261201_0001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.drop_constraint("uq_payments_order_id", "payments", schema="public", type_="unique")


def downgrade() -> None:
    op.create_unique_constraint("uq_payments_order_id", "payments", ["order_id"], schema="public")
