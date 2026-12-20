"""Store the tournament cover as a dedicated tournament image.

Revision ID: 20261220_0001
Revises: 20261214_0002
"""
from alembic import op
import sqlalchemy as sa

revision = "20261220_0001"
down_revision = "20261214_0002"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "tournaments",
        sa.Column("cover_archive_id", sa.Integer(), nullable=True),
        schema="public",
    )
    op.create_foreign_key(
        "fk_tournaments_cover_archive_id",
        "tournaments",
        "archived_files",
        ["cover_archive_id"],
        ["id"],
        source_schema="public",
        referent_schema="public",
        ondelete="RESTRICT",
    )


def downgrade() -> None:
    op.drop_constraint("fk_tournaments_cover_archive_id", "tournaments", schema="public", type_="foreignkey")
    op.drop_column("tournaments", "cover_archive_id", schema="public")
