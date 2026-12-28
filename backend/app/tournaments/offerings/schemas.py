from __future__ import annotations

from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field

from app.karlmart.catalog.schemas import ProductDraft
from app.tournaments.configuration.schemas.bracket_settings import BracketSettings, DisciplineSlug
from typing import TypedDict


class OfferingProductDraft(ProductDraft):
    disciplines: list[DisciplineSlug] = Field(default_factory=list)
    max_disciplines_per_registration: int = Field(default=1, ge=1)
    consumes_capacity: bool = True


class OfferingInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    existing_product_ids: list[int] = Field(default_factory=list)
    new_products: list[OfferingProductDraft] = Field(default_factory=list)


class LinkedTournamentRead(BaseModel):
    id: int
    name: str
    offering_id: int
    consumes_capacity: bool
    capacity_editable: bool
    bracket_settings: BracketSettings | None = None


class StaffProductRead(BaseModel):
    id: int
    name: str
    description: str
    is_active: bool
    price_id: int | None
    amount: Decimal | None
    currency: str | None
    tournaments: list[LinkedTournamentRead]


class TournamentProductRead(BaseModel):
    capacity_full: bool = False
    consumes_capacity: bool = True
    id: int
    product_id: int
    name: str
    description: str
    price_id: int | None
    amount: Decimal | None
    currency: str | None


class OfferingCapacityUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    consumes_capacity: bool


class OfferingCapacityRead(BaseModel):
    id: int
    consumes_capacity: bool


class OfferingCapacityRecord(TypedDict):
    id: int
    consumes_capacity: bool
