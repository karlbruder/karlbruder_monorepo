"""Apply participant import and attendance actions."""

from app.tournaments.brackets.bracket_errors import fail
from app.tournaments.brackets.competition_eligibility import apply_disqualification_flags
from app.tournaments.brackets.roster.participants import prepare_participants
from app.tournaments.brackets.roster.registrations import (
    competition_registration_rows,
    registration_entries,
)


def add_competition_participants(session, tournament, discipline, state, payload, option):
    if payload.action == "add":
        entries = [(None, payload.name, payload.club, payload.experience)]
    elif payload.action == "import_csv":
        entries = [
            (None, item.name, item.club, item.experience)
            for item in payload.competitors
        ]
    else:
        if not payload.pass_ids or not payload.registration_ids:
            fail("Select the passes and registrations to import.")
        registrations = competition_registration_rows(
            session, tournament, payload.registration_ids, payload.pass_ids, discipline
        )
        if {registration["id"] for registration in registrations} != set(
            payload.registration_ids
        ):
            fail(
                "A registration is not confirmed or does not belong to this tournament and the selected passes."
            )
        entries = registration_entries(registrations)
    capacity = option["competitor_capacity"]
    try:
        additions = prepare_participants(state["participants"], entries, capacity)
    except ValueError as error:
        fail(str(error))
    state["participants"].extend(additions)


def change_competition_attendance(state, payload, option):
    if state["finals"] or state["qualification_ties"]:
        fail("Attendance cannot change after tie-breaks have been generated.")
    if state["qualification"] and not state["qualification"][-1]["closed"]:
        fail("Close the round before changing attendance.")
    person = next(
        (item for item in state["participants"] if item["id"] == payload.participant_id),
        None,
    )
    if not person:
        fail("Athlete not found.")
    limit = option["competitor_capacity"]
    if (
        payload.active
        and not person["active"]
        and limit is not None
        and sum(item["active"] for item in state["participants"]) >= limit
    ):
        fail("Capacity reached. No competitors from this batch were added.")
    apply_disqualification_flags(state)
    if payload.active and person.get("disqualified"):
        fail("A black card still disqualifies this athlete.")
    person["active"] = payload.active
