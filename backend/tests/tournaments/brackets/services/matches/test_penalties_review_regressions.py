"""Regression checks for final publication and penalty corrections."""

import pytest
from app.tournaments.brackets.exceptions import BracketError
from app.tournaments.brackets.services.matches import scoring as match_scoring
from app.tournaments.brackets.services.phases import finals, tie_break_calculations
from app.tournaments.brackets.services.standings import calculate_standings
from app.tournaments.brackets.services.state import create_bracket_state, create_match_state
from tests.tournaments.brackets.services.test_store_persistence import (
    bracket_setup as persistence_setup,
)


@pytest.fixture(name="setup")
def setup_fixture(monkeypatch, db_session):
    yield from persistence_setup.__wrapped__(monkeypatch, db_session)


def state():
    s = create_bracket_state({"head": 3, "torso": 2, "limbs": 1})
    s["participants"] = [
        {
            "id": i,
            "name": f"Athlete {i}",
            "club": str(i),
            "active": True,
            "experience": 1,
            "tags": [],
        }
        for i in range(1, 5)
    ]
    s["penalties"] = []
    return s


def match(mid, a, b, sa=3, sb=0):
    return {
        **create_match_state(a, b),
        "id": mid,
        "score_a": sa,
        "score_b": sb,
        "confirmed": True,
        "exchanges": [
            {"number": 1, "kind": "head", "side": "a", "points": 3}
        ],
    }


def round_(matches):
    return {
        "number": 1,
        "closed": True,
        "published": True,
        "matches": matches,
        "bye": None,
    }


def final_state():
    s = state()
    s["finals"] = [
        round_(
            [
                match(10 + i, a, b)
                for i, (a, b) in enumerate(
                    [(1, 2), (1, 3), (1, 4), (2, 3), (2, 4), (3, 4)]
                )
            ]
        )
    ]
    return s


def test_black_final_can_publish_remaining_athletes():
    # R1: MONO-012 preserves played results while excluding the offender from awards.
    s = final_state()
    s["penalties"] = [
        {
            "id": 1,
            "competitor_id": 4,
            "color": "black",
            "match_id": 15,
            "deduction": None,
        }
    ]
    finals.record_final_results_in_state(s)
    assert s["completed"] and s["final_order"] == [1, 2, 3]


def test_black_finalist_does_not_invalidate_existing_qualifiers():
    s = final_state()
    s["qualification"] = [
        round_(
            [
                match(21, 1, 2),
                match(22, 1, 3),
                match(23, 1, 4),
                match(24, 2, 3),
                match(25, 2, 4),
                match(26, 3, 4),
            ]
        )
    ]
    s["penalties"] = [
        {
            "id": 1,
            "competitor_id": 4,
            "color": "black",
            "match_id": 15,
            "deduction": None,
        }
    ]
    finals.record_final_results_in_state(s)
    assert s["final_order"] == [1, 2, 3]


def test_manual_award_order_accepts_ui_whole_ranking():
    # R3: management submits all final_standings ids, not just the tied subset.
    s = final_state()
    # Three top athletes beat athlete 4 and form a circular 3-0 tie.
    s["finals"] = [
        round_(
            [
                match(1, 1, 2),
                match(2, 2, 3),
                match(3, 3, 1),
                match(4, 1, 4),
                match(5, 2, 4),
                match(6, 3, 4),
            ]
        )
    ]
    # Their three decisive extra matches again form a circular tie.
    s["final_ties"] = [round_([match(7, 1, 2), match(8, 2, 3), match(9, 3, 1)])]
    finals.record_final_results_in_state(s, resolved_ids=[3, 2, 1, 4])
    assert s["final_order"] == [3, 2, 1, 4]


@pytest.mark.parametrize("tied", [False, True])
def test_deciding_match_can_confirm_early_only_with_a_decisive_score(tied):
    """TC-017: Early confirmation still requires a decisive tie-break outcome."""
    s = state()
    s["deciding_match"] = True
    m = create_match_state(1, 2)
    m["id"] = 1
    payload = {
        "confirmed": True,
        "outcome": "normal",
        "video": "",
        "exchanges": [{"side": "a", "kind": "head"}],
    }
    if tied:
        payload["exchanges"].append({"side": "b", "kind": "head"})
        with pytest.raises(BracketError, match="continues until the scores differ"):
            match_scoring.score_match_exchanges(s, m, payload)
    else:
        match_scoring.score_match_exchanges(s, m, payload)
        assert m["confirmed"] is True
        assert m["score_a"] > m["score_b"]


