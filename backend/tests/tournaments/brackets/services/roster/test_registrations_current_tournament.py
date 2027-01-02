"""Confirmed registrations are scoped to the current bracket tournament."""

from uuid import uuid4

import pytest
from sqlalchemy import select

from app.athletes.models import Athlete
from app.tournaments.models import TournamentDisciplineEntry, Competitor, Tournament, TournamentRegistration
from app.tournaments.configuration.services.bracket_settings import replace_bracket_settings
from tests.tournaments.registrations.services.test_tournament_registrations import (
    _create_event, _headers, _post_registration, _registration, setup as registration_setup,
)
from tests.tournaments.brackets.staff_client import StaffClient


@pytest.fixture(name="setup")
def roster_setup(monkeypatch, db_session):
    yield from registration_setup.__wrapped__(monkeypatch, db_session)


def test_confirmed_roster_is_tournament_scoped_and_revalidated_on_import(setup):
    client, key, session, _ = setup
    event_id = _create_event(client, key, competitor_capacity=8)
    other_id = _create_event(client, key, competitor_capacity=8)
    event = session.get(Tournament, event_id)
    replace_bracket_settings(session, event, {
        "qualification_format": "swiss", "finals_format": "round_robin",
        "disciplines": [{"discipline": "longsword", "points": {"limbs": 1, "torso": 3, "head": 3}}],
    })
    records = []
    for index, (tournament_id, status) in enumerate([
        (event_id, "confirmed"), (event_id, "awaiting_payment"),
        (event_id, "awaiting_payment_confirmation"), (event_id, "waitlist"),
        (event_id, "cancelled"), (other_id, "confirmed"),
    ]):
        email = f"competitor-{index}@example.test"
        response = _post_registration(
            client, tournament_id, _headers(key, user_id=uuid4(), email=email),
            _registration(email=email, document=f"AB-{index}", full_name=f"Athlete {index}"),
        )
        assert response.status_code == 201, response.text
        registration = session.scalar(select(TournamentRegistration).where(
            TournamentRegistration.registration_number == response.json()["registration_number"]
        ))
        registration.registration_status = status
        if status == "confirmed":
            session.scalar(select(TournamentDisciplineEntry).where(TournamentDisciplineEntry.registration_id == registration.id)).status = "confirmed"
        records.append(registration)
        session.flush()

    admin = _headers(key, role="admin")
    path = f"/api/staff/tournaments/{event_id}/competitor-candidates"
    assert client.get(path).status_code == 401
    assert client.get(path, headers=_headers(key)).status_code == 403
    response = client.get(path, headers=admin)
    assert response.status_code == 200
    assert [row["id"] for row in response.json()] == [records[0].id]
    pass_id = records[0].tournament_product_id
    bracket_path = f"/api/staff/tournaments/{event_id}/brackets/longsword"
    staff = StaffClient(client, bracket_path, admin)
    chosen = {"registration_ids": [records[0].id], "pass_ids": [pass_id]}
    entry = session.scalar(select(TournamentDisciplineEntry).where(TournamentDisciplineEntry.registration_id == records[0].id))
    entry.status = "waitlist"
    records[0].registration_status = "waitlist"
    session.flush()
    assert staff.import_registrations(0, **chosen).status_code == 409
    entry.status = "confirmed"
    records[0].registration_status = "confirmed"
    session.flush()
    imported = staff.import_registrations(0, **chosen)
    assert imported.status_code == 200, imported.text
    assert [person["registration_id"] for person in imported.json()["state"]["participants"]] == [records[0].id]
    snapshot = session.scalar(select(Competitor).where(Competitor.discipline_entry_id == entry.id))
    assert snapshot is not None
    assert snapshot.user_id == records[0].user_id
    athlete = session.get(Athlete, snapshot.athlete_id)
    assert (athlete.user_id, athlete.identity_document_number_normalized) == (records[0].user_id, "ab0")
    repeated = staff.import_registrations(1, **chosen)
    assert repeated.status_code == 200
    assert len(repeated.json()["state"]["participants"]) == 1
    chosen["registration_ids"] = [records[-1].id]
    assert staff.import_registrations(2, **chosen).status_code == 409


def test_athlete_is_reused_across_tournaments_and_rejected_twice_in_a_bracket(setup):
    client, key, session, _ = setup
    user_id = uuid4()
    athlete_ids = []
    for _tournament in range(2):
        tournament_id = _create_event(client, key, competitor_capacity=8)
        replace_bracket_settings(session, session.get(Tournament, tournament_id), {
            "qualification_format": "swiss", "finals_format": "round_robin",
            "disciplines": [{"discipline": "longsword", "points": {"limbs": 1, "torso": 3, "head": 3}}],
        })
        response = _post_registration(client, tournament_id, _headers(key, user_id=user_id), _registration())
        assert response.status_code == 201, response.text
        registration = session.scalar(select(TournamentRegistration).where(
            TournamentRegistration.registration_number == response.json()["registration_number"]
        ))
        entry = session.scalar(select(TournamentDisciplineEntry).where(
            TournamentDisciplineEntry.registration_id == registration.id
        ))
        registration.registration_status = entry.status = "confirmed"
        session.flush()
        staff = StaffClient(
            client, f"/api/staff/tournaments/{tournament_id}/brackets/longsword", _headers(key, role="admin")
        )
        imported = staff.import_registrations(
            0, registration_ids=[registration.id], pass_ids=[registration.tournament_product_id]
        )
        assert imported.status_code == 200, imported.text
        athlete_ids.append(session.scalar(
            select(Competitor.athlete_id).where(Competitor.discipline_entry_id == entry.id)
        ))

    assert athlete_ids[0] == athlete_ids[1]

    # A replacement registration must not add the same athlete beside the first one.
    registration.registration_status = entry.status = "cancelled"
    session.flush()
    replacement = _post_registration(client, tournament_id, _headers(key, user_id=user_id), _registration())
    assert replacement.status_code == 201, replacement.text
    newer = session.scalar(select(TournamentRegistration).where(
        TournamentRegistration.registration_number == replacement.json()["registration_number"]
    ))
    newer_entry = session.scalar(select(TournamentDisciplineEntry).where(
        TournamentDisciplineEntry.registration_id == newer.id
    ))
    newer.registration_status = newer_entry.status = "confirmed"
    session.flush()
    repeated = staff.import_registrations(
        1, registration_ids=[newer.id], pass_ids=[newer.tournament_product_id]
    )
    assert repeated.status_code == 409, repeated.text
    assert len(staff.read_bracket()["state"]["participants"]) == 1
