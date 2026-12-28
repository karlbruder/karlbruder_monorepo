"""Check regulation calculations and safe progression without a database."""

import pytest
from app.tournaments.brackets.exceptions import BracketError
from app.tournaments.brackets.services.matches import scoring as match_scoring
from app.tournaments.brackets.services.phases import (
    finals,
    qualification,
    tie_break_calculations,
    tie_breaks,
)
from app.tournaments.brackets.services.phases import qualification_pairings
from app.tournaments.brackets.services.standings import calculate_standings
from app.tournaments.brackets.services.state import create_bracket_state, create_match_state


def state(n):
    s = create_bracket_state({"limbs": 1, "torso": 3, "head": 3})
    s["capacity"] = n
    s["participants"] = [
        {
            "id": i,
            "name": f"Atleta {i}",
            "club": str(i % 3),
            "experience": i % 10,
            "active": True,
        }
        for i in range(n)
    ]
    return s


def generate(s):
    try:
        qualification_pairings.add_qualification_round_to_state(s, seed="test-seed")
    except qualification_pairings.PairingAuthorizationRequired:
        assert len([p for p in s["participants"] if p["active"]]) < 8
        qualification_pairings.add_qualification_round_to_state(
            s, allow_rematches=True, actor="test-organizer", seed="test-seed"
        )


def finish_round(s, r):
    for m in r["matches"]:
        match_scoring.score_match_exchanges(
            s,
            m,
            {
                "exchanges": [{"side": "a", "kind": "head"}],
                "confirmed": True,
                "outcome": "normal",
                "video": "",
            },
        )
    r.update(closed=True, published=True)


@pytest.mark.parametrize(
    "n,qualification_round_count",
    [(4, 2), (5, 3), (8, 3), (9, 4), (13, 4), (20, 5), (60, 6)],
)
def test_swiss_round_count_follows_configured_capacity(n, qualification_round_count):
    s = state(n)
    seen = set()
    for _ in range(qualification_round_count):
        generate(s)
        r = s["qualification"][-1]
        assert len(r["matches"]) == n // 2
        ids = [i for m in r["matches"] for i in (m["a"], m["b"])]
        assert len(set(ids)) == len(ids)
        assert (r["bye"] is not None) == bool(n % 2)
        assert r["bye"] not in ids
        for m in r["matches"]:
            pair = frozenset((m["a"], m["b"]))
            assert pair not in seen
            seen.add(pair)
        finish_round(s, r)
    qualification.update_qualification_round_target(s)
    assert s["qualification_round_count"] == qualification_round_count
    with pytest.raises(BracketError):
        qualification_pairings.add_qualification_round_to_state(s)


def test_exact_win_credit_and_bye():
    s = state(5)
    generate(s)
    r = s["qualification"][0]
    finish_round(s, r)
    rows = {row["id"]: row for row in calculate_standings(s)}
    assert rows[r["matches"][0]["a"]]["units"] == 54
    assert rows[r["bye"]]["units"] == 42
    assert rows[r["bye"]]["wins"] == 0


def test_final_is_round_robin_with_fresh_ranking():
    s = state(4)
    for _ in range(2):
        generate(s)
        finish_round(s, s["qualification"][-1])
    finals.add_finals_to_state(s)
    assert len(s["finals"]) == 3
    pairs = [frozenset((m["a"], m["b"])) for r in s["finals"] for m in r["matches"]]
    assert len(pairs) == len(set(pairs)) == 6
    assert all(row["units"] == 0 for row in calculate_standings(s, "finals"))
    with pytest.raises(BracketError):
        finals.record_final_results_in_state(s)


def test_unclosed_round_blocks_next_round():
    s = state(4)
    generate(s)
    with pytest.raises(BracketError):
        qualification_pairings.add_qualification_round_to_state(s)


def _closed_qualification_match(match_id, a, b, score_a, score_b, first_side=None):
    exchanges = []
    if first_side is not None:
        exchanges.append(
            {
                "side": first_side,
                "kind": "limbs",
                "seconds": 1,
                "points": 1,
                "number": 1,
            }
        )
    return {
        **create_match_state(a, b),
        "id": match_id,
        "confirmed": True,
        "score_a": score_a,
        "score_b": score_b,
        "exchanges": exchanges,
        "outcome": "normal",
    }


