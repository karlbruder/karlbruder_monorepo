"""Shapes used while choosing Swiss pairings."""

from typing import TypedDict

from app.tournaments.brackets.schemas.state import CompetitorId

# Two vertices in pairing order. One may be the bye sentinel.
PairingEdge = tuple[CompetitorId, CompetitorId]
# Lexicographic criteria, most important first.
PairingCost = tuple[int, ...]
PairingCosts = dict[PairingEdge, PairingCost]
# One list of edges per remaining round.
PairingPlan = list[list[PairingEdge]]


class PairingContext(TypedDict):
    ids: list[CompetitorId]
    vertices: list[CompetitorId]
    deficits: dict[CompetitorId, int]
    byes: dict[CompetitorId, int]
    previous: dict[PairingEdge, int]
    costs: PairingCosts
    remaining: int
    seed: str
    first: bool
    club_conflicts: set[PairingEdge]
