import pytest
from pydantic import ValidationError

from app.tournaments.configuration.schemas.bracket_settings import BracketSettings
from app.tournaments.configuration.schemas.tournaments import (
    StaffTournamentRead,
    TournamentCreate,
    TournamentRead,
)


def settings(**kwargs):
    return BracketSettings.model_validate({
        "disciplines": [
            {"discipline": "sabre", "points": {"limbs": 1, "torso": 2, "head": 3}}
        ],
        "qualification_format": "swiss",
        "finals_format": "round_robin",
        **kwargs,
    })


def test_existing_settings_default_to_no_arenas():
    assert settings().arenas == []


def test_arena_details_round_trip():
    configuration = settings(arenas=[
        {"number": 1, "club": " Karlbrüder ", "judge_name": " Ana "},
        {"number": 2, "club": "Stahlfechter", "judge_name": "Carlos"},
        {"number": 3},
    ])
    assert configuration.arenas[0].club == "Karlbrüder"
    assert configuration.arenas[0].judge_name == "Ana"
    assert configuration.arenas[2].club == ""
    assert BracketSettings.model_validate_json(configuration.model_dump_json()) == configuration
    assert settings(arenas=[]).arenas == []


@pytest.mark.parametrize("arenas", [
    [{"number": 0}],
    [{"number": 2}],
    [{"number": 1}, {"number": 1}],
    [{"number": 1}, {"number": 3}],
    [{"number": i} for i in range(1, 62)],
    [{"number": 1, "judge_name": "J" * 201}],
    [{"number": 1, "club": "S" * 201}],
])
def test_invalid_arena_configuration(arenas):
    with pytest.raises(ValidationError):
        settings(arenas=arenas)


def test_arena_settings_are_in_staff_schema_only():
    assert "bracket_settings" in StaffTournamentRead.model_fields
    assert "bracket_settings" not in TournamentRead.model_fields


@pytest.mark.parametrize(("overrides", "code", "message"), [
    ({"qualification_format": "round_robin"}, "unsupported_bracket_format", "Unsupported bracket format"),
    ({"scoring": {"method": "afterblow"}}, "unsupported_scoring_method", "Unsupported scoring method"),
    ({"scoring": {"control_points": {"mode": "specific", "value": -1}}}, "unsupported_control_points", "Unsupported control points"),
])
def test_unsupported_bracket_settings_return_stable_english_error_type(overrides, code, message):
    with pytest.raises(ValidationError) as exc:
        TournamentCreate.model_validate({
            "name": "Event", "starts_at": "2027-01-17T12:00:00Z", "is_internal": False,
            "bracket_settings": settings(**overrides).model_dump(),
        })
    assert exc.value.errors()[0]["type"] == code
    assert exc.value.errors()[0]["msg"] == message


def test_discipline_control_points_may_be_omitted_but_not_null():
    """A null would be stored and then break scoring a control exchange."""
    event = {"name": "Event", "starts_at": "2027-01-17T12:00:00Z", "is_internal": False}
    TournamentCreate.model_validate({**event, "bracket_settings": {"disciplines": [{"discipline": "longsword"}]}})

    with pytest.raises(ValidationError) as exc:
        TournamentCreate.model_validate({
            **event,
            "bracket_settings": {"disciplines": [{"discipline": "longsword", "control_points": None}]},
        })

    assert exc.value.errors()[0]["type"] == "unsupported_control_points"
