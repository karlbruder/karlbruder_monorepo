"""Apply round and match actions to the current bracket state."""

from datetime import datetime, timezone
from urllib.parse import urlparse

from sqlalchemy import delete

from app.tournaments.brackets.exceptions import fail
from app.tournaments.brackets.models import Penalty
from app.tournaments.brackets.services.matches import scoring as match_scoring
from app.tournaments.brackets.services.phases import (
    qualification,
    qualification_pairings,
    tie_break_sets,
)
from app.tournaments.brackets.services.arena_allocation import refresh_draft_arenas
from app.tournaments.brackets.services.matches.walkovers import apply_published_walkovers
from app.tournaments.brackets.services.publication import clear_publication
from app.tournaments.brackets.services.roster.eligibility import disqualified_ids
from app.tournaments.brackets.services.store import freeze_published_round_settings


def video_url(value):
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
        fail("Enter an HTTPS YouTube link.")
    return value


def reopen_match(session, state, payload):
    round_data = next(
        (item for item in state[payload.phase] if item["number"] == payload.round_number),
        None,
    )
    if not round_data:
        fail("Round not found.")
    match = next(
        (item for item in round_data["matches"] if item["id"] == payload.match_id),
        None,
    )
    if not match:
        fail("Match not found.")
    if not match["confirmed"]:
        fail("Only a confirmed match can be reopened.")
    tie_break_sets.invalidate_manual_orders(
        session, state, payload.phase, [match["a"], match["b"]], match["id"]
    )
    walkover_side = {"a_walkover": "a", "b_walkover": "b"}.get(match["outcome"])
    if walkover_side and match[walkover_side] not in disqualified_ids(state):
        match["outcome"] = "normal"
    match["confirmed"] = False
    round_data["closed"] = False
    if payload.phase != "tag_ties":
        clear_publication(state)


def restart_match(session, state, match):
    """Clear one fight's exchanges, cards and times. Other matches keep their cards."""
    session.execute(delete(Penalty).where(Penalty.match_id == match["id"]))
    session.flush()
    state["penalties"] = [
        penalty
        for penalty in state.get("penalties") or []
        if penalty.get("match_id") != match["id"]
    ]
    match.update(
        exchanges=[],
        score_a=0,
        score_b=0,
        first_blood=None,
        outcome="normal",
        started_at=None,
        finished_at=None,
    )
    match.pop("time_expired", None)
    apply_published_walkovers(state)


def apply_round_or_match_action(session, state, payload, settings, option, points):
    action = payload.action
    round_data = next(
        (item for item in state[payload.phase] if item["number"] == payload.round_number),
        None,
    )
    if not round_data:
        fail("Round not found.")
    if (
        payload.phase != "qualification"
        and action in (
            "publish_round",
            "close_round",
            "start_match",
            "save_match",
            "restart_match",
        )
        and any(
            not prior["closed"]
            for prior in state[payload.phase]
            if prior["number"] < round_data["number"]
        )
    ):
        fail("Close the previous final round first.")
    if action == "publish_round":
        if not payload.publication_authorized:
            fail("Confirm authorization to publish names and results.")
        if payload.phase == "qualification":
            qualification_pairings.validate_pairing_publication(state, round_data)
        if not round_data["published"]:
            refresh_draft_arenas(round_data, state, settings)
            freeze_published_round_settings(
                round_data,
                points,
                option["match_time_limit_seconds"],
                control_points=option["control_points"],
                max_exchanges_per_match=option["max_exchanges_per_match_by_phase"].get(
                    payload.phase, option["max_exchanges_per_match"]
                ),
            )
        round_data["published"] = True
        state["published"] = True
        apply_published_walkovers(state)
    elif action == "close_round":
        if not round_data["published"] or not all(
            match["confirmed"] for match in round_data["matches"]
        ):
            fail("Publish the round and confirm all matches.")
        round_data["closed"] = True
        if payload.phase == "qualification":
            qualification.update_round_target(state)
    else:
        match = next(
            (item for item in round_data["matches"] if item["id"] == payload.match_id),
            None,
        )
        if not match:
            fail("Match not found.")
        if action == "video":
            if payload.video and not payload.publication_authorized:
                fail("Confirm authorization to publish the video.")
            match["video"] = video_url(payload.video)
        elif action == "start_match":
            if not round_data["published"] or round_data["closed"]:
                fail("The round must be published and open.")
            if match["confirmed"]:
                fail("The result is confirmed. Scores and exchanges are locked.")
            if match.get("finished_at") is not None:
                fail("This match has already finished.")
            if match.get("started_at") is None:
                match["started_at"] = datetime.now(timezone.utc)
        elif action == "save_match":
            if match["confirmed"]:
                fail("The result is confirmed. Scores and exchanges are locked.")
            if not round_data["published"] or round_data["closed"]:
                fail("The round must be published and open.")
            scores_or_confirms = bool(payload.exchanges) or (
                payload.outcome == "normal"
                and not payload.neither_can_continue
                and (payload.time_expired or payload.confirmed)
            )
            has_clock = match.get("started_at") is not None or bool(match["exchanges"])
            if scores_or_confirms and not has_clock:
                fail("Start the match before scoring it.")
            if (
                payload.video
                and not payload.publication_authorized
                and payload.video != match["video"]
            ):
                fail("Confirm authorization to publish the video.")
            round_points = round_data.get("points") or points
            deciding = payload.phase in ("final_ties", "tag_ties")
            outcome = payload.outcome
            if payload.neither_can_continue:
                outcome = "both_absent"
            match_scoring.score_match(
                {
                    **state,
                    "points": round_points,
                    "max_exchanges_per_match": round_data["max_exchanges_per_match"],
                    "control_points": round_data["control_points"],
                    "deciding_match": deciding,
                },
                match,
                {
                    **payload.model_dump(
                        include={
                            "exchanges",
                            "time_expired",
                            "confirmed",
                        }
                    ),
                    "outcome": outcome,
                    "video": video_url(payload.video),
                },
            )
            if match["confirmed"] and match.get("finished_at") is None:
                match["finished_at"] = datetime.now(timezone.utc)
            if state.get("completed") and payload.phase != "tag_ties":
                clear_publication(state)
        elif action == "restart_match":
            if not round_data["published"] or round_data["closed"]:
                fail("The round must be published and open.")
            if match["confirmed"]:
                fail(
                    "The result is confirmed. Reopen the match before restarting it."
                )
            restart_match(session, state, match)
