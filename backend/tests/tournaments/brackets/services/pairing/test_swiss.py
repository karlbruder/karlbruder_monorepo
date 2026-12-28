"""Regression coverage for lexicographic Blossom and rolling feasibility."""
from collections import Counter
from copy import deepcopy
from itertools import combinations

import pytest

from app.tournaments.brackets.exceptions import BracketError
from app.tournaments.brackets.services.pairing import swiss
from app.tournaments.brackets.services.phases import qualification, qualification_pairings
from app.tournaments.brackets.services.standings import calculate_standings
from app.tournaments.brackets.services.state import create_bracket_state


def make_state(n):
    state = create_bracket_state({"limbs": 1, "torso": 3, "head": 3})
    state["capacity"] = n
    state["avoid_club_opponents"] = True
    state["participants"] = [
        {"id": i, "name": f"Athlete {i}", "experience": i % 4,
         "club": str(i % 3), "active": True} for i in range(n)
    ]
    return state


def close(state):
    round_ = state["qualification"][-1]
    qualification_pairings.validate_pairing_publication(state, round_)
    for m in round_["matches"]:
        m.update(confirmed=True, score_a=3, score_b=1)
    round_.update(published=True, closed=True)
    qualification.update_qualification_round_target(state)


def all_matchings(vertices):
    if not vertices:
        yield []
        return
    a = vertices[0]
    for b in vertices[1:]:
        for rest in all_matchings([i for i in vertices[1:] if i != b]):
            yield sorted([swiss.build_pairing_edge(a, b), *rest])


def test_lexicographic_global_optimum_matches_exhaustive_small_graph():
    state = make_state(8)
    qualification.update_qualification_round_target(state)
    ctx = qualification_pairings.build_qualification_pairing_context(state, "lex-seed")
    costs = swiss.filter_eligible_pairing_edges(ctx, True)
    actual = swiss.find_minimum_cost_matching(ctx["vertices"], costs)
    expected = min(swiss.calculate_total_pairing_cost(p, costs) for p in all_matchings(ctx["vertices"]) if all(e in costs for e in p))
    assert swiss.calculate_total_pairing_cost(actual, costs) == expected
    weights = swiss.convert_costs_to_integer_weights(costs, 4)
    maxima = [max(v[k] for v in costs.values()) for k in range(len(weights))]
    assert all(weights[k] > 4 * sum(maxima[j] * weights[j] for j in range(k+1,len(weights)))
               for k in range(len(weights)-1))


def test_same_seed_reproducible_with_same_clubs():
    first = make_state(13)
    second = deepcopy(first)
    second["participants"].reverse()
    for state in (first, second):
        qualification_pairings.add_qualification_round_to_state(state, seed="same-seed")
    assert first["qualification"][0]["pairing_audit"]["generated"] == second["qualification"][0]["pairing_audit"]["generated"]
    assert first["swiss_plan"] == second["swiss_plan"]


def test_first_round_prefers_different_clubs_over_similar_experience():
    state = make_state(8)
    for i, player in enumerate(state["participants"]):
        player["club"] = "A" if i < 4 else "B"
        player["experience"] = 1 if i < 4 else 10
    qualification_pairings.add_qualification_round_to_state(state, seed="different-clubs")
    clubs = {p["id"]: p["club"] for p in state["participants"]}
    round_ = state["qualification"][0]
    assert all(clubs[m["a"]] != clubs[m["b"]] for m in round_["matches"])
    audit = round_["pairing_audit"]
    assert audit["objective"][audit["objective_criteria"].index("same_club")] == 0
    assert audit["strict_future"]


def test_first_round_minimizes_unavoidable_same_club_matches():
    state = make_state(8)
    for i, player in enumerate(state["participants"]):
        player["club"] = "Karlbruder" if i < 6 else "Outra"
    qualification_pairings.add_qualification_round_to_state(state, seed="unbalanced-clubs")
    matches = state["qualification"][0]["matches"]
    assert sum((m["a"] < 6) == (m["b"] < 6) for m in matches) == 2