def test_penalty_cannot_move_and_leave_old_score_deducted(setup):
    # R5: TC-033 deduction-only edit; at minimum don't keep a removed deduction.
    from tests.tournaments.brackets.services.matches.test_penalties import _published_match

    staff, key, session, tid, body, m = _published_match(setup)
    created = staff.add_match_penalty(
        m["id"],
        body["revision"],
        competitor_id=m["a"],
        color="yellow",
        deduction=3,
    )
    assert created.status_code == 200, created.text
    pid = created.json()["penalties"][0]["id"]
    body = staff.read_bracket()
    other = next(
        x for x in body["state"]["qualification"][0]["matches"] if x["id"] != m["id"]
    )
    moved = staff.edit_penalty(
        pid,
        body["revision"],
        competitor_id=other["a"],
        color="yellow",
        deduction=3,
        match_id=other["id"],
    )
    assert moved.status_code == 422
    current = staff.read_bracket()
    old = next(
        x for x in current["state"]["qualification"][0]["matches"] if x["id"] == m["id"]
    )
    assert old["score_a"] == 5
    assert current["state"]["penalties"][0]["match_id"] == m["id"]


def test_two_interrupting_cards_allow_explicit_neither_can_continue():
    # R6: explicit neither-can-continue must settle both cards without credit.
    s = state()
    m = create_match_state(1, 2)
    m["id"] = 1
    s["penalties"] = [
        {"id": i, "competitor_id": i, "color": "red", "deduction": 1, "match_id": 1}
        for i in (1, 2)
    ]
    match_scoring.score_match_exchanges(
        s,
        m,
        {
            "confirmed": True,
            "outcome": "both_absent",
            "video": "",
            "exchanges": [],
        },
    )
    assert m["confirmed"] and m["outcome"] == "both_absent"
    s["qualification"] = [round_([m])]
    rows = {row["id"]: row for row in calculate_standings(s)}
    assert [(rows[i]["units"], rows[i]["wins"], rows[i]["draws"]) for i in (1, 2)] == [
        (-42, 0, 0),
        (-42, 0, 0),
    ]


def test_deciding_tied_score_can_end_with_red_defeat():
    # R4: a red card decides defeat even with an equal partial score.
    s = state()
    s["deciding_match"] = True
    m = create_match_state(1, 2)
    m["id"] = 1
    s["penalties"] = [
        {"id": 1, "competitor_id": 1, "color": "red", "deduction": 1, "match_id": 1}
    ]
    match_scoring.score_match_exchanges(
        s,
        m,
        {
            "confirmed": True,
            "outcome": "normal",
            "video": "",
            "exchanges": [],
        },
    )
    assert m["confirmed"]


def test_deleting_black_does_not_unconfirm_closed_walkover():
    # R7: correcting the card restores eligibility, but decided fixtures need explicit action.
    from app.tournaments.brackets.services.matches.walkovers import apply_published_walkovers

    s = state()
    m = match(1, 1, 2, 0, 0)
    m.update(exchanges=[], confirmed=False)
    r = round_([m])
    r["closed"] = False
    s["finals"] = [r]
    s["penalties"] = [
        {
            "id": 1,
            "competitor_id": 1,
            "color": "black",
            "deduction": None,
            "match_id": None,
        }
    ]
    apply_published_walkovers(s)
    assert m["confirmed"] and m["outcome"] == "a_walkover"
    r["closed"] = True
    s["penalties"] = []
    apply_published_walkovers(s)
    assert m["confirmed"] and m["outcome"] == "a_walkover"


def test_completed_tag_tie_changes_projected_tag_order():
    # R2: MONO-018/019 requires tag extra matches to decide the tag winner.
    s = final_state()
    for p in s["participants"][:2]:
        p["tags"] = ["Veteran"]
    s["qualification_round_count"] = 1
    s["qualification"] = [round_([match(1, 1, 3), match(2, 2, 4)])]
    qualification_before = calculate_standings(s, "qualification")
    finals_before = calculate_standings(s, "finals")
    s["tag_ties"] = [round_([match(3, 2, 1)])]
    assert calculate_standings(s, "qualification") == qualification_before
    assert calculate_standings(s, "finals") == finals_before
    from types import SimpleNamespace
    from app.tournaments.brackets.services.views import build_bracket_view

    projected = build_bracket_view(
        SimpleNamespace(id=1, name="Synthetic", description="", location=""),
        {"finals_format": "round_robin"},
        SimpleNamespace(revision=1),
        s,
    )
    assert projected["tag_standings"]["Veteran"][0]["id"] == 2
    assert [row["units"] for row in projected["tag_standings"]["Veteran"]] == [54, 54]


