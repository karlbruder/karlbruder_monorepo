"""add walkover outcomes

Revision ID: 95964439832a
Revises: b1b5e2ed2c42
Create Date: 2026-12-24 17:04:49.143465+00:00
"""

from collections.abc import Sequence

from alembic import op
import sqlalchemy as sa

revision: str = '95964439832a'
down_revision: str | None = 'b1b5e2ed2c42'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.drop_constraint("ck_match_outcome", "matches", schema="public", type_="check")
    op.create_check_constraint(
        "ck_match_outcome",
        "matches",
        "outcome IN ('normal', 'a_absent', 'b_absent', 'both_absent', "
        "'a_walkover', 'b_walkover')",
        schema="public",
    )
    op.drop_constraint("ck_phase_kind", "phases", schema="public", type_="check")
    op.create_check_constraint(
        "ck_phase_kind",
        "phases",
        "kind IN ('qualification', 'finals', 'qualification_ties', "
        "'final_ties', 'tag_ties')",
        schema="public",
    )
    op.drop_constraint(
        "matches_first_blood_competitor_id_fkey",
        "matches",
        schema="public",
        type_="foreignkey",
    )
    op.drop_column("matches", "first_blood_competitor_id", schema="public")


def downgrade() -> None:
    op.add_column(
        "matches",
        sa.Column("first_blood_competitor_id", sa.Integer(), nullable=True),
        schema="public",
    )
    op.create_foreign_key(
        "matches_first_blood_competitor_id_fkey",
        "matches",
        "competitors",
        ["first_blood_competitor_id"],
        ["id"],
        source_schema="public",
        referent_schema="public",
        ondelete="RESTRICT",
    )
    op.drop_constraint("ck_phase_kind", "phases", schema="public", type_="check")
    op.create_check_constraint(
        "ck_phase_kind",
        "phases",
        "kind IN ('qualification', 'finals', 'qualification_ties', 'final_ties')",
        schema="public",
    )
    op.drop_constraint("ck_match_outcome", "matches", schema="public", type_="check")
    op.create_check_constraint(
        "ck_match_outcome",
        "matches",
        "outcome IN ('normal', 'a_absent', 'b_absent', 'both_absent')",
        schema="public",
    )
