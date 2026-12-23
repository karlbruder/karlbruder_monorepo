"""Track current tournament documents without deleting history.

Revision ID: 20261204_0001
Revises: 20261202_0001
Create Date: 2026-12-04 00:00:00+00:00
"""
from alembic import op
import sqlalchemy as sa

revision = "20261204_0001"
down_revision = "20261202_0001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("tournament_documents", sa.Column("is_current", sa.Boolean(), nullable=False, server_default=sa.true()), schema="public")


def downgrade() -> None:
    op.drop_column("tournament_documents", "is_current", schema="public")
