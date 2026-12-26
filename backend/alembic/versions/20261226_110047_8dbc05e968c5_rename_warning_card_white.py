"""rename warning card white

Revision ID: 8dbc05e968c5
Revises: f868c4083fb3
Create Date: 2026-12-26 11:00:47.249151+00:00
"""

from collections.abc import Sequence

from alembic import op


revision: str = '8dbc05e968c5'
down_revision: str | None = 'f868c4083fb3'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _rename_color(old: str, new: str) -> None:
    for name in ("ck_penalty_color", "ck_penalty_deduction", "ck_penalty_scope"):
        op.drop_constraint(name, "penalties", schema="public", type_="check")
    op.execute(f"UPDATE public.penalties SET color = '{new}' WHERE color = '{old}'")
    constraints = {
        "ck_penalty_color": f"color IN ('{new}', 'yellow', 'red', 'black')",
        "ck_penalty_deduction": (
            f"(color IN ('{new}', 'black') AND deduction IS NULL) OR "
            "(color IN ('yellow', 'red') AND deduction BETWEEN 1 AND 3)"
        ),
        "ck_penalty_scope": (
            f"(color IN ('{new}', 'yellow') AND match_id IS NOT NULL) OR "
            "(color = 'red' AND (match_id IS NOT NULL OR phase_id IS NOT NULL)) OR "
            "(color = 'black')"
        ),
    }
    for name, condition in constraints.items():
        op.create_check_constraint(name, "penalties", condition, schema="public")


def upgrade() -> None:
    _rename_color("warning", "white")


def downgrade() -> None:
    _rename_color("white", "warning")
