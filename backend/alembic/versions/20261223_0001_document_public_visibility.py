"""Let staff publish tournament documents to anonymous visitors.

Revision ID: 20261223_0001
Revises: 20261206_0001
Create Date: 2026-12-23 09:04:25.950612+00:00
"""
from alembic import op
import sqlalchemy as sa

revision = "20261223_0001"
down_revision = "20261206_0001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Existing documents stay private until staff opt in.
    op.add_column("tournament_documents", sa.Column("is_public", sa.Boolean(), nullable=False, server_default=sa.false()), schema="public")


def downgrade() -> None:
    op.drop_column("tournament_documents", "is_public", schema="public")
