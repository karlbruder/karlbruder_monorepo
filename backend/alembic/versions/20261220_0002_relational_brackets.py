"""Replace mutable competition JSON with relational sporting tables.

Existing bracket settings and competition state are discarded. This branch
revision was never merged, and the owner authorized losing that data.

Revision ID: 20261220_0002
Revises: 20261220_0001
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB

revision = "20261220_0002"
down_revision = "20261220_0001"
branch_labels = None
depends_on = None


def timestamps():
    return [
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    ]


def upgrade() -> None:
    op.create_table(
        "disciplines",
        *timestamps(),
        sa.Column("slug", sa.String(40), nullable=False),
        sa.UniqueConstraint("slug", name="uq_disciplines_slug"),
        schema="public",
    )
    op.create_table(
        "tournament_disciplines",
        *timestamps(),
        sa.Column("tournament_id", sa.Integer(), sa.ForeignKey("public.tournaments.id", ondelete="CASCADE"), nullable=False),
        sa.Column("discipline_id", sa.Integer(), sa.ForeignKey("public.disciplines.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("points_limbs", sa.Integer(), nullable=False),
        sa.Column("points_torso", sa.Integer(), nullable=False),
        sa.Column("points_head", sa.Integer(), nullable=False),
        sa.Column("match_time_limit_seconds", sa.Integer(), nullable=False),
        sa.Column("qualification_format", sa.String(32), nullable=False),
        sa.Column("finals_format", sa.String(32), nullable=False),
        sa.Column("scoring_method", sa.String(32), nullable=False),
        sa.Column("scoring_double_enabled", sa.Boolean(), nullable=False),
        sa.Column("control_points_mode", sa.String(16), nullable=False),
        sa.Column("control_points_value", sa.Integer()),
        sa.UniqueConstraint("tournament_id", "discipline_id", name="uq_tournament_discipline"),
        sa.CheckConstraint("points_limbs BETWEEN 0 AND 3", name="ck_tournament_discipline_limbs"),
        sa.CheckConstraint("points_torso BETWEEN 0 AND 3", name="ck_tournament_discipline_torso"),
        sa.CheckConstraint("points_head BETWEEN 0 AND 3", name="ck_tournament_discipline_head"),
        sa.CheckConstraint("points_limbs > 0 OR points_torso > 0 OR points_head > 0", name="ck_tournament_discipline_points_present"),
        sa.CheckConstraint("match_time_limit_seconds > 0", name="ck_tournament_discipline_duration"),
        sa.CheckConstraint("qualification_format IN ('none', 'swiss', 'round_robin', 'single_elimination', 'double_elimination')", name="ck_tournament_discipline_qualification_format"),
        sa.CheckConstraint("finals_format IN ('none', 'swiss', 'round_robin', 'single_elimination', 'double_elimination')", name="ck_tournament_discipline_finals_format"),
        sa.CheckConstraint("qualification_format <> 'none' OR finals_format <> 'none'", name="ck_tournament_discipline_phase_configured"),
        schema="public",
    )
    op.create_table(
        "tournament_arenas",
        *timestamps(),
        sa.Column("tournament_id", sa.Integer(), sa.ForeignKey("public.tournaments.id", ondelete="CASCADE"), nullable=False),
        sa.Column("number", sa.Integer(), nullable=False),
        sa.Column("school", sa.String(200), nullable=False),
        sa.Column("judge_name", sa.String(200), nullable=False),
        sa.UniqueConstraint("tournament_id", "number", name="uq_tournament_arena_number"),
        sa.CheckConstraint("number BETWEEN 1 AND 60", name="ck_tournament_arena_number"),
        schema="public",
    )
    op.create_table(
        "brackets",
        *timestamps(),
        sa.Column("tournament_discipline_id", sa.Integer(), sa.ForeignKey("public.tournament_disciplines.id", ondelete="CASCADE"), nullable=False),
        sa.Column("revision", sa.Integer(), nullable=False),
        sa.Column("completed", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("published", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("round_count", sa.Integer()),
        sa.Column("configured_round_count", sa.Integer()),
        sa.Column("qualification_field_size", sa.Integer()),
        sa.Column("qualification_early_finish_actor", sa.String(64)),
        sa.Column("qualification_early_finish_at", sa.DateTime(timezone=True)),
        sa.UniqueConstraint("tournament_discipline_id", name="uq_bracket_tournament_discipline"),
        sa.CheckConstraint("revision >= 0", name="ck_bracket_revision"),
        sa.CheckConstraint(
            "(qualification_early_finish_at IS NULL AND qualification_early_finish_actor IS NULL) OR "
            "(qualification_early_finish_at IS NOT NULL AND qualification_early_finish_actor IS NOT NULL)",
            name="ck_bracket_early_finish_fields",
        ),
        schema="public",
    )
    op.create_table(
        "competitors",
        *timestamps(),
        sa.Column("bracket_id", sa.Integer(), sa.ForeignKey("public.brackets.id", ondelete="CASCADE"), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=True),
        sa.Column("registration_id", sa.Integer(), sa.ForeignKey("public.tournament_registrations.id", ondelete="RESTRICT")),
        sa.Column("display_name", sa.String(200), nullable=False),
        sa.Column("club", sa.String(200), nullable=False),
        sa.Column("experience", sa.Integer()),
        sa.Column("experience_known", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("final_position", sa.Integer()),
        sa.CheckConstraint("experience IS NULL OR experience BETWEEN 0 AND 100", name="ck_competitor_experience"),
        sa.CheckConstraint("final_position IS NULL OR final_position >= 1", name="ck_competitor_final_position"),
        schema="public",
    )
    op.create_index(
        "uq_competitor_registration",
        "competitors",
        ["bracket_id", "registration_id"],
        unique=True,
        schema="public",
        postgresql_where=sa.text("registration_id IS NOT NULL"),
    )
    op.create_index(
        "uq_competitor_final_position",
        "competitors",
        ["bracket_id", "final_position"],
        unique=True,
        schema="public",
        postgresql_where=sa.text("final_position IS NOT NULL"),
    )
    op.create_table(
        "swiss_plan_pairings",
        *timestamps(),
        sa.Column("bracket_id", sa.Integer(), sa.ForeignKey("public.brackets.id", ondelete="CASCADE"), nullable=False),
        sa.Column("sequence", sa.Integer(), nullable=False),
        sa.Column("competitor_a_id", sa.Integer(), sa.ForeignKey("public.competitors.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("competitor_b_id", sa.Integer(), sa.ForeignKey("public.competitors.id", ondelete="RESTRICT")),
        sa.CheckConstraint("sequence >= 1", name="ck_swiss_plan_pairing_sequence"),
        sa.CheckConstraint(
            "competitor_b_id IS NULL OR competitor_a_id <> competitor_b_id",
            name="ck_swiss_plan_pairing_distinct_competitors",
        ),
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
        "phases",
        *timestamps(),
        sa.Column("bracket_id", sa.Integer(), sa.ForeignKey("public.brackets.id", ondelete="CASCADE"), nullable=False),
        sa.Column("kind", sa.String(32), nullable=False),
        sa.UniqueConstraint("bracket_id", "kind", name="uq_phase_bracket_kind"),
        sa.CheckConstraint("kind IN ('qualification', 'finals', 'qualification_ties', 'final_ties')", name="ck_phase_kind"),
        schema="public",
    )
    op.create_table(
        "competition_rounds",
        *timestamps(),
        sa.Column("phase_id", sa.Integer(), sa.ForeignKey("public.phases.id", ondelete="CASCADE"), nullable=False),
        sa.Column("number", sa.Integer(), nullable=False),
        sa.Column("bye_competitor_id", sa.Integer(), sa.ForeignKey("public.competitors.id", ondelete="RESTRICT")),
        sa.Column("closed", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("published", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("pairing", JSONB()),
        sa.Column("points_limbs", sa.Integer()),
        sa.Column("points_torso", sa.Integer()),
        sa.Column("points_head", sa.Integer()),
        sa.Column("match_time_limit_seconds", sa.Integer()),
        sa.UniqueConstraint("phase_id", "number", name="uq_competition_round_number"),
        sa.CheckConstraint("number >= 1", name="ck_competition_round_number"),
        schema="public",
    )
    op.create_table(
        "round_arenas",
        *timestamps(),
        sa.Column("round_id", sa.Integer(), sa.ForeignKey("public.competition_rounds.id", ondelete="CASCADE"), nullable=False),
        sa.Column("number", sa.Integer(), nullable=False),
        sa.Column("school", sa.String(200), nullable=False),
        sa.Column("judge_name", sa.String(200), nullable=False),
        sa.UniqueConstraint("round_id", "number", name="uq_round_arena_number"),
        schema="public",
    )
    op.create_table(
        "matches",
        *timestamps(),
        sa.Column("round_id", sa.Integer(), sa.ForeignKey("public.competition_rounds.id", ondelete="CASCADE"), nullable=False),
        sa.Column("public_id", sa.String(32), nullable=False),
        sa.Column("competitor_a_id", sa.Integer(), sa.ForeignKey("public.competitors.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("competitor_b_id", sa.Integer(), sa.ForeignKey("public.competitors.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("score_a", sa.Integer(), nullable=False),
        sa.Column("score_b", sa.Integer(), nullable=False),
        sa.Column("confirmed", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("video", sa.Text(), nullable=False),
        sa.Column("outcome", sa.String(16), nullable=False),
        sa.Column("first_blood_competitor_id", sa.Integer(), sa.ForeignKey("public.competitors.id", ondelete="RESTRICT")),
        sa.Column("yellow_a", sa.Integer(), nullable=False),
        sa.Column("yellow_b", sa.Integer(), nullable=False),
        sa.Column("red_a", sa.Integer(), nullable=False),
        sa.Column("red_b", sa.Integer(), nullable=False),
        sa.Column("time_expired", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("arena_number", sa.Integer()),
        sa.Column("judge_school_conflict_count", sa.Integer()),
        sa.Column("judge_or_competitor_school_missing", sa.Boolean()),
        sa.UniqueConstraint("round_id", "public_id", name="uq_match_public_id"),
        sa.CheckConstraint("competitor_a_id <> competitor_b_id", name="ck_match_distinct_competitors"),
        sa.CheckConstraint("outcome IN ('normal', 'a_absent', 'b_absent', 'both_absent')", name="ck_match_outcome"),
        schema="public",
    )
    op.create_table(
        "match_exchanges",
        *timestamps(),
        sa.Column("match_id", sa.Integer(), sa.ForeignKey("public.matches.id", ondelete="CASCADE"), nullable=False),
        sa.Column("number", sa.Integer(), nullable=False),
        sa.Column("side", sa.String(8), nullable=False),
        sa.Column("kind", sa.String(16), nullable=False),
        sa.Column("seconds", sa.Integer()),
        sa.Column("points", sa.Integer(), nullable=False),
        sa.UniqueConstraint("match_id", "number", name="uq_match_exchange_number"),
        sa.CheckConstraint("number >= 1", name="ck_match_exchange_number"),
        sa.CheckConstraint("side IN ('a', 'b', 'none')", name="ck_match_exchange_side"),
        sa.CheckConstraint("kind IN ('limbs', 'torso', 'head', 'control', 'none', 'inconclusive')", name="ck_match_exchange_kind"),
        schema="public",
    )

    op.drop_table("bracket_competitions", schema="public")
    op.drop_constraint("fk_conduction_draft_version", "tournament_conductions", schema="public", type_="foreignkey")
    op.drop_constraint("fk_conduction_bound_version", "tournament_conductions", schema="public", type_="foreignkey")
    op.drop_table("conduction_mutation_receipts", schema="public")
    op.drop_table("conduction_config_versions", schema="public")
    op.drop_table("tournament_conductions", schema="public")
    op.drop_column("tournaments", "bracket_settings", schema="public")


def downgrade() -> None:
    op.add_column("tournaments", sa.Column("bracket_settings", JSONB()), schema="public")
    op.create_table(
        "tournament_conductions",
        *timestamps(),
        sa.Column("tournament_id", sa.Integer(), sa.ForeignKey("public.tournaments.id"), nullable=False),
        sa.Column("state", sa.String(16), nullable=False),
        sa.Column("revision", sa.Integer(), nullable=False),
        sa.Column("draft_version_id", sa.Integer()),
        sa.Column("bound_version_id", sa.Integer()),
        sa.UniqueConstraint("tournament_id", name="uq_conduction_tournament"),
        schema="public",
    )
    op.create_table(
        "conduction_config_versions",
        *timestamps(),
        sa.Column("conduction_id", sa.Integer(), sa.ForeignKey("public.tournament_conductions.id"), nullable=False),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("configuration", JSONB(), nullable=False),
        sa.Column("created_by", sa.Uuid(), nullable=False),
        sa.UniqueConstraint("conduction_id", "version", name="uq_conduction_config_ordinal"),
        sa.UniqueConstraint("conduction_id", "id", name="uq_conduction_config_scope"),
        schema="public",
    )
    for name, column in (("fk_conduction_draft_version", "draft_version_id"),
                         ("fk_conduction_bound_version", "bound_version_id")):
        op.create_foreign_key(
            name, "tournament_conductions", "conduction_config_versions",
            ["id", column], ["conduction_id", "id"],
            source_schema="public", referent_schema="public",
        )
    op.create_table(
        "conduction_mutation_receipts",
        *timestamps(),
        sa.Column("conduction_id", sa.Integer(), sa.ForeignKey("public.tournament_conductions.id"), nullable=False),
        sa.Column("actor_subject", sa.Uuid(), nullable=False),
        sa.Column("operation_scope", sa.String(100), nullable=False),
        sa.Column("idempotency_key", sa.String(200), nullable=False),
        sa.Column("request_hash", sa.String(64), nullable=False),
        sa.Column("response", JSONB(), nullable=False),
        schema="public",
    )
    op.create_table(
        "bracket_competitions",
        *timestamps(),
        sa.Column("tournament_id", sa.Integer(), sa.ForeignKey("public.tournaments.id", ondelete="CASCADE"), nullable=False),
        sa.Column("modality", sa.String(40), nullable=False),
        sa.Column("revision", sa.Integer(), nullable=False),
        sa.Column("state", JSONB(), nullable=False),
        sa.UniqueConstraint("tournament_id", "modality", name="uq_bracket_competition_modality"),
        schema="public",
    )
    op.drop_table("match_exchanges", schema="public")
    op.drop_table("matches", schema="public")
    op.drop_table("round_arenas", schema="public")
    op.drop_table("competition_rounds", schema="public")
    op.drop_table("phases", schema="public")
    op.drop_table("swiss_plan_pairings", schema="public")
    op.drop_index("uq_competitor_final_position", table_name="competitors", schema="public")
    op.drop_index("uq_competitor_registration", table_name="competitors", schema="public")
    op.drop_table("competitors", schema="public")
    op.drop_table("brackets", schema="public")
    op.drop_table("tournament_arenas", schema="public")
    op.drop_table("tournament_disciplines", schema="public")
    op.drop_table("disciplines", schema="public")
