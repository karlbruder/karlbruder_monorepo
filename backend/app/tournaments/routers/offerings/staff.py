"""Tournament product routes requiring guild staff."""

from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.auth.dependencies import require_admin
from app.auth.models import User
from app.core.db.session import get_session
from app.tournaments.offerings.services import tournament_products
from app.tournaments.offerings.schemas import (
    OfferingCapacityRead,
    OfferingCapacityUpdate,
    OfferingInput,
    StaffProductRead,
)
from app.tournaments.offerings.schemas import OfferingCapacityRecord

router = APIRouter(prefix="/api/staff/tournaments")


@router.get("/products", response_model=list[StaffProductRead])
def list_staff_products_with_tournaments(admin: Annotated[User, Depends(require_admin)], session: Annotated[Session, Depends(get_session)]) -> list[StaffProductRead]:
    return tournament_products.list_staff_tournament_products(session, admin)


@router.get("/{tournament_id}/products", response_model=list[StaffProductRead])
def list_staff_tournament_offerings(tournament_id: int, admin: Annotated[User, Depends(require_admin)], session: Annotated[Session, Depends(get_session)]) -> list[StaffProductRead]:
    return tournament_products.list_staff_tournament_products(session, admin, tournament_id)


@router.post("/{tournament_id}/products", response_model=list[StaffProductRead])
def add_staff_tournament_offerings(tournament_id: int, payload: OfferingInput, admin: Annotated[User, Depends(require_admin)], session: Annotated[Session, Depends(get_session)]) -> list[StaffProductRead]:
    return tournament_products.attach_tournament_products(session, admin, tournament_id, payload)


@router.patch("/{tournament_id}/products/{offering_id}/capacity", response_model=OfferingCapacityRead)
def update_offering_capacity(tournament_id: int, offering_id: int, payload: OfferingCapacityUpdate, admin: Annotated[User, Depends(require_admin)], session: Annotated[Session, Depends(get_session)]) -> OfferingCapacityRecord:
    return tournament_products.update_offering_capacity(session, admin, tournament_id, offering_id, payload.consumes_capacity)
