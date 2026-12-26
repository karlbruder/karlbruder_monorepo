"""Apply one staff action under the tournament lock and bracket revision check."""

from sqlalchemy import delete, select
from sqlalchemy.orm import Session
from app.auth.models import User
from app.auth.exceptions import AdminAccessRequiredException
from app.auth.supabase.roles import get_application_role
from app.tournaments.brackets.schemas.actions import Action
from app.tournaments.brackets.models import Phase, TieBreak, TieBreakMatch, TieBreakPlacement
from app.tournaments.brackets.services.roster.actions import add_competitors, change_attendance
from app.tournaments.brackets.services.matches.round_actions import (
    apply_round_or_match_action,
    reopen_match,
)
from app.tournaments.configuration.models import TournamentTag
from app.tournaments.brackets.services.views import get_discipline_settings, projection
from app.tournaments.brackets.services.arena_allocation import select_arenas
from app.tournaments.configuration.services.bracket_settings import load_bracket_settings
from app.tournaments.brackets.services.store import (
    ensure_bracket,
    load_bracket_state,
    save_bracket_state,
    tournament_is_finished,
)
from app.tournaments.configuration.services.catalog import load_visible_tournament
from app.tournaments.brackets.exceptions import BracketError, fail
from app.tournaments.brackets.services.phases import (
    finals,
    qualification,
    qualification_pairings,
    tie_break_sets,
)
from app.tournaments.brackets.services.publication import clear_publication
from app.tournaments.brackets.services.phases.invalidation import (
    detach_discarded_penalties,
    discarded_match_ids,
    invalidate_later_phase,
    LATER_PHASES,
)