@pytest.mark.parametrize("first,second", [
    ("Karlbrüder", "Karlbruder Itapira"),
    ("Karlbrüder", "ST Karlbrüder Itapira"),
    ("Karlbrüder", "Kalbruder"),
    ("Stahlfechter", "Stalhfechet"),
    ("Stahlfechter", "Stahlfechter/Rosa del Pueblo"),
    ("Compagnia di Marte", "A COMPAGNIA"),
    ("Compagnia di Marte", "A Compaginia"),
    ("Compagnia di Marte", "Compaginia de Marte"),
    ("Compagnia di Marte", "Compagnia"),
    ("Alcateia de Prata", "Alcatéia de Prata"),
    ("Grifo de Fogo", "Grifo de Fogo Bauru"),
    ("Wolfsherz", "Wolfsherzz"),
])
def test_club_aliases_or_high_similarity_are_avoided_but_allowed_in_first_round(first, second):
    state = make_state(8)
    state["participants"][0]["club"] = first
    state["participants"][1]["club"] = second
    qualification.update_qualification_round_target(state)
    ctx = qualification_pairings.build_qualification_pairing_context(state, "aliases")
    pair = swiss.build_pairing_edge(0, 1)
    assert pair in ctx["club_conflicts"]
    assert pair in swiss.filter_eligible_pairing_edges(ctx, True)
    assert pair in swiss.filter_eligible_pairing_edges(ctx, False)
    assert pair in swiss.filter_eligible_pairing_edges(ctx, True, first_round=False)
    qualification_pairings.add_qualification_round_to_state(state, seed="aliases")
    assert all(swiss.build_pairing_edge(m["a"], m["b"]) != pair for m in state["qualification"][0]["matches"])
    assert swiss.is_round_plan_valid(ctx, [swiss.encode_round_pairings(r["pairs"], r["bye"]) for r in state["qualification"][0]["pairing_audit"]["certificate"]])


def test_experience_is_minimized_after_club_restriction_and_unknown_is_not_zero():
    state = make_state(8)
    for i, player in enumerate(state["participants"]):
        player.update(club="A" if i < 4 else "B", experience=(i % 4) * 5,
                      experience_known=True)
    qualification_pairings.add_qualification_round_to_state(state, seed="experience")
    players = {p["id"]: p for p in state["participants"]}
    for match in state["qualification"][0]["matches"]:
        a, b = players[match["a"]], players[match["b"]]
        assert a["club"] != b["club"]
        assert a["experience"] == b["experience"]
    assert swiss.calculate_experience_difference(None, 15) == 0
    assert swiss.calculate_experience_difference(0, 15) == 15


def test_known_experience_is_compared_when_other_athletes_have_no_information():
    state = make_state(8)
    for i, player in enumerate(state["participants"]):
        player.update(club=str(i), experience_known=i < 4,
                      experience=[1, 2, 10, 11, None, None, None, None][i])
    qualification_pairings.add_qualification_round_to_state(state, seed="partially-known")
    pairs = {swiss.build_pairing_edge(m["a"], m["b"]) for m in state["qualification"][0]["matches"]}
    assert {(0, 1), (2, 3)} <= pairs


def test_first_round_normalizes_clubs_and_ignores_missing_clubs_and_bye():
    state = make_state(9)
    state["participants"][0]["club"] = "Karlbrüder"
    state["participants"][1]["club"] = "  KARLBRUDER  "
    state["participants"][2]["club"] = ""
    state["participants"][3]["club"] = ""
    qualification.update_qualification_round_target(state)
    ctx = qualification_pairings.build_qualification_pairing_context(state, "club-name")
    assert ctx["costs"][swiss.build_pairing_edge(0, 1)][4] == 1
    assert ctx["costs"][swiss.build_pairing_edge(2, 3)][4] == 0
    assert ctx["costs"][swiss.build_pairing_edge(0, swiss.BYE)][4] == 0


