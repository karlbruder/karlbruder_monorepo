"""Award published matches that a disqualified competitor cannot fight."""

from app.tournaments.brackets.services.roster.eligibility import apply_disqualification_flags
from app.tournaments.brackets.schemas.state import PHASE_NAMES, BracketState


def apply_published_walkovers(state: BracketState) -> None:
    blocked = apply_disqualification_flags(state)
    for phase in PHASE_NAMES:
        for round_data in state[phase]:
            if not round_data.get("published"):
                continue
            for match in round_data.get("matches") or []:
                if match.get("confirmed"):
                    continue
                if match.get("exchanges") or match.get("started_at") is not None:
                    continue
                a_blocked = match["a"] in blocked
                b_blocked = match["b"] in blocked
                if a_blocked and b_blocked:
                    continue
                if a_blocked:
                    match["outcome"] = "a_walkover"
                    match["confirmed"] = True
                elif b_blocked:
                    match["outcome"] = "b_walkover"
                    match["confirmed"] = True
