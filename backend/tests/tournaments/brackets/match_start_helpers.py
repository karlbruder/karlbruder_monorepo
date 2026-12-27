from datetime import UTC, datetime

from sqlalchemy import update

from app.tournaments.models import Match
from tests.tournaments.brackets.competition_requests import send_change


def start_all_matches(session):
    session.execute(update(Match).values(started_at=datetime.now(UTC)))
    session.commit()


def start_matches(session, match_ids):
    session.execute(
        update(Match).where(Match.id.in_(match_ids)).values(started_at=datetime.now(UTC))
    )
    session.commit()


def start_match_through_action(client, path, headers, revision, match_id, phase="qualification", round_number=1):
    response = send_change(client, path, headers=headers, json={
        "action": "start_match",
        "revision": revision,
        "phase": phase,
        "round_number": round_number,
        "match_id": match_id,
    })
    assert response.status_code == 200, response.text
    return response.json()
