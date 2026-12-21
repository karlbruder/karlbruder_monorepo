"""Assemble tournament routes by the access each endpoint requires."""

from fastapi import APIRouter

from . import anonymous, authenticated, public_documents, staff

router = APIRouter(tags=["tournaments"])
for access_router in (staff.router, authenticated.router, anonymous.router, public_documents.router):
    router.include_router(access_router)
