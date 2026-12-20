"""Allow a dedicated tournament cover document purpose.

Revision ID: 20261220_0001
Revises: 20261214_0002
"""
from alembic import op

revision = "20261220_0001"
down_revision = "20261214_0002"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.drop_constraint("ck_tournament_document_purpose", "tournament_documents", schema="public", type_="check")
    op.create_check_constraint(
        "ck_tournament_document_purpose",
        "tournament_documents",
        "purpose IS NULL OR purpose IN ('rules', 'cancellation_policy', 'cover')",
        schema="public",
    )


def downgrade() -> None:
    op.drop_constraint("ck_tournament_document_purpose", "tournament_documents", schema="public", type_="check")
    op.create_check_constraint(
        "ck_tournament_document_purpose",
        "tournament_documents",
        "purpose IS NULL OR purpose IN ('rules', 'cancellation_policy')",
        schema="public",
    )
