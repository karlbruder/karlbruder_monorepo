"""API exception mappings leave unexpected failures to the framework."""

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import BaseModel

from app.api.exception_handlers import register_api_exception_handlers
from app.tournaments.exceptions import TournamentFinishedError


def test_finished_tournament_conflict_exposes_stable_code_and_detail():
    app = FastAPI()
    register_api_exception_handlers(app)

    @app.get("/finished")
    def finished():
        raise TournamentFinishedError("Tournament is finished and cannot be edited")

    response = TestClient(app).get("/finished")

    assert response.status_code == 409
    assert response.json() == {
        "detail": "Tournament is finished and cannot be edited",
        "code": "TOURNAMENT_FINISHED",
    }


def test_unexpected_failures_remain_server_errors_without_exposing_details():
    app = FastAPI()
    register_api_exception_handlers(app)

    @app.get("/unexpected-failure")
    def unexpected_failure():
        raise RuntimeError("private implementation details")

    response = TestClient(app, raise_server_exceptions=False).get("/unexpected-failure")

    assert response.status_code == 500
    assert response.text == "Internal Server Error"


@pytest.mark.parametrize(
    "content,status",
    [("{broken", 400), ('{"count": "many"}', 422)],
)
def test_unreadable_body_is_400_and_wrong_content_is_422(content, status):
    app = FastAPI()
    register_api_exception_handlers(app)

    class Payload(BaseModel):
        count: int

    @app.post("/count")
    def read_count(payload: Payload):
        return payload

    response = TestClient(app).post(
        "/count", content=content, headers={"Content-Type": "application/json"}
    )

    assert response.status_code == status
    assert response.json()["detail"]