def test_tie_break_set_ranking_keeps_a_circular_tie_unresolved():
    s = state()
    matches = [match(21, 1, 2), match(22, 2, 3), match(23, 3, 1)]
    assert tie_break_calculations.rank_tie_set_groups(s, "final_ties", [1, 2, 3], matches) == [[1, 2, 3]]
    assert all(row["units"] == 0 for row in calculate_standings(s, "qualification"))


def test_tie_break_set_ranking_separates_the_winner():
    s = state()
    assert tie_break_calculations.rank_tie_set_groups(s, "tag_ties", [1, 2], [match(21, 2, 1)]) == [[2], [1]]


def test_tie_break_set_rejects_missing_or_unconfirmed_matches():
    s = state()
    with pytest.raises(BracketError):
        tie_break_calculations.rank_tie_set_groups(s, "final_ties", [1, 2, 3], [match(21, 1, 2)])
    unconfirmed = match(22, 1, 2)
    unconfirmed["confirmed"] = False
    with pytest.raises(BracketError):
        tie_break_calculations.rank_tie_set_groups(s, "final_ties", [1, 2], [unconfirmed])


def test_unresolved_final_tie_can_generate_a_second_round_robin():
    from app.tournaments.brackets.services.phases.tie_break_sets import schedule_tie_break_matches

    s = final_state()
    s["finals"] = [
        round_(
            [
                match(1, 1, 2),
                match(2, 2, 3),
                match(3, 3, 1),
                match(4, 1, 4),
                match(5, 2, 4),
                match(6, 3, 4),
            ]
        )
    ]
    plans = schedule_tie_break_matches(s, "final_ties", None)
    assert len(plans) == 1
    for index, item in enumerate(plans[0]["matches"], 100):
        winner = {frozenset((1, 2)): 1, frozenset((2, 3)): 2, frozenset((1, 3)): 3}[
            frozenset((item["a"], item["b"]))
        ]
        item.update(
            id=index,
            confirmed=True,
            score_a=3 if item["a"] == winner else 0,
            score_b=3 if item["b"] == winner else 0,
        )
    for round_data in s["final_ties"]:
        round_data.update(closed=True, published=True)
    s["tie_break_sets"] = [
        {
            "id": 7,
            "phase": "final_ties",
            "tag": None,
            "previous_id": None,
            "set_number": 1,
            "match_ids": [m["id"] for m in plans[0]["matches"]],
            "manual_order": None,
        }
    ]
    follow_up = schedule_tie_break_matches(s, "final_ties", None)
    assert len(follow_up) == 1
    assert follow_up[0]["previous_id"] == 7
    assert follow_up[0]["set_number"] == 2
    assert len(follow_up[0]["matches"]) == 3


def test_invalidating_tag_tie_preserves_published_final_and_fixtures():
    from copy import deepcopy
    from app.tournaments.brackets.services.phases.invalidation import remove_later_phase_from_state

    s = final_state()
    s["completed"] = True
    s["final_order"] = [1, 2, 3, 4]
    s["tag_ties"] = [round_([match(90, 1, 2)])]
    original_finals = deepcopy(s["finals"])
    remove_later_phase_from_state(s, "tag_ties")
    assert s["tag_ties"] == []
    assert s["finals"] == original_finals
    assert s["completed"] and s["final_order"] == [1, 2, 3, 4]


def test_changed_tag_tie_is_marked_for_review_instead_of_awarding_a_winner():
    from app.tournaments.brackets.services.views import calculate_tag_standings

    s = state()
    s["participants"][0]["tags"] = ["Veteran"]
    s["participants"][1]["tags"] = ["Veteran"]
    s["qualification"] = [round_([match(1, 1, 3), match(2, 2, 4, 0, 3)])]
    s["tag_ties"] = [round_([match(3, 1, 2)])]
    s["tie_break_sets"] = [
        {
            "id": 7,
            "phase": "tag_ties",
            "tag": "Veteran",
            "previous_id": None,
            "set_number": 1,
            "match_ids": [3],
            "manual_order": None,
        }
    ]
    rows = calculate_tag_standings(s, "Veteran")
    assert all(row["display_rank"] is None and row["tie_needs_review"] for row in rows)


