"""Add tournament offering capacity classification without changing existing occupancy.

Revision ID: d9e690d91189
Revises: 08aa3e5bbc62
Create Date: 2026-12-01 00:00:00+00:00
"""
from alembic import op
import sqlalchemy as sa

revision = "d9e690d91189"
down_revision = "08aa3e5bbc62"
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
