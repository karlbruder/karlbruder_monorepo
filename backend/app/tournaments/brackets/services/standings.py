"""Derive phase rankings from confirmed results and closed byes."""

from app.tournaments.brackets.services.roster.eligibility import apply_disqualification_flags
from app.tournaments.brackets.services.matches.scoring import find_first_blood_competitor
from app.tournaments.brackets.services.matches.penalty_effects import (
    find_match_interrupting_competitors,
    sum_outside_match_red_card_deductions,
    sum_match_red_card_deductions,
)
from app.tournaments.brackets.schemas.state import BracketState, CompetitorId, PhaseName, StandingRow


def _award_normal_result(a: StandingRow, b: StandingRow, score_a: int, score_b: int) -> None:
    if score_a == score_b:
        a["draws"] += 1
        b["draws"] += 1
        if score_a != 0:
            a["units"] += 21
            b["units"] += 21
        return
    winner, loser = (a, b) if score_a > score_b else (b, a)
    winner["wins"] += 1
    loser["losses"] += 1
    bonus_margin = abs(max(score_a, 0) - max(score_b, 0))
    winner["units"] += 42 + min(84, 4 * bonus_margin)


def _award_interrupted_result(
    remaining: StandingRow,
    offender: StandingRow,
    remaining_score: int,
    offender_score: int,
) -> None:
    remaining["wins"] += 1
    offender["losses"] += 1
    remaining["units"] += 42
    if remaining_score > offender_score:
        bonus_margin = abs(max(remaining_score, 0) - max(offender_score, 0))
        remaining["units"] += min(84, 4 * bonus_margin)


def calculate_standings(
    state: BracketState,
    phase: PhaseName = "qualification",
) -> list[StandingRow]:
    # Ranking units are 1/42 point. 1 + margin/10.5 = (42 + 4*margin)/42.
    apply_disqualification_flags(state)
    ids = (
        None
        if phase == "qualification"
        else {p for r in state[phase] for m in r["matches"] for p in (m["a"], m["b"])}
    )
    rows: dict[CompetitorId, StandingRow] = {
        p["id"]: {
            "id": p["id"],
            "name": p["name"],
            "club": p["club"],
            "active": p["active"],
            "disqualified": bool(p.get("disqualified")),
            "tags": list(p.get("tags") or []),
            "for": 0,
            "against": 0,
            "wins": 0,
            "losses": 0,
            "draws": 0,
            "balance": 0,
            "units": 0,
            "first_bloods": 0,
            "byes": 0,
            "fights": 0,
        }
        for p in state["participants"]
        if ids is None or p["id"] in ids
    }
    for r in state[phase]:
        bye = r.get("bye")
        if bye is not None and r.get("closed"):
            row = rows[bye]
            row["units"] += 42
            row["byes"] += 1
        for m in r["matches"]:
            if not m["confirmed"]:
                continue
            a, b = rows[m["a"]], rows[m["b"]]
            sa, sb = m["score_a"], m["score_b"]
            for x, y, own, other in ((a, b, sa, sb), (b, a, sb, sa)):
                x["for"] += own
                x["against"] += other
                x["balance"] += own - other
            first_blood = find_first_blood_competitor(m)
            if first_blood:
                rows[first_blood]["first_bloods"] += 1
            result = m.get("outcome", "normal")
            interrupted = find_match_interrupting_competitors(state, m)
            if result == "both_absent":
                a["units"] -= 42 * sum_match_red_card_deductions(state, m["id"], m["a"])
                b["units"] -= 42 * sum_match_red_card_deductions(state, m["id"], m["b"])
                continue
            if result == "normal":
                a["fights"] += 1
                b["fights"] += 1
            if result in ("a_absent", "b_absent", "a_walkover", "b_walkover"):
                winner, loser = (
                    (b, a) if result in ("a_absent", "a_walkover") else (a, b)
                )
                winner["wins"] += 1
                loser["losses"] += 1
                winner["units"] += 42
                winner["fights"] += 1
            elif len(interrupted) == 1:
                offender_id = next(iter(interrupted))
                if offender_id == m["a"]:
                    _award_interrupted_result(b, a, sb, sa)
                else:
                    _award_interrupted_result(a, b, sa, sb)
            elif len(interrupted) == 0:
                _award_normal_result(a, b, sa, sb)
            a["units"] -= 42 * sum_match_red_card_deductions(state, m["id"], m["a"])
            b["units"] -= 42 * sum_match_red_card_deductions(state, m["id"], m["b"])
    for competitor_id, row in rows.items():
        row["units"] -= 42 * sum_outside_match_red_card_deductions(state, phase, competitor_id)
    return sorted(
        rows.values(), key=lambda r: (-r["units"], -r["first_bloods"], r["id"])
    )
