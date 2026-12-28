"""Unit tests for atomic competitor roster preparation."""
import pytest
from app.tournaments.brackets.services.roster.competitors import build_new_competitors


def test_manual_and_csv_entries():
    rows = build_new_competitors([], [(None, " Ana ", " Escola ", 0), (None, "João", "Clube", 0)], 60)
    assert [(p["name"], p["club"]) for p in rows] == [("Ana", "Escola"), ("João", "Clube")]
    assert all(p["active"] and p["experience"] == 0 and p["registration_id"] is None for p in rows)


def test_repeated_registration_is_skipped():
    original = build_new_competitors([], [(1, "Ana", "Clube", 4)], 60)
    assert build_new_competitors(original, [(1, "Ana", "Clube", 4)], 60) == []


def test_external_homonyms_have_distinct_identities():
    rows = build_new_competitors([], [(None, "Ana", "Clube", 0), (None, "Ana", "Clube", 3)], 60)
    assert len({row["id"] for row in rows}) == 2
    assert [row["experience"] for row in rows] == [0, 3]


def test_manual_and_registered_homonyms_remain_separate():
    original = build_new_competitors([], [(None, "Ana", "Clube", 0)], 60)
    additions = build_new_competitors(original, [(1, "Ana", "Clube", 3)], 60)
    assert len(additions) == 1
    assert additions[0]["id"] != original[0]["id"]
    assert original[0]["registration_id"] is None


def test_distinct_registration_ids_can_have_same_name():
    rows = build_new_competitors([], [(1, "Ana", "Clube", 3), (2, "Ana", "Clube", 5)], 60)
    assert len(rows) == 2


@pytest.mark.parametrize("entries,capacity", [
    ([], 60),
    ([(None, "", "Clube", 0)], 60),
    ([(None, "Ana", "", 0)], 60),
    ([(None, "Ana", "Clube", 0), (None, "João", "Clube", 0)], 1),
])
def test_invalid_batch_does_not_modify_original(entries, capacity):
    original = []
    with pytest.raises(ValueError):
        build_new_competitors(original, entries, capacity)
    assert original == []


def test_manual_and_csv_experience_saved_with_missing_information():
    rows = build_new_competitors([], [
        (None, "Ana", "Escola A", 5),
        (None, "Bia", "Escola B", 3),
        (None, "Caio", "Escola C", None),
        (None, "Davi", "Escola D", 0),
    ], 60)
    assert [p["experience"] for p in rows] == [5, 3, None, 0]
    assert [p["experience_known"] for p in rows] == [True, True, False, True]


@pytest.mark.parametrize("years", [None, 0, 3, 100])
def test_csv_payload_accepts_quantity_of_practice_years(years):
    from app.tournaments.brackets.schemas.competitors import ManualParticipant

    person = ManualParticipant(name="Ana", club="Clube", experience=years)
    assert person.experience == years


@pytest.mark.parametrize("years", [-1, 101, 2020, 2.5, "3"])
def test_csv_payload_rejects_invalid_quantity_of_practice_years(years):
    from pydantic import ValidationError
    from app.tournaments.brackets.schemas.competitors import ManualParticipant

    with pytest.raises(ValidationError):
        ManualParticipant(name="Ana", club="Clube", experience=years)
