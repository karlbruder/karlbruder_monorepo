"""Unit tests for atomic competitor roster preparation."""
import pytest
from app.tournaments.services.competition_participants import prepare_participants


def test_manual_and_csv_entries():
    rows = prepare_participants([], [(None, " Ana ", " Escola ", 0), (None, "João", "Clube", 0)], 60)
    assert [(p["name"], p["club"]) for p in rows] == [("Ana", "Escola"), ("João", "Clube")]
    assert all(p["active"] and p["experience"] == 0 and p["registration_id"] is None for p in rows)


def test_repeated_registration_is_skipped():
    original = prepare_participants([], [(1, "Ana", "Clube", 4)], 60)
    assert prepare_participants(original, [(1, "Ana", "Clube", 4)], 60) == []


def test_duplicate_csv_is_rejected_atomically():
    existing = []
    with pytest.raises(ValueError, match="duplicado"):
        prepare_participants(existing, [(None, "Ana Silva", "Clube", 0), (None, " ANA  SILVA ", "clube", 0)], 60)
    assert existing == []


def test_collision_between_manual_and_registered():
    rows = prepare_participants([], [(None, "Ana", "Clube", 0)], 60)
    with pytest.raises(ValueError, match="duplicado"):
        prepare_participants(rows, [(1, "ana", "CLUBE", 3)], 60)


def test_distinct_registration_ids_can_have_same_name():
    rows = prepare_participants([], [(1, "Ana", "Clube", 3), (2, "Ana", "Clube", 5)], 60)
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
        prepare_participants(original, entries, capacity)
    assert original == []
