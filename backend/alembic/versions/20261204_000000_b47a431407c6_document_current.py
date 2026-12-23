"""Track current tournament documents without deleting history.

Revision ID: b47a431407c6
Revises: 902a2d4a9cbf
Create Date: 2026-12-04 00:00:00+00:00
"""
from alembic import op
import sqlalchemy as sa

revision = "b47a431407c6"
down_revision = "902a2d4a9cbf"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("tournament_documents", sa.Column("is_current", sa.Boolean(), nullable=False, server_default=sa.true()), schema="public")


def downgrade() -> None:
    op.drop_column("tournament_documents", "is_current", schema="public")
