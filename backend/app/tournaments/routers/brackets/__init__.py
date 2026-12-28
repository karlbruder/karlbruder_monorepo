"""Assemble tournament bracket routes."""

from fastapi import APIRouter

from . import anonymous, competitors, matches, penalties, rounds, staff

router = APIRouter()
for child in (anonymous, staff, competitors, rounds, matches, penalties):
    router.include_router(child.router)
