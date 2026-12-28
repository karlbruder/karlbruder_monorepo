"""Schema for the Swiss pairing audit stored as JSON on a qualification round."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator


PairingMethod = Literal[
    "blossom_optimal",
    "horizon_optimal",
    "viable_incumbent",
    "manual",
    "manual_exception",
    "blossom_exception",
]
PairingVertex = int | Literal["__bye__"]


class PairingRound(BaseModel):
    model_config = ConfigDict(extra="forbid")

    pairs: list[tuple[int, int]]
    bye: int | None


class PairingInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    active_ids: list[int]
    deficits: dict[int, int]
    byes: dict[int, int]
    remaining: int
    previous: list[tuple[tuple[int, int], int]]
    edge_costs: list[tuple[tuple[PairingVertex, PairingVertex], list[int]]]
    club_conflicts: list[tuple[int, int]]

    @field_validator("deficits", "byes", mode="before")
    @classmethod
    def coerce_competitor_keys(cls, value):
        if not isinstance(value, dict):
            return value
        return {int(competitor_id): count for competitor_id, count in value.items()}


class PairingEdit(BaseModel):
    model_config = ConfigDict(extra="forbid")

    actor: str
    at: str
    before: PairingRound
    after: PairingRound
    method: PairingMethod
    authorized_by: str | None
    strict_future: bool
    certificate: list[PairingRound]


class LegacyPairingOriginal(BaseModel):
    model_config = ConfigDict(extra="forbid")

    generated: PairingRound
    method: Literal["legacy"]


class PairingAudit(BaseModel):
    model_config = ConfigDict(extra="forbid")

    algorithm: str
    networkx_version: str
    scipy_version: str
    seed: str = Field(min_length=1, max_length=128)
    method: PairingMethod
    strict_future: bool
    rematches: int = Field(ge=0)
    authorized_by: str | None
    objective_criteria: list[str]
    objective: list[int]
    weights: list[str]
    input: PairingInput
    generated: PairingRound
    created_at: str
    created_by: str | None
    certificate: list[PairingRound]
    original: "PairingAudit | LegacyPairingOriginal | None" = None
    edits: list[PairingEdit] | None = None


PairingAudit.model_rebuild()


def _rename_legacy_conflict_key(payload: object) -> object:
    """Accept the earlier school_conflicts key when reading a stored audit."""
    if not isinstance(payload, dict):
        return payload
    normalized = dict(payload)
    pairing_input = normalized.get("input")
    if isinstance(pairing_input, dict) and "school_conflicts" in pairing_input:
        pairing_input = dict(pairing_input)
        if "club_conflicts" not in pairing_input:
            pairing_input["club_conflicts"] = pairing_input.pop("school_conflicts")
        else:
            pairing_input.pop("school_conflicts", None)
        normalized["input"] = pairing_input
    original = normalized.get("original")
    if isinstance(original, dict) and "input" in original:
        normalized["original"] = _rename_legacy_conflict_key(original)
    return normalized


def validate_pairing_audit(payload: object) -> dict[str, object]:
    """Reject a pairing document that does not match the stored audit schema."""
    dumped = PairingAudit.model_validate(_rename_legacy_conflict_key(payload)).model_dump(mode="json")
    if dumped.get("original") is None:
        dumped.pop("original", None)
    if dumped.get("edits") is None:
        dumped.pop("edits", None)
    return dumped