def test_club_has_no_effect_after_first_round():
    first = make_state(8)
    qualification_pairings.add_qualification_round_to_state(first, seed="first-round")
    close(first)
    second = deepcopy(first)
    for player in second["participants"]:
        player["club"] = "Same club"
    assert (qualification_pairings.build_qualification_pairing_context(first, "round-two")["costs"]
            == qualification_pairings.build_qualification_pairing_context(second, "round-two")["costs"])
    for state in (first, second):
        qualification_pairings.add_qualification_round_to_state(state, seed="round-two")
    a = first["qualification"][1]["pairing_audit"]
    b = second["qualification"][1]["pairing_audit"]
    assert a["generated"] == b["generated"]
    assert a["objective"] == b["objective"]
    assert "same_club" not in a["objective_criteria"]
    assert a["rematches"] == 0
    assert first["swiss_plan"] == second["swiss_plan"]


def test_bye_never_repeats_when_viable():
    state = make_state(9)
    byes = set()
    for _ in range(4):
        qualification_pairings.add_qualification_round_to_state(state, seed="bye-seed")
        bye = state["qualification"][-1]["bye"]
        assert bye not in byes
        byes.add(bye)
        close(state)
    assert min(row["fights"] for row in calculate_standings(state)) == 3


def test_small_field_can_complete_without_rematches():
    state = make_state(6)
    for _ in range(3):
        qualification_pairings.add_qualification_round_to_state(state, seed="small-field")
        assert state["qualification"][-1]["pairing_audit"]["rematches"] == 0
        close(state)
    assert state["qualification_round_count"] == 3


def test_custom_round_count_can_use_authorized_rematches_when_needed():
    state = make_state(4)
    state["qualification_round_count"] = 7
    with pytest.raises(qualification_pairings.PairingAuthorizationRequired):
        qualification_pairings.add_qualification_round_to_state(state, seed="custom")
    qualification_pairings.add_qualification_round_to_state(state, allow_rematches=True, actor="admin", seed="custom")
    assert state["qualification_round_count"] == 7
    assert state["qualification"][0]["pairing_audit"]["authorized_by"] == "admin"


def test_manual_edit_validates_and_preserves_audit():
    state = make_state(8)
    qualification_pairings.add_qualification_round_to_state(state, actor="admin-1", seed="edit")
    original = state["qualification"][0]["pairing_audit"]["generated"]
    with pytest.raises(BracketError, match="exactly once"):
        qualification_pairings.replace_draft_round_pairing(state, 1, [[0, 1]]*4, None, actor="admin-2")
    assert state["qualification"][0]["pairing_audit"]["generated"] == original
    ctx = qualification_pairings.build_qualification_pairing_context({**state, "qualification": []}, "edit")
    proposal = next(p for p in all_matchings(list(range(8)))
                    if [list(e) for e in p] != original["pairs"]
                    and swiss.is_round_pairing_valid(ctx, p, True))
    qualification_pairings.replace_draft_round_pairing(state, 1, proposal, None, actor="admin-2")
    audit = state["qualification"][0]["pairing_audit"]
    assert audit["method"] == "manual"
    assert audit["original"]["generated"] == original
    assert audit["edits"][-1]["actor"] == "admin-2"
    assert audit["generated"]["pairs"] == [list(e) for e in proposal]
    close(state)
    with pytest.raises(BracketError, match="draft"):
        qualification_pairings.replace_draft_round_pairing(state, 1, proposal, None, actor="admin-2")
    qualification_pairings.add_qualification_round_to_state(state, seed="round2")
    with pytest.raises(qualification_pairings.PairingAuthorizationRequired):
        qualification_pairings.replace_draft_round_pairing(state, 2, proposal, None, actor="admin-2")
    assert state["qualification"][1]["pairing_audit"]["rematches"] == 0


