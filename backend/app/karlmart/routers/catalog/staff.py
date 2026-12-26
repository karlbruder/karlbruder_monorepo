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
def list_products(admin: Annotated[User, Depends(require_admin)], session: Annotated[Session, Depends(get_session)]):
    return services.list_products(session, admin)


@router.post("", response_model=ProductRead, status_code=201)
def create_product(payload: ProductDraft, admin: Annotated[User, Depends(require_admin)], session: Annotated[Session, Depends(get_session)]):
    return services.create_catalog_product(session, admin, payload)


@router.get("/{product_id}/prices", response_model=list[PriceHistoryRead])
def list_price_history(product_id: int, admin: Annotated[User, Depends(require_admin)], session: Annotated[Session, Depends(get_session)]):
    return services.list_price_history(session, admin, product_id)


@router.patch("/{product_id}", response_model=ProductRead)
def edit_product(product_id: int, payload: ProductDetails, admin: Annotated[User, Depends(require_admin)], session: Annotated[Session, Depends(get_session)]):
    return services.change_product(session, admin, product_id, details=payload)


@router.post("/{product_id}/prices", response_model=ProductRead, status_code=201)
def add_price(product_id: int, payload: PriceInput, admin: Annotated[User, Depends(require_admin)], session: Annotated[Session, Depends(get_session)]):
    return services.change_product(session, admin, product_id, amount=payload.amount)


@router.post("/{product_id}/deactivate", response_model=ProductRead)
def deactivate_product(product_id: int, admin: Annotated[User, Depends(require_admin)], session: Annotated[Session, Depends(get_session)]):
    return services.change_product(session, admin, product_id, deactivate=True)


@router.post("/{product_id}/reactivate", response_model=ProductRead)
def reactivate_product(product_id: int, admin: Annotated[User, Depends(require_admin)], session: Annotated[Session, Depends(get_session)]):
    return services.reactivate_product(session, admin, product_id)
