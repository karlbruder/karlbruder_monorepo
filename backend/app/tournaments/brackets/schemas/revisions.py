"""Base contracts for writes checked against the bracket revision."""

from pydantic import BaseModel, ConfigDict, Field


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class RevisionedWrite(StrictModel):
    revision: int = Field(ge=0)
