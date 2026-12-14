"""Assemble tournament routes by the access each endpoint requires."""

from fastapi import APIRouter

from . import anonymous, authenticated, conduction_staff, staff

router = APIRouter(tags=["tournaments"])
for access_router in (staff.router, conduction_staff.router, authenticated.router, anonymous.router):
    router.include_router(access_router)
