"""Final standings when finalists are disqualified (MONO-012, MONO-034)."""

from types import SimpleNamespace

import pytest

from app.tournaments.brackets.exceptions import BracketError
from app.tournaments.brackets.services.views import build_bracket_view
from app.tournaments.brackets.services.phases import finals
from app.tournaments.brackets.services.state import create_bracket_state
from tests.tournaments.brackets.services.matches.test_penalties_review_regressions import match, round_

POINTS = {"head": 3, "torso": 2, "limbs": 1}
FINAL_PAIRS = [(1, 2), (1, 3), (1, 4), (2, 3), (2, 4), (3, 4)]


def person(competitor_id):
    return {
        "id": competitor_id,
        "name": f"Athlete {competitor_id}",
        "club": str(competitor_id),
        "active": True,
        "experience": 1,
        "tags": [],
    }


def black(*competitor_ids):
    return [
        {
            "id": competitor_id,
            "competitor_id": competitor_id,
            "color": "black",
            "match_id": None,
            "phase_id": None,
            "deduction": None,
            "issued_at": None,
        }
        for competitor_id in competitor_ids
    ]


def finals_state(margins=(12, 11, 10, 9, 6, 3)):
    """Athlete i beats athlete 10+i by margins[i-1]. Athletes 1 to 4 reach the final."""
    s = create_bracket_state(POINTS)
    winners = range(1, len(margins) + 1)
    s["participants"] = [person(i) for i in [*winners, *(10 + i for i in winners)]]
    s["qualification_round_count"] = 1
    s["qualification"] = [
        round_(
            [
                match(i, i, 10 + i, margin, 0)
                for i, margin in enumerate(margins, start=1)
            ]
        )
    ]
    s["finals"] = [
        round_([match(100 + i, a, b) for i, (a, b) in enumerate(FINAL_PAIRS)])
    ]
    return s


@pytest.mark.parametrize(
    "disqualified, expected",
    [((4,), [1, 2, 3, 5]), ((3, 4), [1, 2, 5, 6]), ((1, 2, 3), [4, 5, 6, 11])],
)
def test_vacated_places_go_to_the_next_qualification_athletes(disqualified, expected):
    s = finals_state()
    s["penalties"] = black(*disqualified)
    resolved = [11, 12, 13, 14, 15, 16]
    finals.record_final_results_in_state(s, resolved_ids=resolved)
    assert s["final_order"] == expected


def test_tied_promotion_candidates_need_a_staff_order():
    s = finals_state(margins=(12, 11, 10, 9, 6, 6))
    s["penalties"] = black(4)
    with pytest.raises(BracketError, match="Promoted places are tied"):
        finals.record_final_results_in_state(s)
    finals.record_final_results_in_state(s, resolved_ids=[1, 2, 3, 6, 5])
    assert s["final_order"] == [1, 2, 3, 6]


def test_fewer_eligible_athletes_publish_a_shorter_list():
    s = finals_state(margins=(12, 11, 10, 9))
    s["participants"] = s["participants"][:4]
    s["qualification"] = [round_([match(1, 1, 2), match(2, 3, 4)])]
    s["penalties"] = black(4)
    s["qualification"][0]["matches"] = [match(1, 1, 3), match(2, 2, 4)]
    finals.record_final_results_in_state(s)
    assert s["final_order"] == [1, 2, 3]