def apply_bracket_action(
    tournament_id: int, discipline: str, payload: Action, session: Session, admin: User
):
    if get_application_role(admin) != "admin":
        raise AdminAccessRequiredException()
    # All mutations of this tournament serialize, including first creation.
    t = load_visible_tournament(session, tournament_id, admin, lock=True)
    settings = load_bracket_settings(session, t) or {}
    option = get_discipline_settings(settings, discipline)
    points = option["points"]
    qualification_format = settings.get("qualification_format")
    finals_format = settings.get("finals_format")
    if qualification_format not in ("none", "swiss") or finals_format not in (
        "none",
        "round_robin",
    ):
        raise BracketError(
            "Configure Swiss qualification and round-robin finals."
        )
    if qualification_format == "none" and finals_format == "none":
        raise BracketError("Configure at least one bracket phase.")
    correction_actions = {
        "video",
        "reopen_match",
        "invalidate_phase",
        "save_match",
        "restart_match",
        "start_match",
        "close_round",
        "publish_round",
        "publish_results",
        "generate_finals",
        "generate_ties",
        "resolve_tie",
    }
    if (
        tournament_is_finished(session, tournament_id)
        and payload.action not in correction_actions
    ):
        raise BracketError("Tournament is finished and cannot be edited")
    row, state = load_bracket_state(session, t, discipline, points)
    if payload.revision != (row.revision if row else 0):
        raise BracketError(
            "The data changed. Refresh the page before trying again."
        )
    for phase in ("qualification_ties", "final_ties", "tag_ties"):
        state.setdefault(phase, [])
    p = payload
    action = p.action
    new_tie_sets = []
    manual_tie_resolution = None
    try:
        if state["completed"] and action not in correction_actions:
            fail("Final results are published. Sporting changes are locked.")
        arenas = []
        if action in ("generate_round", "generate_finals", "generate_ties"):
            try:
                arenas = select_arenas(settings, p.arena_count, p.arena_numbers)
            except ValueError as error:
                fail(str(error))
        if action == "set_round_count":
            if qualification_format == "none":
                fail("The qualification phase is not configured.")
            if (
                state["finals"]
                or state.get("qualification_ties")
                or state.get("qualification_early_finish")
            ):
                fail("Qualification has already ended.")
            if state["qualification"] and not state["qualification"][-1]["closed"]:
                fail(
                    "Close the current round before changing the number of rounds."
                )
            if state["qualification"] and (
                p.qualification_round_count is None or p.qualification_round_count <= len(state["qualification"])
            ):
                fail(
                    "Enter a number greater than the rounds already generated. To finish now, use early completion."
                )
            state["qualification_round_count"] = p.qualification_round_count
            state.pop("swiss_plan", None)
        elif action == "finish_qualification_early":
            if qualification_format == "none":
                fail("The qualification phase is not configured.")
            qualification.finish_qualification_early(
                state, confirmed=p.confirm_early_finish, actor=str(admin.id)
            )
        elif action in ("add", "import", "import_csv"):
            add_competitors(session, t, discipline, state, p, option)
        elif action == "active":
            change_attendance(state, p, option)
        elif action == "generate_round":
            if qualification_format == "none":
                fail("The qualification phase is not configured.")
            qualification_pairings.generate_round(
                state,
                allow_rematches=p.allow_rematches,
                actor=str(admin.id),
                seed=p.pairing_seed,
                arenas=arenas,
                require_finalists=finals_format != "none",
            )
        elif action == "edit_pairing":
            if p.phase != "qualification":
                fail("Pairing review is only available during qualification.")
            before = {m["id"] for r in state["qualification"] for m in r["matches"]}
            qualification_pairings.edit_pairing(
                state,
                p.round_number,
                p.pairs,
                p.bye,
                allow_rematches=p.allow_rematches,
                actor=str(admin.id),
            )
            kept = {m["id"] for r in state["qualification"] for m in r["matches"]}
            detach_discarded_penalties(session, state, before - kept)
        elif action == "generate_finals":
            if finals_format == "none":
                fail("The finals phase is not configured.")
            finals.generate_finals(
                state,
                arenas=arenas,
                qualification_configured=qualification_format != "none",
                resolved_ids=p.resolved_ids,
            )
        elif action == "generate_ties":
            if p.phase == "qualification":
                fail("Qualification-cut ties are decided without extra matches.")
            if p.phase == "tag_ties":
                new_tie_sets = tie_break_sets.schedule(state, "tag_ties", arenas)
            elif p.phase != "finals":
                fail("Invalid phase for a tie-break.")
            elif finals_format != "round_robin":
                fail("The configured final format does not allow extra matches.")
            else:
                new_tie_sets = tie_break_sets.schedule(state, "final_ties", arenas)
                if state.get("completed"):
                    clear_publication(state)
        elif action == "resolve_tie":
            if not p.confirm_resolution or p.tie_break_id is None:
                fail("Confirm the tie-break order before saving.")
            tie_set = next((item for item in state["tie_break_sets"] if item["id"] == p.tie_break_id), None)
            if tie_set is None or tie_set["phase"] not in ("final_ties", "tag_ties"):
                fail("Tie-break not found.")
            pending = tie_break_sets.pending_groups(state, tie_set["phase"])
            if not any(previous_id == tie_set["id"] for _, _, previous_id, _ in pending):
                fail("There is no deciding tie in this phase.")
            groups = tie_break_sets.groups_for_set(state, tie_set)
            expected = {competitor for group in groups for competitor in group}
            if len(p.resolved_ids) != len(expected) or set(p.resolved_ids) != expected:
                fail("The tie-break ended in a tie. Staff must record the remaining order.")
            indexes = {competitor: index for index, competitor in enumerate(p.resolved_ids)}
            if any(max(indexes[i] for i in left) >= min(indexes[i] for i in right) for left, right in zip(groups, groups[1:])):
                fail("The tie-break order cannot change already decided positions.")
            manual_tie_resolution = (tie_set["id"], list(p.resolved_ids))
            if tie_set["phase"] == "final_ties":
                clear_publication(state)
        elif action == "publish_results":
            finals.publish_results(
                state,
                finals_configured=finals_format != "none",
                resolved_ids=p.resolved_ids,
            )
        elif action == "invalidate_phase":
            match_ids = discarded_match_ids(state, p.phase)
            invalidate_later_phase(state, p.phase)
            phase_ids = [state["phase_ids"][kind] for kind in LATER_PHASES[p.phase] if kind in state["phase_ids"]]
            if row is not None and phase_ids:
                session.execute(delete(TieBreak).where(TieBreak.bracket_id == row.id, TieBreak.phase_id.in_(phase_ids)))
                state["tie_break_sets"] = [item for item in state.get("tie_break_sets", []) if item["phase"] not in LATER_PHASES[p.phase]]
            detach_discarded_penalties(session, state, match_ids)
        elif action == "reopen_match":
            reopen_match(session, state, p)
        else:
            apply_round_or_match_action(session, state, p, settings, option, points)
        if row is None:
            row = ensure_bracket(session, t, discipline)
        save_bracket_state(session, row, state)
        if new_tie_sets:
            phase_kind = "tag_ties" if p.phase == "tag_ties" else "final_ties"
            tie_phase = session.scalar(select(Phase).where(Phase.bracket_id == row.id, Phase.kind == phase_kind))
            for plan in new_tie_sets:
                tag_id = None
                if plan["tag"] is not None:
                    tags = session.scalars(select(TournamentTag).where(TournamentTag.tournament_id == t.id, TournamentTag.name == plan["tag"])).all()
                    if len(tags) != 1:
                        fail("The tag is missing or ambiguous.")
                    tag_id = tags[0].id
                tie_set = TieBreak(bracket_id=row.id, phase_id=tie_phase.id, tag_id=tag_id, previous_tie_break_id=plan["previous_id"], set_number=plan["set_number"])
                session.add(tie_set)
                session.flush()
                session.add_all(TieBreakMatch(tie_break_id=tie_set.id, match_id=match["id"]) for match in plan["matches"])
        if manual_tie_resolution:
            tie_id, order = manual_tie_resolution
            tie_set = session.get(TieBreak, tie_id)
            tie_set.manual_resolution_confirmed = True
            session.add_all(TieBreakPlacement(tie_break_id=tie_id, competitor_id=competitor_id, position=position) for position, competitor_id in enumerate(order, 1))
        row.revision += 1
        session.flush()
        state = load_bracket_state(session, t, discipline, points)[1]
        response = projection(t, settings, row, state, True)
        session.commit()
        return response
    except Exception:
        session.rollback()
        raise
