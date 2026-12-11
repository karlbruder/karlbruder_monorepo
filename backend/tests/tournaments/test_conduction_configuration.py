from copy import deepcopy
from decimal import Decimal

import pytest
from pydantic import ValidationError

from app.tournaments.conduction_schemas import ConductionConfiguration


@pytest.fixture
def monomachia():
    phase = {
        "key": "qualification",
        "format": {"strategy": "swiss_min_repeats", "round_count": 7},
        "regular_ending": {
            "strategy": "time_or_valid_bounds", "running_seconds": 180, "valid_bound_limit": 7
        },
        "ranking_credit": {
            "strategy": "win_margin", "win_base": "1", "draw": "0.5",
            "margin_divisor": "10.5", "defeat": "0", "bye": "1",
            "wo_winner": "1", "wo_loser": "0",
        },
        "standings": {"strategy": "ordered_criteria", "criteria": [
            "ranking_points", "first_bloods", "three_point_bounds", "sporting_tie", "verified_age"
        ]},
        "sporting_tie": {"strategy": "duel_or_minigroup", "duel_ending": "first_scoring_attack",
                         "scoring_outcome_ids": ["membros", "alvo", "controle"]},
        "advancement": {"strategy": "top_eligible", "qualifier_count": 4, "target_phase": "final"},
    }
    final = deepcopy(phase)
    final.update(key="final", format={"strategy": "round_robin_once", "podium_places": 3}, advancement=None)
    return {
        "outcomes": {"strategy": "outcome_table", "outcomes": [
            {"id": "membros", "points": 1, "side": "one", "valid_bound": True},
            {"id": "alvo", "points": 3, "side": "one", "valid_bound": True},
            {"id": "controle", "points": 3, "side": "one", "valid_bound": True},
            {"id": "sem_pontuacao", "points": 0, "side": "none", "valid_bound": True},
            {"id": "inconclusivo", "points": 0, "side": "none", "valid_bound": False},
        ]},
        "discipline": {"strategy": "paired_warnings_cards", "warnings_per_yellow": 2,
                       "yellows_per_red": 2, "yellow_score_deduction": 1,
                       "red_ranking_deduction": "1", "reds_for_expulsion": 2},
        "match_outcome": {"strategy": "net_score"},
        "exceptional_outcome": {"strategy": "explicit_wo_pending_exception"},
        "phases": [phase, final],
    }


def test_monomachia_cedar_and_birch_keep_independent_exact_policies(monomachia):
    cedar = deepcopy(monomachia)
    birch = deepcopy(monomachia)
    for phase in birch["phases"]:
        phase["regular_ending"].update(running_seconds=120, valid_bound_limit=5)
        phase["standings"]["criteria"][1:3] = ["three_point_bounds", "first_bloods"]
    reference, first, second = [ConductionConfiguration.model_validate(item)
                                for item in (monomachia, cedar, birch)]
    assert reference == first
    assert first.phases[0].regular_ending.valid_bound_limit == 7
    assert second.phases[0].regular_ending.valid_bound_limit == 5
    assert first.phases[0].standings.criteria[1] == "first_bloods"
    assert second.phases[0].standings.criteria[1] == "three_point_bounds"
    assert second.phases[0].ranking_credit.margin_divisor == Decimal("10.5")
    assert second.phases[0].ranking_credit.draw == Decimal("0.5")


@pytest.mark.parametrize(("path", "value", "message"), [
    (("match_outcome", "strategy"), "unknown", "match_outcome"),
    (("exceptional_outcome", "strategy"), "unknown", "exceptional_outcome"),
    (("discipline", "warnings_per_yellow"), 0, "warnings_per_yellow"),
    (("discipline", "yellow_score_deduction"), -1, "yellow_score_deduction"),
    (("phases", 0, "format", "round_count"), 0, "round_count"),
    (("phases", 0, "regular_ending", "running_seconds"), 0, "running_seconds"),
    (("phases", 0, "regular_ending", "valid_bound_limit"), -1, "valid_bound_limit"),
    (("phases", 0, "ranking_credit", "margin_divisor"), "0", "margin_divisor"),
    (("phases", 0, "ranking_credit", "draw"), "NaN", "draw"),
    (("phases", 0, "advancement", "qualifier_count"), 0, "qualifier_count"),
    (("phases", 1, "format", "podium_places"), 0, "podium_places"),
    (("phases", 0, "advancement", "qualifier_count"), 2, "fewer qualifiers"),
    (("outcomes", "outcomes", 0, "side"), "none", "positive points"),
    (("outcomes", "outcomes", 0, "points"), -1, "points"),
    (("phases", 0, "sporting_tie", "duel_ending"), "time_limit", "duel_ending"),
    (("phases", 0, "advancement", "target_phase"), "missing", "unknown phase"),
    (("phases", 0, "advancement", "target_phase"), "qualification", "later phase"),
])
def test_invalid_policy_values_are_rejected(monomachia, path, value, message):
    target = monomachia
    for key in path[:-1]:
        target = target[key]
    target[path[-1]] = value
    with pytest.raises(ValidationError, match=message):
        ConductionConfiguration.model_validate(monomachia)


@pytest.mark.parametrize(("change", "message"), [
    ("missing", "discipline"), ("extra", "extra"), ("duplicate_outcome", "unique"),
    ("no_scoring", "scoring outcome"), ("no_non_scoring", "non-scoring outcome"),
    ("duplicate_criteria", "distinct"), ("ranking_not_first", "ranking_points must be first"),
    ("age_before_tie", "sporting_tie must precede"), ("unknown_duel", "unknown or non-scoring"),
    ("non_scoring_duel", "unknown or non-scoring"), ("duplicate_duel", "unique"),
    ("duplicate_phase", "phase keys must be unique"), ("cycle", "cannot advance"),
    ("missing_advancement", "requires an advancement target"),
])
def test_incomplete_or_inconsistent_configuration_is_rejected(monomachia, change, message):
    phases = monomachia["phases"]
    outcomes = monomachia["outcomes"]["outcomes"]
    criteria = phases[0]["standings"]["criteria"]
    if change == "missing":
        del monomachia["discipline"]
    elif change == "extra":
        phases[0]["regular_ending"]["extra"] = 1
    elif change == "duplicate_outcome":
        outcomes[1]["id"] = outcomes[0]["id"]
    elif change == "no_scoring":
        for outcome in outcomes:
            outcome["points"] = 0
    elif change == "no_non_scoring":
        for outcome in outcomes:
            outcome.update(points=1, side="one")
    elif change == "duplicate_criteria":
        criteria.append("first_bloods")
    elif change == "ranking_not_first":
        criteria.reverse()
    elif change == "age_before_tie":
        criteria[-2:] = ["verified_age", "sporting_tie"]
    elif change in ("unknown_duel", "non_scoring_duel", "duplicate_duel"):
        phases[0]["sporting_tie"]["scoring_outcome_ids"].append(
            {"unknown_duel": "unknown", "non_scoring_duel": "inconclusivo",
             "duplicate_duel": "alvo"}[change]
        )
    elif change == "duplicate_phase":
        phases[1]["key"] = phases[0]["key"]
    elif change == "cycle":
        phases[1]["advancement"] = {"strategy": "top_eligible", "qualifier_count": 1,
                                    "target_phase": "qualification"}
    elif change == "missing_advancement":
        phases[0]["advancement"] = None
    with pytest.raises(ValidationError, match=message):
        ConductionConfiguration.model_validate(monomachia)