def _five_athlete_cut_state():
    s = state(6)
    s["qualification_round_count"] = 3
    s["qualification"] = [
        {
            "number": 1,
            "closed": True,
            "published": True,
            "matches": [
                _closed_qualification_match(1, 3, 0, 7, 4, "a"),
                _closed_qualification_match(2, 4, 1, 4, 1, "a"),
                _closed_qualification_match(3, 2, 5, 9, 0, "a"),
            ],
        },
        {
            "number": 2,
            "closed": True,
            "published": True,
            "matches": [
                _closed_qualification_match(4, 3, 1, 0, 6, "b"),
                _closed_qualification_match(5, 4, 0, 2, 3, "b"),
                _closed_qualification_match(6, 2, 5, 9, 0, "a"),
            ],
        },
        {
            "number": 3,
            "closed": True,
            "published": True,
            "matches": [
                _closed_qualification_match(7, 0, 5, 9, 0, "a"),
                _closed_qualification_match(8, 1, 2, 1, 0, "a"),
                _closed_qualification_match(9, 3, 4, 0, 0, None),
            ],
        },
    ]
    return s


def test_qualification_cut_uses_score_difference_without_extra_matches():
    s = _five_athlete_cut_state()
    assert qualification.calculate_qualification_score_difference(s, 3) == -3
    assert qualification.calculate_qualification_score_difference(s, 4) == 2
    ordered = [row["id"] for row in qualification.order_competitors_for_qualification_cut(s)]
    assert ordered.index(4) < ordered.index(3)
    with pytest.raises(BracketError, match="without extra matches"):
        tie_breaks.add_tie_rounds_to_state(s, "qualification")
    finals.add_finals_to_state(s)
    finalists = {
        competitor_id
        for round_data in s["finals"]
        for match in round_data["matches"]
        for competitor_id in (match["a"], match["b"])
    }
    assert 4 in finalists
    assert 3 not in finalists
    assert s["qualification_ties"] == []


def test_qualification_cut_uses_first_bloods_when_score_difference_is_tied():
    s = _five_athlete_cut_state()
    s["qualification"][0]["matches"][0]["score_a"] = 4
    s["qualification"][0]["matches"][0]["score_b"] = 1
    s["qualification"][1]["matches"][0]["score_a"] = 2
    s["qualification"][1]["matches"][0]["score_b"] = 3
    s["qualification"][0]["matches"][0]["exchanges"] = []
    s["qualification"][1]["matches"][0]["exchanges"] = []
    s["qualification"][0]["matches"][1]["exchanges"] = [
        {"side": "a", "kind": "limbs", "seconds": 1, "points": 1, "number": 1}
    ]
    assert qualification.calculate_qualification_score_difference(
        s, 3
    ) == qualification.calculate_qualification_score_difference(s, 4)
    assert qualification.count_qualification_first_bloods(
        s, 4
    ) > qualification.count_qualification_first_bloods(s, 3)
    ordered = [row["id"] for row in qualification.order_competitors_for_qualification_cut(s)]
    assert ordered.index(4) < ordered.index(3)


def test_qualification_cut_uses_older_age_then_staff_order():
    s = _five_athlete_cut_state()
    s["qualification"][0]["matches"][0]["score_a"] = 4
    s["qualification"][0]["matches"][0]["score_b"] = 1
    s["qualification"][1]["matches"][0]["score_a"] = 2
    s["qualification"][1]["matches"][0]["score_b"] = 3
    s["qualification"][0]["matches"][0]["exchanges"] = []
    s["qualification"][0]["matches"][1]["exchanges"] = []
    s["qualification"][1]["matches"][0]["exchanges"] = []
    s["qualification"][1]["matches"][1]["exchanges"] = []
    s["participants"][3]["birth_date"] = "1990-01-01"
    s["participants"][4]["birth_date"] = "2000-01-01"
    ordered = [row["id"] for row in qualification.order_competitors_for_qualification_cut(s)]
    assert ordered.index(3) < ordered.index(4)
    s["participants"][3]["birth_date"] = None
    with pytest.raises(BracketError, match="Staff must record"):
        qualification.order_competitors_for_qualification_cut(s)
    ordered = [row["id"] for row in qualification.order_competitors_for_qualification_cut(s, [4, 3])]
    assert ordered.index(4) < ordered.index(3)


def test_tag_first_place_tie_generates_extra_matches():
    s = _five_athlete_cut_state()
    s["participants"][3]["tags"] = ["Mystai"]
    s["participants"][4]["tags"] = ["Mystai"]
    groups = tie_break_calculations.find_tag_tie_groups(s)
    assert groups
    tie_breaks.add_tie_rounds_to_state(s, "tag_ties")
    assert s["tag_ties"]
    assert s["qualification_ties"] == []


def test_first_blood_comes_from_the_first_positive_exchange():
    match = {
        "a": 4,
        "b": 5,
        "exchanges": [
            {"side": "none", "kind": "none", "points": 0, "number": 1},
            {"side": "b", "kind": "head", "points": 3, "number": 2},
        ],
    }
    from app.tournaments.brackets.services.matches.scoring import find_first_blood_competitor

    assert find_first_blood_competitor(match) == 5


