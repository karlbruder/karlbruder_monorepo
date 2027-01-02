"""Competitors saved before athletes get linked once."""

from uuid import uuid4

import pytest
from sqlalchemy import delete, select, update

from app.athletes.models import Athlete
from app.tournaments.brackets.services.roster.athlete_backfill import backfill_competitor_athletes
from app.tournaments.configuration.services.bracket_settings import replace_bracket_settings
from app.tournaments.models import (
    Competitor, Tournament, TournamentDisciplineEntry, TournamentRegistration,
)
from tests.tournaments.brackets.staff_client import StaffClient
from tests.tournaments.registrations.services.test_tournament_registrations import (
    _create_event, _headers, _post_registration, _registration, setup as registration_setup,
)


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
    return tournament_id, StaffClient(client, path, _headers(key, role="admin"))


def _import_registration(setup, staff, tournament_id, user_id, revision):
    client, key, session, _ = setup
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
    imported = staff.import_registrations(
        revision, registration_ids=[registration.id], pass_ids=[registration.tournament_product_id]
    )
    assert imported.status_code == 200, imported.text
    return registration, entry


def _unlink_all_athletes(session):
    session.execute(update(Competitor).values(athlete_id=None))
    session.execute(delete(Athlete))
    session.commit()


def test_links_registered_and_manual_competitors_only_once(setup):
    session = setup[2]
    tournament_id, staff = _create_staff_client(setup)
    user_id = uuid4()
    _import_registration(setup, staff, tournament_id, user_id, 0)
    assert staff.add_competitor(1, name="Bia", club="Clube").status_code == 200
    _unlink_all_athletes(session)

    first = backfill_competitor_athletes(session)
    second = backfill_competitor_athletes(session)

    assert (first.linked_count, second.linked_count) == (2, 0)
    assert session.scalars(select(Athlete.user_id).order_by(Athlete.id)).all() == [user_id, None]


def test_reports_a_second_competitor_of_the_same_athlete(setup):
    session = setup[2]
    tournament_id, staff = _create_staff_client(setup)
    user_id = uuid4()
    registration, entry = _import_registration(setup, staff, tournament_id, user_id, 0)
    _unlink_all_athletes(session)
    registration.registration_status = entry.status = "cancelled"
    session.flush()
    _import_registration(setup, staff, tournament_id, user_id, 1)

    report = backfill_competitor_athletes(session)

    unlinked = session.scalars(select(Competitor.id).where(Competitor.athlete_id.is_(None))).all()
    assert (report.linked_count, report.skipped_competitor_ids) == (0, unlinked)
    assert len(unlinked) == 1
