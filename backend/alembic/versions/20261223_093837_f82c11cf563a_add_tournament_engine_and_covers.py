"""add tournament engine and covers

Revision ID: f82c11cf563a
Revises: 7413b618a82b
Create Date: 2026-12-23 09:38:37.621422+00:00
"""

from collections.abc import Sequence

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "f82c11cf563a"
down_revision: str | None = "7413b618a82b"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "disciplines",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column("slug", sa.String(length=40), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("slug", name="uq_disciplines_slug"),
        schema="public",
    )
    op.create_table(
        "tournament_arenas",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column("tournament_id", sa.Integer(), nullable=False),
        sa.Column("number", sa.Integer(), nullable=False),
        sa.Column("club", sa.String(length=200), nullable=False),
        sa.Column("judge_name", sa.String(length=200), nullable=False),
        sa.CheckConstraint(
            "number BETWEEN 1 AND 60", name="ck_tournament_arena_number"
        ),
        sa.ForeignKeyConstraint(
            ["tournament_id"], ["public.tournaments.id"], ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "tournament_id", "number", name="uq_tournament_arena_number"
        ),
        schema="public",
    )
    op.create_table(
        "tournament_disciplines",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column("tournament_id", sa.Integer(), nullable=False),
        sa.Column("discipline_id", sa.Integer(), nullable=False),
        sa.Column("points_limbs", sa.Integer(), nullable=False),
        sa.Column("points_torso", sa.Integer(), nullable=False),
        sa.Column("points_head", sa.Integer(), nullable=False),
        sa.Column("match_time_limit_seconds", sa.Integer(), nullable=False),
        sa.Column("qualification_format", sa.String(length=32), nullable=False),
        sa.Column("finals_format", sa.String(length=32), nullable=False),
        sa.Column("scoring_method", sa.String(length=32), nullable=False),
        sa.Column("scoring_double_enabled", sa.Boolean(), nullable=False),
        sa.Column("control_points_mode", sa.String(length=16), nullable=False),
        sa.Column("control_points_value", sa.Integer(), nullable=True),
        sa.CheckConstraint(
            "finals_format IN ('none', 'swiss', 'round_robin', 'single_elimination', 'double_elimination')",
            name="ck_tournament_discipline_finals_format",
        ),
        sa.CheckConstraint(
            "qualification_format <> 'none' OR finals_format <> 'none'",
            name="ck_tournament_discipline_phase_configured",
        ),
        sa.CheckConstraint(
            "qualification_format IN ('none', 'swiss', 'round_robin', 'single_elimination', 'double_elimination')",
            name="ck_tournament_discipline_qualification_format",
        ),
        sa.CheckConstraint(
            "match_time_limit_seconds > 0", name="ck_tournament_discipline_duration"
        ),
        sa.CheckConstraint(
            "points_head BETWEEN 0 AND 3", name="ck_tournament_discipline_head"
        ),
        sa.CheckConstraint(
            "points_limbs > 0 OR points_torso > 0 OR points_head > 0",
            name="ck_tournament_discipline_points_present",
        ),
        sa.CheckConstraint(
            "points_limbs BETWEEN 0 AND 3", name="ck_tournament_discipline_limbs"
        ),
        sa.CheckConstraint(
            "points_torso BETWEEN 0 AND 3", name="ck_tournament_discipline_torso"
        ),
        sa.ForeignKeyConstraint(
            ["discipline_id"], ["public.disciplines.id"], ondelete="RESTRICT"
        ),
        sa.ForeignKeyConstraint(
            ["tournament_id"], ["public.tournaments.id"], ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "tournament_id", "discipline_id", name="uq_tournament_discipline"
        ),
        schema="public",
    )
    op.create_table(
        "brackets",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column("tournament_discipline_id", sa.Integer(), nullable=False),
        sa.Column("revision", sa.Integer(), nullable=False),
        sa.Column(
            "completed", sa.Boolean(), server_default=sa.text("false"), nullable=False
        ),
        sa.Column(
            "published", sa.Boolean(), server_default=sa.text("false"), nullable=False
        ),
        sa.Column("round_count", sa.Integer(), nullable=True),
        sa.Column("configured_round_count", sa.Integer(), nullable=True),
        sa.Column("qualification_field_size", sa.Integer(), nullable=True),
        sa.Column(
            "qualification_early_finish_actor", sa.String(length=64), nullable=True
        ),
        sa.Column(
            "qualification_early_finish_at", sa.DateTime(timezone=True), nullable=True
        ),
        sa.CheckConstraint(
            "(qualification_early_finish_at IS NULL AND qualification_early_finish_actor IS NULL) OR (qualification_early_finish_at IS NOT NULL AND qualification_early_finish_actor IS NOT NULL)",
            name="ck_bracket_early_finish_fields",
        ),
        sa.CheckConstraint("revision >= 0", name="ck_bracket_revision"),
        sa.ForeignKeyConstraint(
            ["tournament_discipline_id"],
            ["public.tournament_disciplines.id"],
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "tournament_discipline_id", name="uq_bracket_tournament_discipline"
        ),
        schema="public",
    )
    op.create_table(
        "competitors",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column("bracket_id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=True),
        sa.Column("registration_id", sa.Integer(), nullable=True),
        sa.Column("display_name", sa.String(length=200), nullable=False),
        sa.Column("club", sa.String(length=200), nullable=False),
        sa.Column("experience", sa.Integer(), nullable=True),
        sa.Column(
            "experience_known",
            sa.Boolean(),
            server_default=sa.text("false"),
            nullable=False,
        ),
        sa.Column(
            "active", sa.Boolean(), server_default=sa.text("true"), nullable=False
        ),
        sa.Column("final_position", sa.Integer(), nullable=True),
        sa.CheckConstraint(
            "experience IS NULL OR experience BETWEEN 0 AND 100",
            name="ck_competitor_experience",
        ),
        sa.CheckConstraint(
            "final_position IS NULL OR final_position >= 1",
            name="ck_competitor_final_position",
        ),
        sa.ForeignKeyConstraint(
            ["bracket_id"], ["public.brackets.id"], ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(
            ["registration_id"],
            ["public.tournament_registrations.id"],
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id"),
        schema="public",
    )
    op.create_index(
        "uq_competitor_final_position",
        "competitors",
        ["bracket_id", "final_position"],
        unique=True,
        schema="public",
        postgresql_where=sa.text("final_position IS NOT NULL"),
    )
    op.create_index(
        "uq_competitor_registration",
        "competitors",
        ["bracket_id", "registration_id"],
        unique=True,
        schema="public",
        postgresql_where=sa.text("registration_id IS NOT NULL"),
    )
    op.create_table(
        "phases",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column("bracket_id", sa.Integer(), nullable=False),
        sa.Column("kind", sa.String(length=32), nullable=False),
        sa.CheckConstraint(
            "kind IN ('qualification', 'finals', 'qualification_ties', 'final_ties')",
            name="ck_phase_kind",
        ),
        sa.ForeignKeyConstraint(
            ["bracket_id"], ["public.brackets.id"], ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("bracket_id", "kind", name="uq_phase_bracket_kind"),
        schema="public",
    )
    op.create_table(
        "competition_rounds",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column("phase_id", sa.Integer(), nullable=False),
        sa.Column("number", sa.Integer(), nullable=False),
        sa.Column("bye_competitor_id", sa.Integer(), nullable=True),
        sa.Column(
            "closed", sa.Boolean(), server_default=sa.text("false"), nullable=False
        ),
        sa.Column(
            "published", sa.Boolean(), server_default=sa.text("false"), nullable=False
        ),
        sa.Column("pairing", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("points_limbs", sa.Integer(), nullable=True),
        sa.Column("points_torso", sa.Integer(), nullable=True),
        sa.Column("points_head", sa.Integer(), nullable=True),
        sa.Column("match_time_limit_seconds", sa.Integer(), nullable=True),
        sa.CheckConstraint("number >= 1", name="ck_competition_round_number"),
        sa.ForeignKeyConstraint(
            ["bye_competitor_id"], ["public.competitors.id"], ondelete="RESTRICT"
        ),
        sa.ForeignKeyConstraint(["phase_id"], ["public.phases.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("phase_id", "number", name="uq_competition_round_number"),
        schema="public",
    )
    op.create_table(
        "swiss_plan_pairings",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column("bracket_id", sa.Integer(), nullable=False),
        sa.Column("sequence", sa.Integer(), nullable=False),
        sa.Column("competitor_a_id", sa.Integer(), nullable=False),
        sa.Column("competitor_b_id", sa.Integer(), nullable=True),
        sa.CheckConstraint(
            "competitor_b_id IS NULL OR competitor_a_id <> competitor_b_id",
            name="ck_swiss_plan_pairing_distinct_competitors",
        ),
        sa.CheckConstraint("sequence >= 1", name="ck_swiss_plan_pairing_sequence"),
        sa.ForeignKeyConstraint(
            ["bracket_id"], ["public.brackets.id"], ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(
            ["competitor_a_id"], ["public.competitors.id"], ondelete="RESTRICT"
        ),
        sa.ForeignKeyConstraint(
            ["competitor_b_id"], ["public.competitors.id"], ondelete="RESTRICT"
        ),
        sa.PrimaryKeyConstraint("id"),
        schema="public",
    )
    op.create_index(
        "uq_swiss_plan_pairing_bye",
        "swiss_plan_pairings",
        ["bracket_id", "sequence"],
        unique=True,
        schema="public",
        postgresql_where=sa.text("competitor_b_id IS NULL"),
    )
    op.create_table(
        "matches",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column("round_id", sa.Integer(), nullable=False),
        sa.Column("public_id", sa.String(length=32), nullable=False),
        sa.Column("competitor_a_id", sa.Integer(), nullable=False),
        sa.Column("competitor_b_id", sa.Integer(), nullable=False),
        sa.Column("score_a", sa.Integer(), nullable=False),
        sa.Column("score_b", sa.Integer(), nullable=False),
        sa.Column(
            "confirmed", sa.Boolean(), server_default=sa.text("false"), nullable=False
        ),
        sa.Column("video", sa.Text(), nullable=False),
        sa.Column("outcome", sa.String(length=16), nullable=False),
        sa.Column("first_blood_competitor_id", sa.Integer(), nullable=True),
        sa.Column("yellow_a", sa.Integer(), nullable=False),
        sa.Column("yellow_b", sa.Integer(), nullable=False),
        sa.Column("red_a", sa.Integer(), nullable=False),
        sa.Column("red_b", sa.Integer(), nullable=False),
        sa.Column(
            "time_expired",
            sa.Boolean(),
            server_default=sa.text("false"),
            nullable=False,
        ),
        sa.Column("arena_number", sa.Integer(), nullable=True),
        sa.Column("judge_club_conflict_count", sa.Integer(), nullable=True),
        sa.Column("judge_or_competitor_club_missing", sa.Boolean(), nullable=True),
        sa.CheckConstraint(
            "outcome IN ('normal', 'a_absent', 'b_absent', 'both_absent')",
            name="ck_match_outcome",
        ),
        sa.CheckConstraint(
            "competitor_a_id <> competitor_b_id", name="ck_match_distinct_competitors"
        ),
        sa.ForeignKeyConstraint(
            ["competitor_a_id"], ["public.competitors.id"], ondelete="RESTRICT"
        ),
        sa.ForeignKeyConstraint(
            ["competitor_b_id"], ["public.competitors.id"], ondelete="RESTRICT"
        ),
        sa.ForeignKeyConstraint(
            ["first_blood_competitor_id"],
            ["public.competitors.id"],
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["round_id"], ["public.competition_rounds.id"], ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("round_id", "public_id", name="uq_match_public_id"),
        schema="public",
    )
    op.create_table(
        "round_arenas",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column("round_id", sa.Integer(), nullable=False),
        sa.Column("number", sa.Integer(), nullable=False),
        sa.Column("club", sa.String(length=200), nullable=False),
        sa.Column("judge_name", sa.String(length=200), nullable=False),
        sa.ForeignKeyConstraint(
            ["round_id"], ["public.competition_rounds.id"], ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("round_id", "number", name="uq_round_arena_number"),
        schema="public",
    )
    op.create_table(
        "match_exchanges",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column("match_id", sa.Integer(), nullable=False),
        sa.Column("number", sa.Integer(), nullable=False),
        sa.Column("side", sa.String(length=8), nullable=False),
        sa.Column("kind", sa.String(length=16), nullable=False),
        sa.Column("seconds", sa.Integer(), nullable=True),
        sa.Column("points", sa.Integer(), nullable=False),
        sa.CheckConstraint(
            "kind IN ('limbs', 'torso', 'head', 'control', 'none', 'inconclusive')",
            name="ck_match_exchange_kind",
        ),
        sa.CheckConstraint("side IN ('a', 'b', 'none')", name="ck_match_exchange_side"),
        sa.CheckConstraint("number >= 1", name="ck_match_exchange_number"),
        sa.ForeignKeyConstraint(
            ["match_id"], ["public.matches.id"], ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("match_id", "number", name="uq_match_exchange_number"),
        schema="public",
    )
    op.alter_column(
        "tournament_registrations",
        "school_or_team_name",
        new_column_name="club",
        schema="public",
    )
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
    op.drop_column("tournaments", "discipline", schema="public")


def downgrade() -> None:
    op.add_column(
        "tournaments",
        sa.Column(
            "discipline", sa.VARCHAR(length=80), autoincrement=False, nullable=True
        ),
        schema="public",
    )
    op.drop_constraint(
        "fk_tournaments_cover_archive_id",
        "tournaments",
        schema="public",
        type_="foreignkey",
    )
    op.drop_column("tournaments", "cover_archive_id", schema="public")
    op.alter_column(
        "tournament_registrations",
        "club",
        new_column_name="school_or_team_name",
        schema="public",
    )
    op.drop_table("match_exchanges", schema="public")
    op.drop_table("round_arenas", schema="public")
    op.drop_table("matches", schema="public")
    op.drop_index(
        "uq_swiss_plan_pairing_bye",
        table_name="swiss_plan_pairings",
        schema="public",
        postgresql_where=sa.text("competitor_b_id IS NULL"),
    )
    op.drop_table("swiss_plan_pairings", schema="public")
    op.drop_table("competition_rounds", schema="public")
    op.drop_table("phases", schema="public")
    op.drop_index(
        "uq_competitor_registration",
        table_name="competitors",
        schema="public",
        postgresql_where=sa.text("registration_id IS NOT NULL"),
    )
    op.drop_index(
        "uq_competitor_final_position",
        table_name="competitors",
        schema="public",
        postgresql_where=sa.text("final_position IS NOT NULL"),
    )
    op.drop_table("competitors", schema="public")
    op.drop_table("brackets", schema="public")
    op.drop_table("tournament_disciplines", schema="public")
    op.drop_table("tournament_arenas", schema="public")
    op.drop_table("disciplines", schema="public")
