"""Assemble health, metadata, and domain routes without owning business rules."""

from fastapi import APIRouter

from app.api.health.router import router as health_router
from app.auth.routers.authenticated import router as auth_router
from app.auth.routers.staff import router as staff_auth_router
from app.tournaments.routers import router as tournaments_router
from app.karlmart.catalog.routers.staff import router as staff_catalog_router
from app.messaging.routers import router as messaging_router
from config import settings

router = APIRouter()
router.include_router(auth_router)
router.include_router(staff_auth_router)
router.include_router(staff_catalog_router)
router.include_router(tournaments_router)
router.include_router(messaging_router)
router.include_router(health_router)


@router.get("/api/metadata")
def metadata():
    return {"git_sha": settings.GIT_SHA, "released_at": settings.RELEASED_AT}
