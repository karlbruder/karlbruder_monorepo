"""Shape of the database health reports."""

from typing import TypedDict


class DatabaseHealthRecord(TypedDict, total=False):
    """``database`` or ``auth`` is present, matching the checked connection."""

    status: str
    database: str
    auth: str
    database_url: str
    result: int
    schema: dict[str, bool]


class ReleaseMetadataRecord(TypedDict):
    git_sha: str
    released_at: str
