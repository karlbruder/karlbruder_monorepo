import pytest
from pydantic import ValidationError

from app.tournaments.schemas import BracketSettings, StaffTournamentRead, TournamentRead


def settings(**kwargs):
    return BracketSettings.model_validate({
        "modalities": [
            {"modality": "sabre", "points": {"limbs": 1, "torso": 2, "head": 3}}
        ],
        "pool_format": "swiss",
        "elimination_format": "round_robin",
        **kwargs,
    })


def test_existing_settings_default_to_no_arenas():
    assert settings().arenas == []


def test_arena_details_round_trip():
    configuration = settings(arenas=[
        {"number": 1, "school": " Karlbrüder ", "judge_name": " Ana "},
        {"number": 2, "school": "Stahlfechter", "judge_name": "Carlos"},
        {"number": 3},
    ])
    assert configuration.arenas[0].school == "Karlbrüder"
    assert configuration.arenas[0].judge_name == "Ana"
    assert configuration.arenas[2].school == ""
    assert BracketSettings.model_validate_json(configuration.model_dump_json()) == configuration
    assert settings(arenas=[]).arenas == []


@pytest.mark.parametrize("arenas", [
    [{"number": 0}],
    [{"number": 2}],
    [{"number": 1}, {"number": 1}],
    [{"number": 1}, {"number": 3}],
    [{"number": i} for i in range(1, 62)],
    [{"number": 1, "judge_name": "J" * 201}],
    [{"number": 1, "school": "S" * 201}],
])
def test_invalid_arena_configuration(arenas):
    with pytest.raises(ValidationError):
        settings(arenas=arenas)


def test_arena_settings_are_in_staff_schema_only():
    assert "bracket_settings" in StaffTournamentRead.model_fields
    assert "bracket_settings" not in TournamentRead.model_fields
