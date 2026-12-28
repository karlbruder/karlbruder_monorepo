"""Operate one match and return its details."""

from collections.abc import Callable
from datetime import datetime, timezone
from urllib.parse import urlparse

from app.core.db.bulk import bulk_delete_objects
from sqlalchemy.orm import Session

from app.tournaments.exceptions import RegistrationResourceNotFoundError
from app.tournaments.brackets.exceptions import fail_input
from app.auth.models import User
from app.tournaments.brackets.exceptions import fail
from app.tournaments.brackets.models import Penalty
from app.tournaments.brackets.schemas.matches import MatchResultWrite, MatchVideoWrite
from app.tournaments.brackets.schemas.revisions import RevisionedWrite
from app.tournaments.brackets.services.changes import BracketChange, apply_bracket_change
from app.tournaments.brackets.services.matches import scoring as match_scoring
from app.tournaments.brackets.services.matches.details import load_visible_match_context, read_match_details
from app.tournaments.brackets.services.matches.walkovers import apply_published_walkovers
from app.tournaments.brackets.services.phases import tie_break_sets
from app.tournaments.brackets.services.publication import clear_published_results
from app.tournaments.brackets.services.roster.eligibility import find_disqualified_competitor_ids
from app.tournaments.brackets.services.rounds import find_round_in_state, require_prior_rounds_closed
from app.tournaments.brackets.schemas.views import MatchDetails
from app.tournaments.brackets.schemas.state import MatchState, PhaseName, RoundState
from typing import Literal


def validate_video_url(value: str) -> str:
    value = value.strip()
    if not value:
        return ""
    parsed = urlparse(value)
    if parsed.scheme != "https" or parsed.netloc.lower() not in {
        "youtube.com",
        "www.youtube.com",
        "m.youtube.com",
        "youtu.be",
    }:
        fail_input("Enter an HTTPS YouTube link.")
    return value


def _apply_match_change(
    session: Session,
    tournament_id: int,
    match_id: int,
    admin: User,
    revision: int,
    apply: Callable[[BracketChange, PhaseName, RoundState, MatchState], None],
) -> MatchDetails:
    _, (discipline, phase, number) = load_visible_match_context(session, tournament_id, match_id, admin, staff=True)

    def apply_change_to_match(change: BracketChange) -> None:
        round_data = find_round_in_state(change.state, phase, number)
        match = next((item for item in round_data["matches"] if item["id"] == match_id), None)
        if not match:
            raise RegistrationResourceNotFoundError("Match not found.")
        apply(change, phase, round_data, match)

    apply_bracket_change(
        session, tournament_id, discipline, admin, revision, apply_change_to_match, correction=True
    )
    return read_match_details(session, tournament_id, match_id, admin, staff=True)


def _require_open_round(round_data: RoundState) -> None:
    if not round_data["published"] or round_data["closed"]:
        fail("The round must be published and open.")


def start_match(
    session: Session,
    tournament_id: int,
    match_id: int,
    payload: RevisionedWrite,
    admin: User,
) -> MatchDetails:
    def apply_match_start(
        change: BracketChange,
        phase: PhaseName,
        round_data: RoundState,
        match: MatchState,
    ) -> None:
        require_prior_rounds_closed(change.state, phase, round_data["number"])
        _require_open_round(round_data)
        if match["confirmed"]:
            fail("The result is confirmed. Scores and exchanges are locked.")
        if match.get("finished_at") is not None:
            fail("This match has already finished.")
        if match.get("started_at") is None:
            match["started_at"] = datetime.now(timezone.utc)

    return _apply_match_change(session, tournament_id, match_id, admin, payload.revision, apply_match_start)


