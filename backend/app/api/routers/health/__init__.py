"""Assemble health routes."""

from fastapi import APIRouter

from . import anonymous

router = APIRouter()
router.include_router(anonymous.router)
