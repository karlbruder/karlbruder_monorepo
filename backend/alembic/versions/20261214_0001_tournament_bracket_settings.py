"""Add tournament bracket settings."""

import sqlalchemy as sa

from alembic import op
from sqlalchemy.dialects.postgresql import JSONB


revision = "20261214_0001"
down_revision = "20261211_0001"

branch_labels = None
depends_on = None


def upgrade():
    op.add_column(
        "tournaments",
        sa.Column(
            "bracket_settings",
            JSONB(),
            nullable=True,
        ),
        schema="public",
    )


def downgrade():
    op.drop_column(
        "tournaments",
        "bracket_settings",
        schema="public",
    )