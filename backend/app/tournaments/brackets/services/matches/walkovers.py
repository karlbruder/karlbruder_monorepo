"""Award published matches that a disqualified competitor cannot fight."""

from app.tournaments.brackets.services.roster.eligibility import apply_disqualification_flags


PHASES = ("qualification", "finals", "qualification_ties", "final_ties", "tag_ties")


def apply_published_walkovers(state):
    blocked = apply_disqualification_flags(state)
    for phase in PHASES:
        for round_data in state.get(phase) or []:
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
