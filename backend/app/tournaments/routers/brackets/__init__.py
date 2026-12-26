"""Assemble tournament bracket routes."""

from fastapi import APIRouter

from . import anonymous, staff

router = APIRouter()
router.include_router(anonymous.router)
router.include_router(staff.router)
