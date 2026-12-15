"""Persist competition rounds and participants by modality."""
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB
from alembic import op

revision = "20261214_0002"
down_revision = "20261214_0001"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table("bracket_competitions",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("tournament_id", sa.Integer(), sa.ForeignKey("public.tournaments.id", ondelete="CASCADE"), nullable=False),
        sa.Column("modality", sa.String(40), nullable=False),
        sa.Column("revision", sa.Integer(), nullable=False),
        sa.Column("state", JSONB(), nullable=False),
        sa.UniqueConstraint("tournament_id", "modality", name="uq_bracket_competition_modality"), schema="public")


def downgrade():
    op.drop_table("bracket_competitions", schema="public")
