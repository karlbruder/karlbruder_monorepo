"""Assemble tournament routes by the access each endpoint requires."""

from fastapi import APIRouter

from . import anonymous, authenticated, staff
from . import brackets, penalties

router = APIRouter(tags=["tournaments"])
for access_router in (staff.router, authenticated.router, anonymous.router):
    router.include_router(access_router)

router.include_router(brackets.router)
router.include_router(penalties.router)
