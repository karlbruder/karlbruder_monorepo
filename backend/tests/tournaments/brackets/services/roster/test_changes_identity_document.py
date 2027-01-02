"""Entries without a registration find their athlete by identity document."""

import pytest
from sqlalchemy import select

from app.athletes.models import Athlete
from app.tournaments.configuration.services.bracket_settings import replace_bracket_settings
from app.tournaments.models import Competitor, Tournament
from tests.tournaments.brackets.staff_client import StaffClient
from tests.tournaments.registrations.services.test_tournament_registrations import (
    _create_event, _headers, setup as registration_setup,
)

PERSON = {"name": "Ana", "club": "Clube"}
DOCUMENT = {"identity_document_type": "cpf", "identity_document_number": "123.456.789-00"}


@pytest.fixture(name="setup")
def roster_setup(monkeypatch, db_session):
    yield from registration_setup.__wrapped__(monkeypatch, db_session)


def _create_staff_client(setup):
    client, key, session, _ = setup
    tournament_id = _create_event(client, key, competitor_capacity=8)
    replace_bracket_settings(session, session.get(Tournament, tournament_id), {
        "qualification_format": "swiss", "finals_format": "round_robin",
        "disciplines": [{"discipline": "longsword", "points": {"limbs": 1, "torso": 3, "head": 3}}],
    })
    session.flush()
    path = f"/api/staff/tournaments/{tournament_id}/brackets/longsword"
    return StaffClient(client, path, _headers(key, role="admin"))


def test_document_reuses_the_athlete_and_is_not_returned(setup):
    session = setup[2]
    single = _create_staff_client(setup).add_competitor(0, **PERSON, **DOCUMENT)
    batch = _create_staff_client(setup).add_competitor_batch(0, competitors=[{**PERSON, **DOCUMENT}])

    assert (single.status_code, batch.status_code) == (200, 200), batch.text
    athlete = session.scalars(select(Athlete)).one()
    assert athlete.identity_document_number_normalized == "12345678900"
    assert session.scalars(select(Competitor.athlete_id)).all() == [athlete.id, athlete.id]
    assert "identity_document" not in single.text + batch.text


def test_repeated_document_rejects_the_whole_batch(setup):
    staff = _create_staff_client(setup)

    response = staff.add_competitor_batch(0, competitors=[{**PERSON, **DOCUMENT}] * 2)

    assert response.status_code == 409, response.text
    assert setup[2].scalars(select(Competitor)).all() == []


@pytest.mark.parametrize("document", [
    {"identity_document_type": "cpf"},
    {"identity_document_number": "123"},
    {"identity_document_type": "cpf", "identity_document_number": "..-"},
])
def test_incomplete_or_blank_document_is_rejected(setup, document):
    response = _create_staff_client(setup).add_competitor(0, **PERSON, **document)

    assert response.status_code == 422, response.text