def test_provisional_score_updates_and_confirmed_result_is_locked():
    from copy import deepcopy

    s = state(4)
    generate(s)
    m = s["qualification"][0]["matches"][0]
    draft = {
        "exchanges": [
            {"side": "a", "kind": "torso"},
            {"side": "a", "kind": "torso"},
            {"side": "b", "kind": "limbs"},
        ],
        "confirmed": False,
        "outcome": "normal",
        "video": "",
    }
    match_scoring.score_match_exchanges(s, m, deepcopy(draft))
    assert (m["score_a"], m["score_b"], m["confirmed"]) == (6, 1, False)
    assert all(r["units"] == 0 for r in calculate_standings(s))
    match_scoring.score_match_exchanges(s, m, {**deepcopy(draft), "confirmed": True, })
    snapshot = deepcopy(m)
    with pytest.raises(BracketError, match="result is confirmed"):
        match_scoring.score_match_exchanges(s, m, deepcopy(draft))
    assert m == snapshot
    assert m["confirmed"]


def test_absence_and_bye_do_not_count_for_absent_athlete():
    s = state(5)
    generate(s)
    r = s["qualification"][0]
    finish_round(s, r)
    m = r["matches"][0]
    m["outcome"] = "a_absent"
    m["score_a"] = m["score_b"] = 0
    rows = {x["id"]: x for x in calculate_standings(s)}
    assert rows[m["a"]]["fights"] == 0
    assert rows[m["b"]]["fights"] == 1
    assert rows[r["bye"]]["fights"] == 0
    with pytest.raises(BracketError, match="qualification rounds"):
        finals.add_finals_to_state(s)


def test_field_size_is_fixed_when_qualification_begins():
    s = state(9)
    generate(s)
    finish_round(s, s["qualification"][-1])
    s["participants"][0]["active"] = False
    qualification.update_qualification_round_target(s)
    assert s["qualification_field_size"] == 9
    assert s["qualification_round_count"] == 4


def test_existing_rounds_are_not_discarded_when_new_target_is_lower():
    s = state(4)
    s["qualification"] = [
        {"number": number, "closed": True, "matches": [], "bye": None}
        for number in range(1, 4)
    ]
    qualification.update_qualification_round_target(s)
    assert s["qualification_round_count"] == 3


@pytest.mark.parametrize("configured", [1, 7, 8, 9, 100])
def test_configured_round_count_overrides_default(configured):
    s = state(4)
    s["qualification_round_count"] = configured
    qualification.update_qualification_round_target(s)
    assert s["qualification_round_count"] == configured


def test_started_legacy_bracket_keeps_its_existing_target():
    s = state(4)
    s["qualification"] = [{"number": 1, "closed": True, "matches": [], "bye": None}]
    s["qualification_round_count"] = 7
    qualification.update_qualification_round_target(s)
    assert s["qualification_round_count"] == 7


def test_same_club_is_allowed_after_first_round():
    s = state(4)
    generate(s)
    finish_round(s, s["qualification"][-1])
    for p in s["participants"]:
        p["club"] = "Mesmo clube"
    for _ in range(1):
        generate(s)
        finish_round(s, s["qualification"][-1])
    assert all(r["fights"] == 2 for r in calculate_standings(s))


def test_arena_allocation_changes_per_round_without_rewriting_history():
    s = state(8)
    arenas = [
        {"number": 1, "club": "0", "judge_name": "Juiz 1"},
        {"number": 2, "club": "1", "judge_name": "Juiz 2"},
        {"number": 3, "club": "2", "judge_name": "Juiz 3"},
    ]
    qualification_pairings.add_qualification_round_to_state(s, seed="arena-round-1", arenas=arenas)
    first = s["qualification"][0]
    assert sorted({m["arena_number"] for m in first["matches"]}) == [1, 2, 3]
    finish_round(s, first)
    from copy import deepcopy

    saved = deepcopy(first)
    qualification_pairings.add_qualification_round_to_state(s, seed="arena-round-2", arenas=arenas[:2])
    assert s["qualification"][0] == saved
    second = s["qualification"][1]
    assert len(second["arenas"]) == 2
    assert [sum(m["arena_number"] == a for m in second["matches"]) for a in (1, 2)] == [
        2,
        2,
    ]
    pairs = [(m["a"], m["b"]) for m in second["matches"]]
    qualification_pairings.replace_draft_round_pairing(s, 2, pairs, second["bye"], actor="arena-test")
    assert len(second["arenas"]) == 2
    assert all("arena_number" in m for m in second["matches"])


