"""Round inputs."""

from pydantic import Field

from app.tournaments.brackets.schemas.revisions import RevisionedWrite


class PairingsWrite(RevisionedWrite):
    pairs: list[tuple[int, int]] = Field(default_factory=list)
    bye: int | None = None
    allow_rematches: bool = Field(default=False, strict=True)


class RoundPublication(RevisionedWrite):
    publication_authorized: bool = False
