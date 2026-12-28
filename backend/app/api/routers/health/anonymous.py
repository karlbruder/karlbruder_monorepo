"""API liveness and database health endpoints."""

import logging

from fastapi import APIRouter, Response, status
from fastapi.responses import JSONResponse

from app.api.health.services import check_auth_database_connection, check_domain_database_connection
from config import settings
from app.api.health.schemas import DatabaseHealthRecord

logger = logging.getLogger(__name__)
router = APIRouter()


@router.get(settings.HEALTH_CHECK_PATH)
def read_api_liveness() -> Response:
    return Response(status_code=status.HTTP_200_OK)


@router.get(settings.HEALTH_DB_CHECK_PATH, response_model=None)
def read_domain_database_health() -> DatabaseHealthRecord | JSONResponse:
    try:
        return check_domain_database_connection()
    except Exception:
        # Diagnostic failures retain their existing 503 contract, regardless of cause.
        logger.exception("Domain database connectivity check failed")
        return JSONResponse(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            content={"status": "error", "database": "disconnected"},
        )


@router.get(settings.HEALTH_AUTH_CHECK_PATH, response_model=None)
def read_auth_database_health() -> DatabaseHealthRecord | JSONResponse:
    try:
        return check_auth_database_connection()
    except Exception:
        # Diagnostic failures retain their existing 503 contract, regardless of cause.
        logger.exception("Supabase Auth database connectivity check failed")
        return JSONResponse(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            content={"status": "error", "auth": "disconnected"},
        )
