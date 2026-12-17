"""Regression coverage for lexicographic Blossom and rolling feasibility."""
from collections import Counter
from copy import deepcopy
from itertools import combinations

import pytest

from app.tournaments.services import bracket_competition as engine
from app.tournaments.services import swiss_pairing as swiss


def make_state(n):
    state = engine.new_state({"limbs": 1, "torso": 3, "head": 3})
    state["participants"] = [
        {"id": str(i), "name": f"Athlete {i}", "experience": i % 4,
         "club": str(i % 3), "active": True} for i in range(n)
    ]
    return state


def close(state):
    round_ = state["rounds"][-1]
    engine.validate_pairing_publication(state, round_)
    for m in round_["matches"]:
        m.update(confirmed=True, score_a=3, score_b=1)
    round_.update(published=True, closed=True)
    engine.update_round_target(state)


def all_matchings(vertices):
    if not vertices:
        yield []
        return
    a = vertices[0]
    for b in vertices[1:]:
        for rest in all_matchings([i for i in vertices[1:] if i != b]):
            yield sorted([swiss.edge(a, b), *rest])


def test_lexicographic_global_optimum_matches_exhaustive_small_graph():
    state = make_state(8)
    engine.update_round_target(state)
    ctx = engine.pairing_context(state, "lex-seed")
    costs = swiss.eligible_edges(ctx, True)
    actual = swiss.matching(ctx["vertices"], costs)
    expected = min(swiss.total_cost(p, costs) for p in all_matchings(ctx["vertices"]))
    assert swiss.total_cost(actual, costs) == expected
    weights = swiss.integer_weights(costs, 4)
    maxima = [max(v[k] for v in costs.values()) for k in range(len(weights))]
    assert all(weights[k] > 4 * sum(maxima[j] * weights[j] for j in range(k+1,len(weights)))
               for k in range(len(weights)-1))


def test_same_seed_reproducible_with_same_clubs():
    first = make_state(13)
    second = deepcopy(first)
    second["participants"].reverse()
    for state in (first, second):
        engine.generate_round(state, seed="same-seed")
    assert first["rounds"][0]["pairing"]["generated"] == second["rounds"][0]["pairing"]["generated"]
    assert first["swiss_plan"] == second["swiss_plan"]


def test_first_round_prefers_different_clubs_over_similar_experience():
    state = make_state(8)
    for i, player in enumerate(state["participants"]):
        player["club"] = "A" if i < 4 else "B"
        player["experience"] = 0 if i < 4 else 10
    engine.generate_round(state, seed="different-clubs")
    clubs = {p["id"]: p["club"] for p in state["participants"]}
    round_ = state["rounds"][0]
    assert all(clubs[m["a"]] != clubs[m["b"]] for m in round_["matches"])
    audit = round_["pairing"]
    assert audit["objective"][audit["objective_criteria"].index("same_school")] == 0
    assert audit["strict_future"]


def test_first_round_minimizes_unavoidable_same_club_matches():
    state = make_state(8)
    for i, player in enumerate(state["participants"]):
        player["club"] = "A" if i < 6 else "B"
    engine.generate_round(state, seed="unbalanced-clubs")
    clubs = {p["id"]: p["club"] for p in state["participants"]}
    matches = state["rounds"][0]["matches"]
    assert sum(clubs[m["a"]] == clubs[m["b"]] for m in matches) == 2
    assert state["rounds"][0]["pairing"]["strict_future"]


def test_first_round_normalizes_clubs_and_ignores_missing_clubs_and_bye():
    state = make_state(9)
    state["participants"][0]["club"] = "Karlbrüder"
    state["participants"][1]["club"] = "  KARLBRUDER  "
    state["participants"][2]["club"] = ""
    state["participants"][3]["club"] = ""
    engine.update_round_target(state)
    ctx = engine.pairing_context(state, "club-name")
    assert ctx["costs"][swiss.edge("0", "1")][4] == 1
    assert ctx["costs"][swiss.edge("2", "3")][4] == 0
    assert ctx["costs"][swiss.edge("0", swiss.BYE)][4] == 0


def test_club_has_no_effect_after_first_round():
    first = make_state(8)
    engine.generate_round(first, seed="first-round")
    close(first)
    second = deepcopy(first)
    for player in second["participants"]:
        player["club"] = "Same club"
    assert (engine.pairing_context(first, "round-two")["costs"]
            == engine.pairing_context(second, "round-two")["costs"])
    for state in (first, second):
        engine.generate_round(state, seed="round-two")
    a = first["rounds"][1]["pairing"]
    b = second["rounds"][1]["pairing"]
    assert a["generated"] == b["generated"]
    assert a["objective"] == b["objective"]
    assert "same_school" not in a["objective_criteria"]
    assert a["rematches"] == 0
    assert first["swiss_plan"] == second["swiss_plan"]


def test_bye_never_repeats_when_viable_and_all_get_minimum():
    state = make_state(9)
    byes = set()
    for _ in range(8):
        engine.generate_round(state, seed="bye-seed")
        bye = state["rounds"][-1]["bye"]
        assert bye not in byes
        byes.add(bye)
        close(state)
    assert min(row["fights"] for row in engine.standings(state)) == 7


