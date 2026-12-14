"""Staff access to tournament sporting configuration and explicit start."""

import json
import re
from typing import Annotated

from fastapi import APIRouter, Body, Depends, Header, HTTPException, Response
from pydantic import ValidationError
from sqlalchemy.orm import Session

from app.auth.dependencies import require_admin
from app.auth.models import User
from app.core.db.session import get_session
from app.tournaments.conduction_schemas import ConductionRead
from app.tournaments.services import tournament_conduction

router = APIRouter(prefix="/api/staff/tournaments/{tournament_id}/conduction")


def _mutation_headers(if_match: str | None, idempotency_key: str | None) -> tuple[int, str]:
    if if_match is None or not re.fullmatch(r'"(?:0|[1-9][0-9]{0,9})"', if_match):
        raise HTTPException(status_code=400, detail="If-Match must be a quoted nonnegative revision")
    if int(if_match[1:-1]) > 2147483647:
        raise HTTPException(status_code=400, detail="If-Match revision is out of range")
    if idempotency_key is None or not idempotency_key.strip() or len(idempotency_key) > 200:
        raise HTTPException(status_code=400, detail="Idempotency-Key must contain 1 to 200 characters")
    return int(if_match[1:-1]), idempotency_key


def _result(response: Response, result: dict) -> dict:
    response.headers["ETag"] = f'"{result["revision"]}"'
    return result


def _invalid_configuration(error: ValidationError) -> HTTPException:
    return HTTPException(status_code=422, detail={
        "code": "invalid_configuration",
        "errors": error.errors(include_url=False, include_context=False, include_input=False),
    })


@router.get("", response_model=ConductionRead)
def read_conduction(tournament_id: int, response: Response,
                    admin: Annotated[User, Depends(require_admin)],
                    session: Annotated[Session, Depends(get_session)]):
    return _result(response, tournament_conduction.read_conduction(session, admin, tournament_id))


@router.put("/configuration", response_model=ConductionRead)
def replace_configuration(tournament_id: int, response: Response,
                          admin: Annotated[User, Depends(require_admin)],
                          session: Annotated[Session, Depends(get_session)],
                          configuration: Annotated[dict, Body()],
                          if_match: Annotated[str | None, Header()] = None,
                          idempotency_key: Annotated[str | None, Header()] = None):
    revision, key = _mutation_headers(if_match, idempotency_key)
    try:
        json.dumps(configuration, allow_nan=False)
    except ValueError as error:
        raise HTTPException(status_code=422, detail={"code": "invalid_configuration", "errors": []}) from error
    try:
        result = tournament_conduction.replace_conduction_configuration(
            session, admin, tournament_id, configuration, expected_revision=revision, idempotency_key=key
        )
    except ValidationError as error:
        raise _invalid_configuration(error) from error
    return _result(response, result)


@router.post("/start", response_model=ConductionRead)
def start_conduction(tournament_id: int, response: Response,
                     admin: Annotated[User, Depends(require_admin)],
                     session: Annotated[Session, Depends(get_session)],
                     if_match: Annotated[str | None, Header()] = None,
                     idempotency_key: Annotated[str | None, Header()] = None):
    revision, key = _mutation_headers(if_match, idempotency_key)
    try:
        result = tournament_conduction.start_conduction(
            session, admin, tournament_id, expected_revision=revision, idempotency_key=key
        )
    except ValidationError as error:
        raise _invalid_configuration(error) from error
    return _result(response, result)