def test_finals_and_tiebreaks_receive_arena_assignments(monkeypatch):
    s = state(4)
    s["qualification_round_count"] = 1
    s["qualification"] = [{"number": 1, "closed": True, "matches": [], "bye": None}]
    monkeypatch.setattr(finals, "update_qualification_round_target", lambda _: None)
    monkeypatch.setattr(
        finals,
        "order_standings_with_resolved_ties",
        lambda *_args, **_kwargs: [
            {**person, "units": 0, "first_bloods": 0} for person in s["participants"]
        ],
    )
    arenas = [{"number": i, "club": str(i), "judge_name": ""} for i in (1, 2)]
    finals.add_finals_to_state(s, arenas=arenas)
    assert all({m["arena_number"] for m in r["matches"]} == {1, 2} for r in s["finals"])
    s["finals"] = [
        {"number": 1, "closed": True, "published": True, "matches": [], "bye": None}
    ]
    monkeypatch.setattr(tie_breaks, "find_tied_groups", lambda *_: [[(i, i) for i in range(4)]])
    tie_breaks.add_tie_rounds_to_state(s, "finals", arenas=arenas)
    assert all(
        {m["arena_number"] for m in r["matches"]} == {1, 2}
        for r in s["final_ties"]
    )


def test_tied_deciding_match_continues_past_the_ordinary_limit():
    s = state(2)
    s["max_exchanges_per_match"] = 7
    s["control_points"] = 3
    match = create_match_state(0, 1)
    match["id"] = 1
    exchanges = [
        {"side": "a", "kind": "limbs"},
        {"side": "b", "kind": "limbs"},
        {"side": "a", "kind": "limbs"},
        {"side": "b", "kind": "limbs"},
        {"side": "a", "kind": "limbs"},
        {"side": "b", "kind": "limbs"},
        {"side": "none", "kind": "none"},
    ]
    with pytest.raises(BracketError, match="scores differ"):
        match_scoring.score_match_exchanges(
            {**s, "deciding_match": True},
            match,
            {
                "exchanges": exchanges,
                "confirmed": True,
                "outcome": "normal",
                "video": "",
            },
        )
    exchanges.append({"side": "a", "kind": "limbs"})
    match_scoring.score_match_exchanges(
        {**s, "deciding_match": True},
        match,
        {
            "exchanges": exchanges,
            "confirmed": True,
            "outcome": "normal",
            "video": "",
        },
    )
    assert match["confirmed"] is True
    assert match["score_a"] != match["score_b"]


def test_remaining_final_tie_needs_a_staff_order():
    s = state(4)
    s["finals"] = [
        {
            "number": 1,
            "closed": True,
            "published": True,
            "matches": [
                {**create_match_state(0, 1), "id": 1, "confirmed": True, "score_a": 0, "score_b": 0},
                {**create_match_state(2, 3), "id": 2, "confirmed": True, "score_a": 0, "score_b": 0},
            ],
        }
    ]
    s["final_ties"] = [
        {
            "number": 1,
            "closed": True,
            "published": True,
            "matches": [
                {**create_match_state(0, 1), "id": 3, "confirmed": True, "score_a": 0, "score_b": 0},
                {**create_match_state(2, 3), "id": 4, "confirmed": True, "score_a": 0, "score_b": 0},
            ],
        }
    ]
    with pytest.raises(BracketError, match="Staff must record"):
        tie_breaks.order_standings_with_resolved_ties(s, "finals")
    ordered = [row["id"] for row in tie_breaks.order_standings_with_resolved_ties(s, "finals", [1, 0, 3, 2])]
    assert ordered[:2] == [1, 0]


@pytest.mark.parametrize("kind", ["none", "inconclusive", "double", "afterblow", "ringout"])
def test_every_scoreless_outcome_counts_toward_the_limit_and_can_finish_a_match(kind):
    """TC-016: All recorded exchanges consume the limit without awarding first blood."""
    s = state(4)
    generate(s)
    match = s["qualification"][0]["matches"][0]
    payload = {
        "exchanges": [{"side": "none", "kind": kind} for _ in range(7)],
        "confirmed": False, "outcome": "normal", "video": "",
    }
    match_scoring.score_match_exchanges(s, match, payload)
    assert (match["score_a"], match["score_b"], match["first_blood"]) == (0, 0, None)
    with pytest.raises(BracketError, match="exchange limit"):
        match_scoring.score_match_exchanges(s, match, {**payload, "exchanges": [*payload["exchanges"], {"side": "none", "kind": kind}]})
    match_scoring.score_match_exchanges(s, match, {**payload, "confirmed": True})
    assert match["confirmed"]


@pytest.mark.parametrize("kind", ["double", "afterblow", "inconclusive", "ringout"])
def test_a_scoreless_exchange_cannot_credit_an_athlete(kind):
    """TC-016: A zero-point outcome never credits a scoring athlete."""
    s = state(4)
    generate(s)
    match = s["qualification"][0]["matches"][0]
    with pytest.raises(BracketError, match="non-scoring exchange"):
        match_scoring.score_match_exchanges(s, match, {"exchanges": [{"side": "a", "kind": kind}], "confirmed": False})
