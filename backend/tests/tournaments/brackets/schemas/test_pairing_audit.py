"""Pairing audits must match the stored JSON schema before persistence."""

import pytest
from pydantic import ValidationError

from app.tournaments.brackets.schemas.pairing_audit import PairingAudit, validate_pairing_audit
from app.tournaments.brackets.services.phases import qualification_pairings
from app.tournaments.brackets.services.state import create_bracket_state
from app.tournaments.brackets.services.pairing import swiss


def make_state(count):
    state = create_bracket_state({"limbs": 1, "torso": 3, "head": 3})
    state["capacity"] = count
    state["participants"] = [
        {
            "id": index,
            "name": f"Athlete {index}",
            "experience": index % 4,
            "club": str(index % 3),
            "active": True,
        }
        for index in range(count)
    ]
    return state


def all_matchings(vertices):
    if not vertices:
        yield []
        return
    first = vertices[0]
    for opponent in vertices[1:]:
        for rest in all_matchings([item for item in vertices[1:] if item != opponent]):
            yield sorted([swiss.build_pairing_edge(first, opponent), *rest])


def test_generated_pairing_audit_matches_the_stored_schema():
    state = make_state(5)
    qualification_pairings.add_qualification_round_to_state(state, actor="admin", seed="schema-generate")
    validated = validate_pairing_audit(state["qualification"][0]["pairing_audit"])
    assert validated["seed"] == "schema-generate"
    assert validated["generated"]["bye"] is not None
    assert validated["input"]["deficits"]["0"] == 0
    assert any("__bye__" in edge for edge, _costs in validated["input"]["edge_costs"])
    assert "original" not in validated
    assert "edits" not in validated


def test_edited_pairing_audit_keeps_original_and_edit_history():
    state = make_state(8)
    qualification_pairings.add_qualification_round_to_state(state, actor="admin-1", seed="schema-edit")
    original_pairs = state["qualification"][0]["pairing_audit"]["generated"]["pairs"]
    context = qualification_pairings.build_qualification_pairing_context({**state, "qualification": []}, "schema-edit")
    proposal = next(
        matching
        for matching in all_matchings(list(range(8)))
        if [list(edge) for edge in matching] != original_pairs
        and swiss.is_round_pairing_valid(context, matching, True)
    )
    state["qualification"][0]["pairing_audit"] = validate_pairing_audit(
        state["qualification"][0]["pairing_audit"]
    )
    qualification_pairings.replace_draft_round_pairing(state, 1, proposal, None, actor="admin-2")
    validated = validate_pairing_audit(state["qualification"][0]["pairing_audit"])
    assert validated["method"] == "manual"
    assert validated["original"]["generated"]["pairs"] == original_pairs
    assert validated["edits"][0]["actor"] == "admin-2"


def test_pairing_audit_rejects_unknown_fields():
    state = make_state(4)
    qualification_pairings.add_qualification_round_to_state(state, actor="admin", seed="schema-extra")
    payload = dict(state["qualification"][0]["pairing_audit"])
    payload["unexpected"] = True
    with pytest.raises(ValidationError):
        PairingAudit.model_validate(payload)


def test_pairing_audit_accepts_the_legacy_school_conflicts_key():
    state = make_state(4)
    qualification_pairings.add_qualification_round_to_state(state, actor="admin", seed="schema-legacy")
    payload = dict(state["qualification"][0]["pairing_audit"])
    payload["input"] = dict(payload["input"])
    payload["input"]["school_conflicts"] = payload["input"].pop("club_conflicts")
    validated = validate_pairing_audit(payload)
    assert "club_conflicts" in validated["input"]
    assert "school_conflicts" not in validated["input"]


def test_pairing_audit_rejects_a_missing_seed():
    state = make_state(4)
    qualification_pairings.add_qualification_round_to_state(state, actor="admin", seed="schema-missing")
    payload = dict(state["qualification"][0]["pairing_audit"])
    payload.pop("seed")
    with pytest.raises(ValidationError):
        PairingAudit.model_validate(payload)
