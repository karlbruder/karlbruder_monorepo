"""Match result and video inputs."""

from typing import Literal

from pydantic import AwareDatetime, Field

from app.tournaments.brackets.schemas.revisions import RevisionedWrite, StrictModel


class MatchExchangeInput(StrictModel):
    side: Literal["a", "b", "none"]
    kind: Literal["limbs", "torso", "head", "control", "none", "inconclusive", "double", "afterblow", "ringout"]
    occurred_at: AwareDatetime | None = None


class MatchResultWrite(RevisionedWrite):
    """The whole score record. Omitted fields are cleared."""

    exchanges: list[MatchExchangeInput] = Field(default_factory=list)
    outcome: Literal[
        "normal",
        "a_absent",
        "b_absent",
        "both_absent",
        "a_walkover",
        "b_walkover",
    ] = "normal"
    confirmed: bool = False
    video: str = Field(default="", max_length=1000)
    publication_authorized: bool = False


class MatchVideoWrite(RevisionedWrite):
    video: str = Field(max_length=1000)
    publication_authorized: bool = False
