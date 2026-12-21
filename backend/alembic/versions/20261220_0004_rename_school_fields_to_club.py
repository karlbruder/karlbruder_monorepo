"""Rename leftover school and team fields to club.

Revision ID: 20261220_0004
Revises: 20261220_0003
"""

from alembic import op

revision = "20261220_0004"
down_revision = "20261220_0003"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.alter_column(
        "tournament_registrations",
        "school_or_team_name",
        new_column_name="club",
        schema="public",
    )
    op.alter_column(
        "tournament_arenas",
        "school",
        new_column_name="club",
        schema="public",
    )
    op.alter_column(
        "round_arenas",
        "school",
        new_column_name="club",
        schema="public",
    )
    op.alter_column(
        "matches",
        "judge_school_conflict_count",
        new_column_name="judge_club_conflict_count",
        schema="public",
    )
    op.alter_column(
        "matches",
        "judge_or_competitor_school_missing",
        new_column_name="judge_or_competitor_club_missing",
        schema="public",
    )


def downgrade() -> None:
    op.alter_column(
        "matches",
        "judge_or_competitor_club_missing",
        new_column_name="judge_or_competitor_school_missing",
        schema="public",
    )
    op.alter_column(
        "matches",
        "judge_club_conflict_count",
        new_column_name="judge_school_conflict_count",
        schema="public",
    )
    op.alter_column(
        "round_arenas",
        "club",
        new_column_name="school",
        schema="public",
    )
    op.alter_column(
        "tournament_arenas",
        "club",
        new_column_name="school",
        schema="public",
    )
    op.alter_column(
        "tournament_registrations",
        "club",
        new_column_name="school_or_team_name",
        schema="public",
    )
