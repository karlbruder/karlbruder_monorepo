"""drop obsolete match time expired flag

Revision ID: f654a21d7d96
Revises: 8dbc05e968c5
Create Date: 2026-12-26 17:42:24.931445+00:00
"""

from collections.abc import Sequence

from alembic import op
import sqlalchemy as sa


revision: str = 'f654a21d7d96'
down_revision: str | None = '8dbc05e968c5'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.drop_column('matches', 'time_expired', schema='public')


def downgrade() -> None:
    op.add_column('matches', sa.Column('time_expired', sa.BOOLEAN(), server_default=sa.text('false'), autoincrement=False, nullable=False), schema='public')
