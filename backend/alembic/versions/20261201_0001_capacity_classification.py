"""Add tournament offering capacity classification without changing existing occupancy.

Revision ID: 20261201_0001
Revises: 20261117_0002
Create Date: 2026-12-01 00:00:00+00:00
"""
from alembic import op
import sqlalchemy as sa

revision = "20261201_0001"
down_revision = "20261117_0002"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "tournament_products",
        sa.Column("consumes_capacity", sa.Boolean(), nullable=False, server_default=sa.true()),
        schema="public",
    )


def downgrade() -> None:
    op.drop_column("tournament_products", "consumes_capacity", schema="public")