def save_match_result(
    session: Session,
    tournament_id: int,
    match_id: int,
    payload: MatchResultWrite,
    admin: User,
) -> MatchDetails:
    def apply_match_result(
        change: BracketChange,
        phase: PhaseName,
        round_data: RoundState,
        match: MatchState,
    ) -> None:
        state = change.state
        require_prior_rounds_closed(state, phase, round_data["number"])
        if match["confirmed"]:
            fail("The result is confirmed. Scores and exchanges are locked.")
        _require_open_round(round_data)
        scores_or_confirms = bool(payload.exchanges) or (payload.outcome == "normal" and payload.confirmed)
        has_clock = match.get("started_at") is not None or bool(match["exchanges"])
        if scores_or_confirms and not has_clock:
            fail("Start the match before scoring it.")
        if payload.video and not payload.publication_authorized and payload.video != match["video"]:
            fail_input("Confirm authorization to publish the video.")
        scored = payload.model_dump(include={"exchanges", "confirmed"})
        match_scoring.score_match_exchanges(
            {
                **state,
                "points": round_data.get("points") or change.option["points"],
                "max_exchanges_per_match": round_data["max_exchanges_per_match"],
                "control_points": round_data["control_points"],
                "deciding_match": phase in ("final_ties", "tag_ties"),
            },
            match,
            {
                "exchanges": scored["exchanges"],
                "confirmed": scored["confirmed"],
                "outcome": payload.outcome,
                "video": validate_video_url(payload.video),
            },
        )
        if match["confirmed"] and match.get("finished_at") is None:
            match["finished_at"] = datetime.now(timezone.utc)
        if state.get("completed") and phase != "tag_ties":
            clear_published_results(state)

    return _apply_match_change(session, tournament_id, match_id, admin, payload.revision, apply_match_result)


def save_match_video(
    session: Session,
    tournament_id: int,
    match_id: int,
    payload: MatchVideoWrite,
    admin: User,
) -> MatchDetails:
    def apply_match_video(
        change: BracketChange,
        phase: PhaseName,
        round_data: RoundState,
        match: MatchState,
    ) -> None:
        if payload.video and not payload.publication_authorized:
            fail_input("Confirm authorization to publish the video.")
        match["video"] = validate_video_url(payload.video)

    return _apply_match_change(session, tournament_id, match_id, admin, payload.revision, apply_match_video)


def reopen_match(
    session: Session,
    tournament_id: int,
    match_id: int,
    payload: RevisionedWrite,
    admin: User,
) -> MatchDetails:
    def apply_match_reopening(
        change: BracketChange,
        phase: PhaseName,
        round_data: RoundState,
        match: MatchState,
    ) -> None:
        state = change.state
        if not match["confirmed"]:
            fail("Only a confirmed match can be reopened.")
        tie_break_sets.invalidate_manual_tie_orders(session, state, phase, [match["a"], match["b"]], match["id"])
        sides: dict[str, Literal["a", "b"]] = {"a_walkover": "a", "b_walkover": "b"}
        walkover_side = sides.get(match["outcome"])
        if walkover_side and match[walkover_side] not in find_disqualified_competitor_ids(state):
            match["outcome"] = "normal"
        match["confirmed"] = False
        round_data["closed"] = False
        if phase != "tag_ties":
            clear_published_results(state)

    return _apply_match_change(session, tournament_id, match_id, admin, payload.revision, apply_match_reopening)


def restart_match(
    session: Session,
    tournament_id: int,
    match_id: int,
    payload: RevisionedWrite,
    admin: User,
) -> MatchDetails:
    """Clear one fight's exchanges, cards and times. Other matches keep their cards."""

    def apply_match_restart(
        change: BracketChange,
        phase: PhaseName,
        round_data: RoundState,
        match: MatchState,
    ) -> None:
        state = change.state
        require_prior_rounds_closed(state, phase, round_data["number"])
        _require_open_round(round_data)
        if match["confirmed"]:
            fail("The result is confirmed. Reopen the match before restarting it.")
        bulk_delete_objects(session, Penalty, Penalty.match_id == match["id"])
        session.flush()
        state["penalties"] = [
            penalty for penalty in state.get("penalties") or [] if penalty.get("match_id") != match["id"]
        ]
        match.update(
            {
                "exchanges": [],
                "score_a": 0,
                "score_b": 0,
                "first_blood": None,
                "outcome": "normal",
                "started_at": None,
                "finished_at": None,
            }
        )
        apply_published_walkovers(state)

    return _apply_match_change(session, tournament_id, match_id, admin, payload.revision, apply_match_restart)
