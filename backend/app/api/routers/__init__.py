"""Assemble API and domain routes."""

from fastapi import APIRouter

from app.auth.routers.authenticated import router as auth_router
from app.auth.routers.staff import router as staff_auth_router
from app.karlmart.routers import router as karlmart_router
from app.messaging.routers import router as messaging_router
from app.tournaments.routers import router as tournaments_router

from . import anonymous, health

router = APIRouter()
router.include_router(auth_router)
router.include_router(staff_auth_router)
router.include_router(karlmart_router)
router.include_router(tournaments_router)
router.include_router(messaging_router)
router.include_router(health.router)
router.include_router(anonymous.router)