def test_lookahead_rejects_local_optimum_that_would_leave_odd_cycles():
    # Available graph is a triangle and a pentagon plus a perfect matching.
    # Picking the cheap bridges would leave two odd components next round.
    # There is another full 3-round factorization; preserve that certificate.
    ids = list(range(8))
    cycle = {swiss.build_pairing_edge(a,b) for a,b in [(0,1),(1,2),(2,0),
             (3,4),(4,5),(5,6),(6,7),(7,3)]}
    bad = swiss.sort_pairing_edges([swiss.build_pairing_edge(a,b) for a,b in [(0,3),(1,4),(2,6),(5,7)]])
    available = cycle | set(bad)
    history = Counter({frozenset(e): 1 for e in combinations(ids,2) if e not in available})
    state = make_state(8)
    rows = calculate_standings(state)
    for row in rows:
        row["fights"] = 4
    ctx = swiss.build_pairing_context(state["participants"],rows,history,3,False,"trap")
    for edge in ctx["costs"]:
        ctx["costs"][edge] = (int(edge not in available),0,0,0,int(edge not in bad),0,0,0)
    assert swiss.find_minimum_cost_matching(ids,swiss.filter_eligible_pairing_edges(ctx,True)) == bad
    assert swiss.find_round_plan_greedily(ctx,bad,True) is None
    assert swiss.solve_round_plan_with_milp(ctx,bad,limit=2)[0] is None
    # Find an independent certificate for this small constructed test graph.
    valid = [p for p in all_matchings(ids) if set(p) <= available]
    reserve = next(([a,b,c] for a in valid for b in valid for c in valid
                    if len(set(a+b+c)) == 12), None)
    assert reserve is not None
    first, certificate, method, strict = swiss.choose_round_pairing(ctx, [swiss.decode_round_pairings(r) for r in reserve])
    assert first != bad and strict and swiss.is_round_plan_valid(ctx,certificate)
    assert method in ("horizon_optimal", "viable_incumbent")
    # The optimization stages should be globally optimal on this small instance.
    if method == "horizon_optimal":
        expected = min(swiss.calculate_total_pairing_cost(a,ctx["costs"]) for a in valid
                       if any(len(set(a+b+c))==12 for b in valid for c in valid))
        assert swiss.calculate_total_pairing_cost(first,ctx["costs"]) == expected


def test_legacy_draft_requires_revalidation_and_tampered_certificate_blocks_publish():
    state = make_state(8)
    qualification_pairings.add_qualification_round_to_state(state, seed="legacy")
    round_ = state["qualification"][0]
    round_.pop("pairing_audit")
    with pytest.raises(BracketError, match="draft is outdated"):
        qualification_pairings.validate_pairing_publication(state,round_)
    qualification_pairings.replace_draft_round_pairing(state,1,[(m["a"],m["b"]) for m in round_["matches"]],None,actor="admin")
    qualification_pairings.validate_pairing_publication(state,round_)
    state["swiss_plan"] = []
    with pytest.raises(BracketError, match="future rounds"):
        qualification_pairings.validate_pairing_publication(state,round_)


def test_absence_does_not_extend_qualification():
    state = make_state(8)
    qualification_pairings.add_qualification_round_to_state(state, seed="absence")
    round_ = state["qualification"][0]
    qualification_pairings.validate_pairing_publication(state,round_)
    for m in round_["matches"]:
        m.update(confirmed=True,score_a=3,score_b=1)
    round_["matches"][0]["outcome"] = "a_absent"
    round_.update(closed=True,published=True)
    qualification.update_qualification_round_target(state)
    assert state["qualification_round_count"] == 3
    qualification_pairings.add_qualification_round_to_state(state)


def test_odd_integer_field_assigns_a_bye():
    """Integer competitor IDs must pair with the bye sentinel on an odd field."""
    state = make_state(5)
    qualification_pairings.add_qualification_round_to_state(state, seed="odd-integer-field")
    round_ = state["qualification"][0]
    paired = [competitor_id for match in round_["matches"] for competitor_id in (match["a"], match["b"])]
    assert len(round_["matches"]) == 2
    assert round_["bye"] in {player["id"] for player in state["participants"]}
    assert round_["bye"] not in paired
    assert sorted(paired + [round_["bye"]]) == [0, 1, 2, 3, 4]


def test_disabling_opponent_preference_removes_first_round_club_cost():
    state = make_state(8)
    qualification.update_qualification_round_target(state)
    assert qualification_pairings.build_qualification_pairing_context(state, "clubs")["club_conflicts"]
    state["avoid_club_opponents"] = False
    assert not qualification_pairings.build_qualification_pairing_context(state, "clubs")["club_conflicts"]
