"""Drop the leftover tournament catalog discipline text.

Contested activities now live on disciplines and tournament_disciplines.

Revision ID: 20261220_0003
Revises: 20261220_0002
"""

from alembic import op
import sqlalchemy as sa

revision = "20261220_0003"
down_revision = "20261220_0002"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.drop_column("tournaments", "discipline", schema="public")


def downgrade() -> None:
    op.add_column(
        "tournaments",
        sa.Column("discipline", sa.String(length=80), nullable=True),
        schema="public",
    )
