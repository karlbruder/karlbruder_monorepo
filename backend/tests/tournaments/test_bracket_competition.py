"""Check regulation calculations and safe progression without a database."""

import pytest
from app.tournaments.services import bracket_competition as e


def state(n):
    s = e.new_state({"limbs": 1, "torso": 3, "head": 3})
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
        e.generate_round(s, seed="test-seed")
    except e.PairingAuthorizationRequired:
        assert len([p for p in s["participants"] if p["active"]]) < 8
        e.generate_round(
            s, allow_rematches=True, actor="test-organizer", seed="test-seed"
        )


def finish_round(s, r):
    for m in r["matches"]:
        e.score_match(
            s,
            m,
            {
                "exchanges": [{"side": "a", "kind": "head", "seconds": 10}],
                "confirmed": True,
                "time_expired": True,
                "outcome": "normal",
                "yellow_a": 0,
                "yellow_b": 0,
                "red_a": 0,
                "red_b": 0,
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
    e.update_round_target(s)
    assert s["qualification_round_count"] == qualification_round_count
    with pytest.raises(e.CompetitionError):
        e.generate_round(s)


def test_exact_win_credit_and_bye():
    s = state(5)
    generate(s)
    r = s["qualification"][0]
    finish_round(s, r)
    rows = {row["id"]: row for row in e.standings(s)}
    assert rows[r["matches"][0]["a"]]["units"] == 54
    assert rows[r["bye"]]["units"] == 42
    assert rows[r["bye"]]["wins"] == 0


def test_final_is_round_robin_with_fresh_ranking():
    s = state(4)
    for _ in range(2):
        generate(s)
        finish_round(s, s["qualification"][-1])
    e.generate_finals(s)
    assert len(s["finals"]) == 3
    pairs = [frozenset((m["a"], m["b"])) for r in s["finals"] for m in r["matches"]]
    assert len(pairs) == len(set(pairs)) == 6
    assert all(row["units"] == 0 for row in e.standings(s, "finals"))
    with pytest.raises(e.CompetitionError):
        e.publish_results(s)


def test_unclosed_round_blocks_next_round():
    s = state(4)
    generate(s)
    with pytest.raises(e.CompetitionError):
        e.generate_round(s)


def test_cut_tie_requires_extra_match():
    s = state(5)
    for _ in range(3):
        generate(s)
        r = s["qualification"][-1]
        for m in r["matches"]:
            m.update(confirmed=True, score_a=0, score_b=0)
        r.update(closed=True, published=True)
    groups = e.tie_groups(s, "qualification")
    if groups:
        with pytest.raises(e.CompetitionError):
            e.generate_finals(s)
        e.generate_ties(s, "qualification")
        assert s["qualification_ties"]


def test_provisional_score_updates_and_confirmed_result_is_locked():
    from copy import deepcopy

    s = state(4)
    generate(s)
    m = s["qualification"][0]["matches"][0]
    draft = {
        "exchanges": [
            {"side": "a", "kind": "torso", "seconds": None},
            {"side": "a", "kind": "torso", "seconds": None},
            {"side": "b", "kind": "limbs", "seconds": None},
        ],
        "confirmed": False,
        "time_expired": False,
        "outcome": "normal",
        "yellow_a": 0,
        "yellow_b": 0,
        "red_a": 0,
        "red_b": 0,
        "video": "",
    }
    e.score_match(s, m, deepcopy(draft))
    assert (m["score_a"], m["score_b"], m["confirmed"]) == (6, 1, False)
    assert all(r["units"] == 0 for r in e.standings(s))
    with pytest.raises(e.CompetitionError, match="exchange limit"):
        e.score_match(s, m, {**deepcopy(draft), "confirmed": True})
    assert not m["confirmed"]
    e.score_match(s, m, {**deepcopy(draft), "confirmed": True, "time_expired": True})
    snapshot = deepcopy(m)
    with pytest.raises(e.CompetitionError, match="result is confirmed"):
        e.score_match(s, m, {**deepcopy(draft), "yellow_a": 2})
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
    rows = {x["id"]: x for x in e.standings(s)}
    assert rows[m["a"]]["fights"] == 0
    assert rows[m["b"]]["fights"] == 1
    assert rows[r["bye"]]["fights"] == 0
    with pytest.raises(e.CompetitionError, match="qualification rounds"):
        e.generate_finals(s)


def test_field_size_is_fixed_when_qualification_begins():
    s = state(9)
    generate(s)
    finish_round(s, s["qualification"][-1])
    s["participants"][0]["active"] = False
    e.update_round_target(s)
    assert s["qualification_field_size"] == 9
    assert s["qualification_round_count"] == 4


def test_existing_rounds_are_not_discarded_when_new_target_is_lower():
    s = state(4)
    s["qualification"] = [
        {"number": number, "closed": True, "matches": [], "bye": None}
        for number in range(1, 4)
    ]
    e.update_round_target(s)
    assert s["qualification_round_count"] == 3


@pytest.mark.parametrize("configured", [1, 7, 8, 9, 100])
def test_configured_round_count_overrides_default(configured):
    s = state(4)
    s["qualification_round_count"] = configured
    e.update_round_target(s)
    assert s["qualification_round_count"] == configured


def test_started_legacy_competition_keeps_its_existing_target():
    s = state(4)
    s["qualification"] = [{"number": 1, "closed": True, "matches": [], "bye": None}]
    s["qualification_round_count"] = 7
    e.update_round_target(s)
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
    assert all(r["fights"] == 2 for r in e.standings(s))


def test_arena_allocation_changes_per_round_without_rewriting_history():
    s = state(8)
    arenas = [
        {"number": 1, "club": "0", "judge_name": "Juiz 1"},
        {"number": 2, "club": "1", "judge_name": "Juiz 2"},
        {"number": 3, "club": "2", "judge_name": "Juiz 3"},
    ]
    e.generate_round(s, seed="arena-round-1", arenas=arenas)
    first = s["qualification"][0]
    assert sorted({m["arena_number"] for m in first["matches"]}) == [1, 2, 3]
    finish_round(s, first)
    from copy import deepcopy

    saved = deepcopy(first)
    e.generate_round(s, seed="arena-round-2", arenas=arenas[:2])
    assert s["qualification"][0] == saved
    second = s["qualification"][1]
    assert len(second["arenas"]) == 2
    assert [sum(m["arena_number"] == a for m in second["matches"]) for a in (1, 2)] == [
        2,
        2,
    ]
    pairs = [(m["a"], m["b"]) for m in second["matches"]]
    e.edit_pairing(s, 2, pairs, second["bye"], actor="arena-test")
    assert len(second["arenas"]) == 2
    assert all("arena_number" in m for m in second["matches"])


def test_finals_and_tiebreaks_receive_arena_assignments(monkeypatch):
    s = state(4)
    s["qualification_round_count"] = 1
    s["qualification"] = [{"number": 1, "closed": True, "matches": [], "bye": None}]
    monkeypatch.setattr(e, "update_round_target", lambda _: None)
    monkeypatch.setattr(e, "resolved_order", lambda *_: s["participants"])
    arenas = [{"number": i, "club": str(i), "judge_name": ""} for i in (1, 2)]
    e.generate_finals(s, arenas=arenas)
    assert all({m["arena_number"] for m in r["matches"]} == {1, 2} for r in s["finals"])
    monkeypatch.setattr(e, "tie_groups", lambda *_: [[(i, i) for i in range(4)]])
    e.generate_ties(s, "qualification", arenas=arenas)
    assert all(
        {m["arena_number"] for m in r["matches"]} == {1, 2}
        for r in s["qualification_ties"]
    )
