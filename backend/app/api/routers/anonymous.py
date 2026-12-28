"""Release metadata endpoint."""

from fastapi import APIRouter

from config import settings
from app.api.health.schemas import ReleaseMetadataRecord

router = APIRouter(prefix="/api")


@router.get("/metadata", response_model=None)
def read_api_metadata() -> ReleaseMetadataRecord:
    return {"git_sha": settings.GIT_SHA, "released_at": settings.RELEASED_AT}
