"""Associate announcement media with private stored files.

Revision ID: 20261206_0001
Revises: 20261204_0002
Create Date: 2026-12-06 00:00:00+00:00
"""

import sqlalchemy as sa
from alembic import op

revision = "20261206_0001"
down_revision = "20261204_0002"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "message_files",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("message_id", sa.Integer(), sa.ForeignKey("public.messages.id", ondelete="RESTRICT")),
        sa.Column("file_id", sa.Integer(), sa.ForeignKey("public.stored_files.id", ondelete="RESTRICT"),
                  nullable=False, unique=True),
        sa.Column("author_id", sa.Uuid(), nullable=False),
        sa.Column("kind", sa.String(16), nullable=False),
        sa.Column("sha256", sa.String(64)),
        sa.CheckConstraint("kind IN ('inline', 'attachment')", name="ck_message_files_kind"),
        schema="public",
    )
    # Access is mediated by the API, not by Supabase's browser-facing data API.
    op.execute("ALTER TABLE public.message_files ENABLE ROW LEVEL SECURITY")


def downgrade():
    op.drop_table("message_files", schema="public")