def test_small_field_requires_explicit_exception_and_audit():
    state = make_state(6)
    snapshot = deepcopy(state)
    with pytest.raises(engine.PairingAuthorizationRequired):
        engine.generate_round(state, seed="exception")
    assert state == snapshot
    with pytest.raises(engine.CompetitionError, match="identificação"):
        engine.generate_round(state, allow_rematches=True)
    engine.generate_round(state, allow_rematches=True, actor="admin-1", seed="exception")
    audit = state["rounds"][0]["pairing"]
    assert audit["authorized_by"] == "admin-1"
    assert audit["rematches"] == 0  # Do not repeat merely because permission exists.
    assert not audit["strict_future"]
    assert audit["seed"] == "exception"
    close(state)
    # Consent is not inherited by the next round.
    with pytest.raises(engine.PairingAuthorizationRequired):
        engine.generate_round(state)


def test_manual_edit_validates_and_preserves_audit():
    state = make_state(8)
    engine.generate_round(state, actor="admin-1", seed="edit")
    original = state["rounds"][0]["pairing"]["generated"]
    with pytest.raises(engine.CompetitionError, match="exatamente uma vez"):
        engine.edit_pairing(state, 1, [["0", "1"]]*4, None, actor="admin-2")
    assert state["rounds"][0]["pairing"]["generated"] == original
    proposal = next(p for p in all_matchings([str(i) for i in range(8)]) if [list(e) for e in p] != original["pairs"])
    engine.edit_pairing(state, 1, proposal, None, actor="admin-2")
    audit = state["rounds"][0]["pairing"]
    assert audit["method"] == "manual"
    assert audit["original"]["generated"] == original
    assert audit["edits"][-1]["actor"] == "admin-2"
    assert audit["generated"]["pairs"] == [list(e) for e in proposal]
    close(state)
    with pytest.raises(engine.CompetitionError, match="rascunho"):
        engine.edit_pairing(state, 1, proposal, None, actor="admin-2")
    engine.generate_round(state, seed="round2")
    with pytest.raises(engine.PairingAuthorizationRequired):
        engine.edit_pairing(state, 2, proposal, None, actor="admin-2")
    assert state["rounds"][1]["pairing"]["rematches"] == 0


def test_lookahead_rejects_local_optimum_that_would_leave_odd_cycles():
    # Available graph is a triangle and a pentagon plus a perfect matching.
    # Picking the cheap bridges would leave two odd components next round.
    # There is another full 3-round factorization; preserve that certificate.
    ids = [str(i) for i in range(8)]
    cycle = {swiss.edge(a,b) for a,b in [("0","1"),("1","2"),("2","0"),
             ("3","4"),("4","5"),("5","6"),("6","7"),("7","3")]}
    bad = sorted([swiss.edge(a,b) for a,b in [("0","3"),("1","4"),("2","6"),("5","7")]])
    available = cycle | set(bad)
    history = Counter({frozenset(e): 1 for e in combinations(ids,2) if e not in available})
    state = make_state(8)
    rows = engine.standings(state)
    for row in rows:
        row["fights"] = 4
    ctx = swiss.build_context(state["participants"],rows,history,3,False,"trap")
    for edge in ctx["costs"]:
        ctx["costs"][edge] = (int(edge not in available),0,0,0,int(edge not in bad),0,0,0)
    assert swiss.matching(ids,swiss.eligible_edges(ctx,True)) == bad
    assert swiss.quick_completion(ctx,bad,True) is None
    assert swiss.milp_completion(ctx,bad,limit=2)[0] is None
    # Find an independent certificate for this small constructed test graph.
    valid = [p for p in all_matchings(ids) if set(p) <= available]
    reserve = next(([a,b,c] for a in valid for b in valid for c in valid
                    if len(set(a+b+c)) == 12), None)
    assert reserve is not None
    first, certificate, method, strict = swiss.choose(ctx, [swiss.decode(r) for r in reserve])
    assert first != bad and strict and swiss.validate_plan(ctx,certificate)
    assert method in ("horizon_optimal", "viable_incumbent")
    # The optimization stages should be globally optimal on this small instance.
    if method == "horizon_optimal":
        expected = min(swiss.total_cost(a,ctx["costs"]) for a in valid
                       if any(len(set(a+b+c))==12 for b in valid for c in valid))
        assert swiss.total_cost(first,ctx["costs"]) == expected


def test_legacy_draft_requires_revalidation_and_tampered_certificate_blocks_publish():
    state = make_state(8)
    engine.generate_round(state, seed="legacy")
    round_ = state["rounds"][0]
    round_.pop("pairing")
    with pytest.raises(engine.CompetitionError, match="Rascunho antigo"):
        engine.validate_pairing_publication(state,round_)
    engine.edit_pairing(state,1,[(m["a"],m["b"]) for m in round_["matches"]],None,actor="admin")
    engine.validate_pairing_publication(state,round_)
    state["swiss_plan"] = []
    with pytest.raises(engine.CompetitionError, match="viabilidade"):
        engine.validate_pairing_publication(state,round_)


def test_absence_recomputes_deficits_and_blocks_impossible_strict_schedule():
    state = make_state(8)
    engine.generate_round(state, seed="absence")
    round_ = state["rounds"][0]
    engine.validate_pairing_publication(state,round_)
    for m in round_["matches"]:
        m.update(confirmed=True,score_a=3,score_b=1)
    round_["matches"][0]["outcome"] = "a_absent"
    round_.update(closed=True,published=True)
    engine.update_round_target(state)
    assert state["round_count"] == 8
    with pytest.raises(engine.PairingAuthorizationRequired):
        engine.generate_round(state)
