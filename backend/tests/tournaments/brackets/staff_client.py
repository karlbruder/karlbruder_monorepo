"""Call the staff competition routes from multi-step tests.

Each route method sends one request and returns that route's own response.
"""

from dataclasses import dataclass, replace
from datetime import UTC, datetime

from fastapi.testclient import TestClient
from sqlalchemy import update

from app.tournaments.models import Match


def ok(response):
    """The body of a request that must succeed."""
    assert response.status_code == 200, response.text
    return response.json()


def start_all_matches(session):
    """Mark every match as started without going through the start route."""
    session.execute(update(Match).values(started_at=datetime.now(UTC)))
    session.commit()


def start_matches(session, match_ids):
    session.execute(
        update(Match).where(Match.id.in_(match_ids)).values(started_at=datetime.now(UTC))
    )
    session.commit()


@dataclass(frozen=True)
class StaffClient:
    """One discipline's staff routes, called as one user.

    `path` is the staff bracket URL, such as `/api/staff/tournaments/1/brackets/longsword`.
    """

    client: TestClient
    path: str
    headers: dict | None

    def as_user(self, headers):
        return replace(self, headers=headers)

    def read_bracket(self):
        return ok(self.client.get(self.path, headers=self.headers))

    def round_id(self, phase="qualification", number=1):
        rounds = self.read_bracket()["state"][phase]
        return next(item["id"] for item in rounds if item["number"] == number)

    def add_competitor(self, revision, **fields):
        return self._send("POST", f"{self.path}/competitors", revision, fields)

    def add_competitor_batch(self, revision, **fields):
        return self._send("POST", f"{self.path}/competitors/batch", revision, fields)

    def import_registrations(self, revision, **fields):
        return self._send("POST", f"{self.path}/competitors/import-registrations", revision, fields)

    def update_competitor(self, competitor_id, revision, **fields):
        return self._send("PATCH", f"{self._tournament}/competitors/{competitor_id}", revision, fields)

    def set_round_count(self, revision, **fields):
        return self._send("PATCH", self.path, revision, fields)

    def generate_round(self, revision, **fields):
        return self._send("POST", f"{self.path}/qualification-rounds", revision, fields)

    def finish_qualification(self, revision, **fields):
        return self._send("POST", f"{self.path}/finish-qualification", revision, fields)

    def generate_finals(self, revision, **fields):
        return self._send("POST", f"{self.path}/finals", revision, fields)

    def generate_tie_breaks(self, revision, **fields):
        return self._send("POST", f"{self.path}/tie-breaks", revision, fields)

    def resolve_tie_break(self, tie_break_id, revision, **fields):
        url = f"{self._tournament}/tie-breaks/{tie_break_id}/resolve"
        return self._send("POST", url, revision, fields)

    def publish_results(self, revision, **fields):
        return self._send("POST", f"{self.path}/publish-results", revision, fields)

    def invalidate_phase(self, phase, revision):
        return self._send("POST", f"{self.path}/phases/{phase}/invalidate", revision, {})

    def edit_pairings(self, round_id, revision, **fields):
        return self._send("POST", f"{self._tournament}/rounds/{round_id}/edit-pairings", revision, fields)

    def publish_round(self, round_id, revision, **fields):
        return self._send("POST", f"{self._tournament}/rounds/{round_id}/publish", revision, fields)

    def close_round(self, round_id, revision):
        return self._send("POST", f"{self._tournament}/rounds/{round_id}/close", revision, {})

    def start_match(self, match_id, revision):
        return self._send("POST", f"{self._tournament}/matches/{match_id}/start", revision, {})

    def restart_match(self, match_id, revision):
        return self._send("POST", f"{self._tournament}/matches/{match_id}/restart", revision, {})

    def reopen_match(self, match_id, revision):
        return self._send("POST", f"{self._tournament}/matches/{match_id}/reopen", revision, {})

    def record_result(self, match_id, revision, **fields):
        return self._send("POST", f"{self._tournament}/matches/{match_id}/record-result", revision, fields)

    def update_video(self, match_id, revision, **fields):
        return self._send("PATCH", f"{self._tournament}/matches/{match_id}", revision, fields)

    def add_match_penalty(self, match_id, revision, **fields):
        url = f"{self._tournament}/matches/{match_id}/penalties"
        return self._send("POST", url, revision, fields)

    def add_outside_penalty(self, revision, **fields):
        return self._send("POST", f"{self.path}/penalties", revision, fields)

    def edit_penalty(self, penalty_id, revision, **fields):
        return self._send("PATCH", f"{self._tournament}/penalties/{penalty_id}", revision, fields)

    def delete_penalty(self, penalty_id, revision):
        return self._send("DELETE", f"{self._tournament}/penalties/{penalty_id}", revision, {})

    def add_athletes(self, count, revision=0):
        """Add numbered athletes and return the bracket's new revision."""
        for index in range(count):
            added = self.add_competitor(revision, name=f"Athlete {index}", club=f"Club {index}")
            revision = ok(added)["revision"]
        return revision

    def draw_round(self, revision, seed):
        """Draw a qualification round, allowing rematches only when the draw needs them."""
        drawn = self.generate_round(revision, pairing_seed=seed)
        detail = drawn.json().get("detail") if drawn.status_code == 409 else None
        if isinstance(detail, dict) and detail.get("code") == "PAIRING_AUTHORIZATION_REQUIRED":
            drawn = self.generate_round(revision, pairing_seed=seed, allow_rematches=True)
        return ok(drawn)

    @property
    def _tournament(self):
        return self.path.rsplit("/brackets/", 1)[0]

    def _send(self, method, url, revision, fields):
        body = {"revision": revision, **fields}
        return self.client.request(method, url, headers=self.headers, json=body)