def test_black_finalist_after_a_score_difference_cut_does_not_block():
    s = finals_state()
    s["participants"] = [person(i) for i in range(1, 14)]
    wins = [(1, 6), (1, 7), (1, 8), (2, 6), (2, 7), (2, 9), (3, 8), (3, 9), (3, 10)]
    matches = [match(n, a, b, 12, 0) for n, (a, b) in enumerate(wins, 1)]
    # 4 and 5 tie on units. 4 has the better score difference, 5 more first bloods.
    draw = match(22, 5, 13, 0, 0)
    matches += [match(20, 4, 11, 25, 0), match(21, 5, 12, 22, 0), draw]
    s["qualification"] = [round_(matches)]
    s["finals"] = []
    finals.add_finals_to_state(s)
    for index, round_data in enumerate(s["finals"]):
        round_data.update(closed=True, published=True)
        for offset, m in enumerate(round_data["matches"]):
            m.update(id=100 + index * 2 + offset, confirmed=True, score_a=3)
    s["penalties"] = black(1)
    finals.record_final_results_in_state(s, resolved_ids=[2, 3, 4, 5])
    assert 1 not in s["final_order"] and s["final_order"][-1] == 5


def test_qualification_correction_still_blocks_publication():
    s = finals_state()
    s["penalties"] = black(1)
    s["qualification"][0]["matches"][4] = match(5, 5, 15, 20, 0)
    with pytest.raises(BracketError, match="no longer match"):
        finals.record_final_results_in_state(s)


def test_audience_standings_include_the_promoted_athlete():
    s = finals_state()
    s["penalties"] = black(4)
    finals.record_final_results_in_state(s)
    tournament = SimpleNamespace(id=1, name="t", description="", location="")
    out = build_bracket_view(tournament, {"finals_format": "round_robin"}, None, s, False)
    rows = out["final_standings"]
    assert [row["id"] for row in rows] == [1, 2, 3, 5]
    assert rows[-1]["units"] == 0 and rows[-1]["fights"] == 0


def test_disqualified_athlete_has_no_placement_without_finals():
    s = finals_state()
    s["finals"] = []
    s["penalties"] = black(2)
    finals.record_final_results_in_state(s, finals_configured=False, resolved_ids=[11, 12, 13, 14, 15, 16])
    tournament = SimpleNamespace(id=1, name="t", description="", location="")
    out = build_bracket_view(tournament, {"finals_format": "none"}, None, s, False)
    assert 2 not in s["final_order"]
    assert 2 not in [row["id"] for row in out["final_standings"]]


def test_black_finalist_leaves_played_final_ties_usable():
    s = finals_state()
    s["finals"] = [
        round_(
            [
                match(i, a, b)
                for i, (a, b) in enumerate(
                    [(1, 2), (2, 3), (3, 1), (1, 4), (2, 4), (3, 4)], 101
                )
            ]
        )
    ]
    s["final_ties"] = [
        round_([match(201, 1, 2), match(202, 1, 3), match(203, 2, 3)])
    ]
    s["tie_break_sets"] = [
        {
            "id": 1,
            "phase": "final_ties",
            "tag": None,
            "previous_id": None,
            "set_number": 1,
            "match_ids": [201, 202, 203],
            "manual_order": None,
        }
    ]
    s["penalties"] = black(1)
    finals.record_final_results_in_state(s)
    assert s["final_order"] == [2, 3, 4, 5]


@pytest.mark.parametrize("recorded_before_final", [True, False])
def test_black_card_on_a_qualification_match_never_blocks(recorded_before_final):
    # Athlete 4 beat 5 narrowly. The card flips that match and would lift 5 above 4.
    s = finals_state(margins=(12, 11, 10, 3))
    s["participants"] = [person(i) for i in (1, 2, 3, 4, 5, 11, 12, 13)]
    s["qualification"][0]["matches"][3] = match(4, 4, 5, 3, 0)
    card = {**black(4)[0], "match_id": 4}
    if recorded_before_final:
        # The card already counted when the cut was made, so 5 reached the final.
        s["finals"] = [
            round_(
                [
                    match(100 + i, a, b)
                    for i, (a, b) in enumerate(
                        [(1, 2), (1, 3), (1, 5), (2, 3), (2, 5), (3, 5)]
                    )
                ]
            )
        ]
    s["penalties"] = [card]
    finals.record_final_results_in_state(s)
    assert s["final_order"][:3] == [1, 2, 3]
