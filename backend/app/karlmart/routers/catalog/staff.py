"""Shared catalog resources for guild staff."""

from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.auth.dependencies import require_admin
from app.auth.models import User
from app.core.db.session import get_session
from app.karlmart.catalog.schemas import PriceHistoryRead, PriceInput, ProductDetails, ProductDraft, ProductRead
from app.karlmart.catalog import services

router = APIRouter(prefix="/api/staff/products", tags=["catalog"])


@router.get("", response_model=list[ProductRead])
def list_staff_catalog_products(admin: Annotated[User, Depends(require_admin)], session: Annotated[Session, Depends(get_session)]) -> list[ProductRead]:
    return services.list_catalog_products(session, admin)


@router.post("", response_model=ProductRead, status_code=201)
def create_staff_catalog_product(payload: ProductDraft, admin: Annotated[User, Depends(require_admin)], session: Annotated[Session, Depends(get_session)]) -> ProductRead:
    return services.create_catalog_product(session, admin, payload)


@router.get("/{product_id}/prices", response_model=list[PriceHistoryRead])
def list_staff_product_price_history(product_id: int, admin: Annotated[User, Depends(require_admin)], session: Annotated[Session, Depends(get_session)]) -> list[PriceHistoryRead]:
    return services.list_product_price_history(session, admin, product_id)


@router.patch("/{product_id}", response_model=ProductRead)
def update_staff_product_details(product_id: int, payload: ProductDetails, admin: Annotated[User, Depends(require_admin)], session: Annotated[Session, Depends(get_session)]) -> ProductRead:
    return services.update_catalog_product(session, admin, product_id, details=payload)


@router.post("/{product_id}/prices", response_model=ProductRead, status_code=201)
def add_staff_product_price(product_id: int, payload: PriceInput, admin: Annotated[User, Depends(require_admin)], session: Annotated[Session, Depends(get_session)]) -> ProductRead:
    return services.update_catalog_product(session, admin, product_id, amount=payload.amount)


@router.post("/{product_id}/deactivate", response_model=ProductRead)
def deactivate_staff_catalog_product(product_id: int, admin: Annotated[User, Depends(require_admin)], session: Annotated[Session, Depends(get_session)]) -> ProductRead:
    return services.update_catalog_product(session, admin, product_id, deactivate=True)


@router.post("/{product_id}/reactivate", response_model=ProductRead)
def reactivate_staff_catalog_product(product_id: int, admin: Annotated[User, Depends(require_admin)], session: Annotated[Session, Depends(get_session)]) -> ProductRead:
    return services.reactivate_catalog_product(session, admin, product_id)
