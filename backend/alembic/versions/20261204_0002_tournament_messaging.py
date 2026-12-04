"""Persist staff tournament announcements and individual outcomes.

Revision ID: 20261204_0002
Revises: 20261204_0001
"""
from alembic import op
import sqlalchemy as sa

revision = "20261204_0002"
down_revision = "20261204_0001"
branch_labels = None
depends_on = None


def timestamps():
    return [sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now())]


def upgrade():
    op.create_table("messages", *timestamps(),
        sa.Column("confirmation_key", sa.String(36), nullable=False, unique=True),
        sa.Column("tournament_id", sa.Integer(), sa.ForeignKey("public.tournaments.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("author_id", sa.Uuid(), nullable=False),
        sa.Column("sender", sa.String(320), nullable=False),
        sa.Column("subject", sa.Text(), nullable=False),
        sa.Column("body_text", sa.Text(), nullable=False),
        sa.Column("body_html", sa.Text(), nullable=False), schema="public")
    op.create_table("message_recipients", *timestamps(),
        sa.Column("message_id", sa.Integer(), sa.ForeignKey("public.messages.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("registration_id", sa.Integer(), nullable=False),
        sa.Column("registration_number", sa.String(50), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("destination", sa.String(320)),
        sa.Column("outcome", sa.String(24), nullable=False),
        sa.Column("attempted_at", sa.DateTime(timezone=True)),
        sa.Column("completed_at", sa.DateTime(timezone=True)), schema="public")
    op.create_index("ix_public_message_recipients_message_id", "message_recipients", ["message_id"], schema="public")


def downgrade():
    op.drop_index("ix_public_message_recipients_message_id", table_name="message_recipients", schema="public")
    op.drop_table("message_recipients", schema="public")
    op.drop_table("messages", schema="public")