def test_independent_completed_tie_can_be_resolved_while_another_is_open():
    from app.tournaments.brackets.services.phases.tie_break_sets import find_pending_tie_groups

    s = state()
    for competitor_id in (5, 6):
        s["participants"].append(
            {
                "id": competitor_id,
                "name": f"Athlete {competitor_id}",
                "club": str(competitor_id),
                "active": True,
                "tags": [],
            }
        )
    for person in s["participants"]:
        person["tags"] = ["First" if person["id"] <= 3 else "Second"]
    s["qualification_round_count"] = 1
    s["qualification"] = [
        round_([match(1, 1, 2, 0, 0), match(2, 3, 4, 0, 0), match(3, 5, 6, 0, 0)])
    ]
    first = [match(10, 1, 2), match(11, 2, 3), match(12, 3, 1)]
    second = [match(20, 4, 5), match(21, 5, 6), match(22, 6, 4)]
    following = [match(30, 1, 2), match(31, 2, 3), match(32, 3, 1)]
    for item in following:
        item["confirmed"] = False
    s["tag_ties"] = [round_(first + second), {**round_(following), "closed": False}]
    s["tie_break_sets"] = [
        {
            "id": 7,
            "phase": "tag_ties",
            "tag": "First",
            "previous_id": None,
            "set_number": 1,
            "match_ids": [10, 11, 12],
            "manual_order": None,
        },
        {
            "id": 8,
            "phase": "tag_ties",
            "tag": "Second",
            "previous_id": None,
            "set_number": 1,
            "match_ids": [20, 21, 22],
            "manual_order": None,
        },
        {
            "id": 9,
            "phase": "tag_ties",
            "tag": "First",
            "previous_id": 7,
            "set_number": 2,
            "match_ids": [30, 31, 32],
            "manual_order": None,
        },
    ]
    pending = find_pending_tie_groups(s, "tag_ties")
    assert ("Second", [4, 5, 6], 8, 2) in pending
    first[1]["b"] = 4
    pending = find_pending_tie_groups(s, "tag_ties")
    assert ("Second", [4, 5, 6], 8, 2) in pending


def test_manual_tie_order_cannot_override_a_decided_score_group():
    from app.tournaments.brackets.services.phases.tie_break_sets import rank_groups_for_tie_set

    s = state()
    matches = [
        match(11, 1, 2),
        match(12, 1, 3),
        match(13, 1, 4),
        match(14, 2, 3),
        match(15, 3, 4),
        match(16, 4, 2),
    ]
    s["tag_ties"] = [round_(matches)]
    tie_set = {
        "phase": "tag_ties",
        "match_ids": [item["id"] for item in matches],
        "manual_order": [2, 1, 3, 4],
    }
    with pytest.raises(BracketError):
        rank_groups_for_tie_set(s, tie_set)


def test_changed_earlier_tie_set_cannot_silently_ignore_later_matches():
    from app.tournaments.brackets.services.phases.tie_break_sets import find_resolved_group_order

    s = state()
    first = [match(11, 1, 2, 4, 0), match(12, 2, 3), match(13, 3, 1)]
    second = [match(21, 1, 2), match(22, 2, 3), match(23, 3, 1)]
    s["final_ties"] = [round_(first), {**round_(second), "number": 2}]
    s["tie_break_sets"] = [
        {
            "id": 1,
            "phase": "final_ties",
            "tag": None,
            "previous_id": None,
            "set_number": 1,
            "match_ids": [11, 12, 13],
            "manual_order": None,
        },
        {
            "id": 2,
            "phase": "final_ties",
            "tag": None,
            "previous_id": 1,
            "set_number": 2,
            "match_ids": [21, 22, 23],
            "manual_order": None,
        },
    ]
    with pytest.raises(BracketError, match="Current ties no longer match"):
        find_resolved_group_order(s, "final_ties", None, [1, 2, 3])


def test_outside_red_uses_the_same_phase_deduction_in_each_tie_break_set():
    s = state()
    s["phase_ids"] = {"tag_ties": 42}
    s["penalties"] = [
        {
            "id": 1,
            "competitor_id": 2,
            "color": "red",
            "deduction": 2,
            "match_id": None,
            "phase_id": 42,
        }
    ]
    qualification_before = calculate_standings(s, "qualification")
    for match_id in (31, 32):
        fight = match(match_id, 2, 1)
        assert tie_break_calculations.rank_tie_set_groups(s, "tag_ties", [1, 2], [fight]) == [[1], [2]]
        assert (fight["score_a"], fight["score_b"], fight["outcome"]) == (
            3,
            0,
            "normal",
        )
    assert calculate_standings(s, "qualification") == qualification_before


def test_red_during_a_tie_break_imposes_defeat_despite_a_lead():
    s = state()
    fight = match(31, 1, 2, 3, 0)
    s["penalties"] = [
        {
            "id": 1,
            "competitor_id": 1,
            "color": "red",
            "deduction": 1,
            "match_id": fight["id"],
            "phase_id": None,
        }
    ]
    assert tie_break_calculations.rank_tie_set_groups(s, "final_ties", [1, 2], [fight]) == [[2], [1]]
    assert (fight["score_a"], fight["score_b"]) == (3, 0)
