"""Assemble tournament routes by API area."""

from fastapi import APIRouter

from . import anonymous, brackets, configuration, offerings, payments, registrations

router = APIRouter(tags=["tournaments"])
# Configuration comes after the other areas. Its GET /{tournament_id} would otherwise
# capture fixed paths such as /refunds and /products.
for area in (registrations, payments, offerings, configuration, anonymous, brackets):
    router.include_router(area.router)
