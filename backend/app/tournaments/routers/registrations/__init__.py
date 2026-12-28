"""Assemble tournament registration routes."""

from fastapi import APIRouter

from . import authenticated, staff

router = APIRouter()
router.include_router(staff.router)
router.include_router(authenticated.router)
