"""Persist tournament conduction configuration and retry receipts.

Revision ID: 20261211_0001
Revises: 20261204_0002
"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision = "20261211_0001"
down_revision = "20261204_0002"
branch_labels = None
depends_on = None


def timestamps():
    return [
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    ]


def upgrade():
    op.create_table(
        "tournament_conductions", *timestamps(),
        sa.Column("tournament_id", sa.Integer(), sa.ForeignKey("public.tournaments.id"), nullable=False),
        sa.Column("state", sa.String(16), nullable=False),
        sa.Column("revision", sa.Integer(), nullable=False),
        sa.Column("draft_version_id", sa.Integer()),
        sa.Column("bound_version_id", sa.Integer()),
        sa.UniqueConstraint("tournament_id", name="uq_conduction_tournament"),
        sa.CheckConstraint("revision >= 0", name="ck_conduction_revision"),
        sa.CheckConstraint("state IN ('preparing', 'running', 'completed', 'cancelled')", name="ck_conduction_state"),
        schema="public",
    )
    op.create_table(
        "conduction_config_versions", *timestamps(),
        sa.Column("conduction_id", sa.Integer(), sa.ForeignKey("public.tournament_conductions.id"), nullable=False),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("configuration", JSONB(), nullable=False),
        sa.Column("created_by", sa.Uuid(), nullable=False),
        sa.UniqueConstraint("conduction_id", "version", name="uq_conduction_config_ordinal"),
        sa.UniqueConstraint("conduction_id", "id", name="uq_conduction_config_scope"),
        sa.CheckConstraint("version > 0", name="ck_conduction_config_version_positive"),
        schema="public",
    )
    for name, column in (("fk_conduction_draft_version", "draft_version_id"),
                         ("fk_conduction_bound_version", "bound_version_id")):
        op.create_foreign_key(name, "tournament_conductions", "conduction_config_versions",
                              ["id", column], ["conduction_id", "id"],
                              source_schema="public", referent_schema="public")
    op.create_table(
        "conduction_mutation_receipts", *timestamps(),
        sa.Column("conduction_id", sa.Integer(), sa.ForeignKey("public.tournament_conductions.id"), nullable=False),
        sa.Column("actor_subject", sa.Uuid(), nullable=False),
        sa.Column("operation_scope", sa.String(100), nullable=False),
        sa.Column("idempotency_key", sa.String(200), nullable=False),
        sa.Column("request_hash", sa.String(64), nullable=False),
        sa.Column("response", JSONB(), nullable=False),
        sa.UniqueConstraint("actor_subject", "operation_scope", "idempotency_key", name="uq_conduction_receipt_key"),
        schema="public",
    )


def downgrade():
    op.drop_table("conduction_mutation_receipts", schema="public")
    op.drop_constraint("fk_conduction_draft_version", "tournament_conductions", schema="public", type_="foreignkey")
    op.drop_constraint("fk_conduction_bound_version", "tournament_conductions", schema="public", type_="foreignkey")
    op.drop_table("conduction_config_versions", schema="public")
    op.drop_table("tournament_conductions", schema="public")
