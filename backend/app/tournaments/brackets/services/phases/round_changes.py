"""Edit, publish and close one round."""

from sqlalchemy.orm import Session

from app.tournaments.brackets.exceptions import fail_input
from app.auth.models import User
from app.tournaments.brackets.exceptions import fail
from app.tournaments.brackets.schemas.revisions import RevisionedWrite
from app.tournaments.brackets.schemas.rounds import PairingsWrite, RoundPublication
from app.tournaments.brackets.services.arena_allocation import reassign_draft_round_arenas
from app.tournaments.brackets.services.changes import BracketChange, apply_bracket_change
from app.tournaments.brackets.services.matches.walkovers import apply_published_walkovers
from app.tournaments.brackets.services.phases import qualification, qualification_pairings
from app.tournaments.brackets.services.phases.invalidation import detach_penalties_from_discarded_matches
from app.tournaments.brackets.services.resources import find_round_location
from app.tournaments.brackets.services.rounds import find_round_in_state, require_prior_rounds_closed
from app.tournaments.brackets.services.store import freeze_published_round_settings
from app.tournaments.brackets.schemas.views import BracketView


def replace_round_pairings(
    session: Session,
    tournament_id: int,
    round_id: int,
    payload: PairingsWrite,
    admin: User,
) -> BracketView:
    discipline, phase, number = find_round_location(session, tournament_id, round_id)

    def apply_pairing_replacement(change: BracketChange) -> None:
        if phase != "qualification":
            fail("Pairing review is only available during qualification.")
        rounds = change.state["qualification"]
        before = {m["id"] for r in rounds for m in r["matches"]}
        qualification_pairings.replace_draft_round_pairing(
            change.state,
            number,
            payload.pairs,
            payload.bye,
            allow_rematches=payload.allow_rematches,
            actor=change.actor,
        )
        kept = {m["id"] for r in change.state["qualification"] for m in r["matches"]}
        detach_penalties_from_discarded_matches(session, change.state, before - kept)

    return apply_bracket_change(session, tournament_id, discipline, admin, payload.revision, apply_pairing_replacement)


def publish_round(
    session: Session,
    tournament_id: int,
    round_id: int,
    payload: RoundPublication,
    admin: User,
) -> BracketView:
    discipline, phase, number = find_round_location(session, tournament_id, round_id)

    def apply_round_publication(change: BracketChange) -> None:
        state, option = change.state, change.option
        round_data = find_round_in_state(state, phase, number)
        require_prior_rounds_closed(state, phase, number)
        if not payload.publication_authorized:
            fail_input("Confirm authorization to publish names and results.")
        if phase == "qualification":
            qualification_pairings.validate_pairing_publication(state, round_data)
        if not round_data["published"]:
            reassign_draft_round_arenas(round_data, state, change.settings)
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

    return apply_bracket_change(
        session, tournament_id, discipline, admin, payload.revision, apply_round_publication, correction=True
    )


def close_round(
    session: Session,
    tournament_id: int,
    round_id: int,
    payload: RevisionedWrite,
    admin: User,
) -> BracketView:
    discipline, phase, number = find_round_location(session, tournament_id, round_id)

    def apply_round_closing(change: BracketChange) -> None:
        round_data = find_round_in_state(change.state, phase, number)
        require_prior_rounds_closed(change.state, phase, number)
        if not round_data["published"] or not all(match["confirmed"] for match in round_data["matches"]):
            fail("Publish the round and confirm all matches.")
        round_data["closed"] = True
        if phase == "qualification":
            qualification.update_qualification_round_target(change.state)

    return apply_bracket_change(
        session, tournament_id, discipline, admin, payload.revision, apply_round_closing, correction=True
    )
