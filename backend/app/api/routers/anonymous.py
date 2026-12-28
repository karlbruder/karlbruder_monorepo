"""Release metadata endpoint."""

from fastapi import APIRouter

from config import settings

router = APIRouter(prefix="/api")


@router.get("/metadata")
def read_api_metadata():
    return {"git_sha": settings.GIT_SHA, "released_at": settings.RELEASED_AT}
