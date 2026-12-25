"""record distinct scoreless exchange outcomes

Revision ID: 6dc5aa68e761
Revises: 16745486b08f
Create Date: 2026-12-25 16:20:06.825582+00:00
"""

from collections.abc import Sequence

from alembic import op


revision: str = '6dc5aa68e761'
down_revision: str | None = '16745486b08f'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.drop_constraint("ck_match_exchange_kind", "match_exchanges", schema="public", type_="check")
    op.create_check_constraint(
        "ck_match_exchange_kind", "match_exchanges",
        "kind IN ('limbs', 'torso', 'head', 'control', 'none', 'inconclusive', 'double', 'afterblow', 'ringout')",
        schema="public",
    )


def downgrade() -> None:
    # Older versions retain zero-point entries but cannot distinguish these outcomes.
    op.execute("UPDATE public.match_exchanges SET kind = 'none' WHERE kind IN ('double', 'afterblow', 'ringout')")
    op.drop_constraint("ck_match_exchange_kind", "match_exchanges", schema="public", type_="check")
    op.create_check_constraint(
        "ck_match_exchange_kind", "match_exchanges",
        "kind IN ('limbs', 'torso', 'head', 'control', 'none', 'inconclusive')",
        schema="public",
    )
