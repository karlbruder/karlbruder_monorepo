"""Edit, publish and close one round."""

from sqlalchemy.orm import Session

from app.auth.models import User
from app.tournaments.brackets.exceptions import fail
from app.tournaments.brackets.schemas.revisions import RevisionedWrite
from app.tournaments.brackets.schemas.rounds import PairingsWrite, RoundPublication
from app.tournaments.brackets.services.arena_allocation import refresh_draft_arenas
from app.tournaments.brackets.services.changes import BracketChange, change_bracket
from app.tournaments.brackets.services.matches.walkovers import apply_published_walkovers
from app.tournaments.brackets.services.phases import qualification, qualification_pairings
from app.tournaments.brackets.services.phases.invalidation import detach_discarded_penalties
from app.tournaments.brackets.services.resources import find_round_location
from app.tournaments.brackets.services.rounds import find_round, require_prior_rounds_closed
from app.tournaments.brackets.services.store import freeze_published_round_settings


def replace_pairings(
    session: Session, tournament_id: int, round_id: int, payload: PairingsWrite, admin: User
):
    discipline, phase, number = find_round_location(session, tournament_id, round_id)

    def apply(change: BracketChange):
        if phase != "qualification":
            fail("Pairing review is only available during qualification.")
        rounds = change.state["qualification"]
        before = {m["id"] for r in rounds for m in r["matches"]}
        qualification_pairings.edit_pairing(
            change.state,
            number,
            payload.pairs,
            payload.bye,
            allow_rematches=payload.allow_rematches,
            actor=change.actor,
        )
        kept = {m["id"] for r in change.state["qualification"] for m in r["matches"]}
        detach_discarded_penalties(session, change.state, before - kept)

    return change_bracket(session, tournament_id, discipline, admin, payload.revision, apply)


def publish_round(
    session: Session, tournament_id: int, round_id: int, payload: RoundPublication, admin: User
):
    discipline, phase, number = find_round_location(session, tournament_id, round_id)

    def apply(change: BracketChange):
        state, option = change.state, change.option
        round_data = find_round(state, phase, number)
        require_prior_rounds_closed(state, phase, number)
        if not payload.publication_authorized:
            fail("Confirm authorization to publish names and results.")
        if phase == "qualification":
            qualification_pairings.validate_pairing_publication(state, round_data)
        if not round_data["published"]:
            refresh_draft_arenas(round_data, state, change.settings)
            freeze_published_round_settings(
                round_data,
                option["points"],
                option["match_time_limit_seconds"],
                control_points=option["control_points"],
                max_exchanges_per_match=option["max_exchanges_per_match_by_phase"].get(
                    phase, option["max_exchanges_per_match"]
                ),
            )
        round_data["published"] = True
        state["published"] = True
        apply_published_walkovers(state)

    return change_bracket(
        session, tournament_id, discipline, admin, payload.revision, apply, correction=True
    )


def close_round(
    session: Session, tournament_id: int, round_id: int, payload: RevisionedWrite, admin: User
):
    discipline, phase, number = find_round_location(session, tournament_id, round_id)

    def apply(change: BracketChange):
        round_data = find_round(change.state, phase, number)
        require_prior_rounds_closed(change.state, phase, number)
        if not round_data["published"] or not all(match["confirmed"] for match in round_data["matches"]):
            fail("Publish the round and confirm all matches.")
        round_data["closed"] = True
        if phase == "qualification":
            qualification.update_round_target(change.state)

    return change_bracket(
        session, tournament_id, discipline, admin, payload.revision, apply, correction=True
    )
