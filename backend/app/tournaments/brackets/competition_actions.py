"""Apply one staff action under the tournament lock and bracket revision check."""

from datetime import datetime, timezone
from urllib.parse import urlparse
from sqlalchemy import delete, select
from sqlalchemy.orm import Session
from app.auth.models import User
from app.auth.exceptions import AdminAccessRequiredException
from app.auth.supabase.roles import get_application_role
from app.tournaments.brackets.schemas import Action
from app.tournaments.brackets.models import Phase, TieBreak, TieBreakMatch, TieBreakPlacement
from app.tournaments.configuration.models import TournamentTag
from .competition_views import get_discipline_settings, projection
from app.tournaments.brackets.competition_participants import prepare_participants
from app.tournaments.brackets.competition_registrations import (
    competition_registration_rows,
    registration_entries,
)
from app.tournaments.brackets.arena_allocation import refresh_draft_arenas, select_arenas
from app.tournaments.configuration.bracket_settings import load_bracket_settings
from app.tournaments.brackets.competition_store import (
    ensure_bracket,
    freeze_published_round_settings,
    load_competition_state,
    save_competition_state,
    tournament_is_finished,
)
from app.tournaments.configuration.catalog import load_visible_tournament
from app.tournaments.brackets import bracket_competition as engine
from app.tournaments.brackets import tie_break_sets
from app.tournaments.brackets.competition_eligibility import (
    apply_disqualification_flags,
    apply_published_walkovers,
    clear_publication,
    detach_discarded_penalties,
    discarded_match_ids,
    disqualified_ids,
    invalidate_later_phase,
    LATER_PHASES,
    restart_match,
)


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
        engine.fail("Enter an HTTPS YouTube link.")
    return value


def apply_competition_action(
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
        raise engine.CompetitionError(
            "Configure Swiss qualification and round-robin finals."
        )
    if qualification_format == "none" and finals_format == "none":
        raise engine.CompetitionError("Configure at least one competition phase.")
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
        raise engine.CompetitionError("Tournament is finished and cannot be edited")
    row, state = load_competition_state(session, t, discipline, points)
    if payload.revision != (row.revision if row else 0):
        raise engine.CompetitionError(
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
            engine.fail("Final results are published. Sporting changes are locked.")
        arenas = []
        if action in ("generate_round", "generate_finals", "generate_ties"):
            try:
                arenas = select_arenas(settings, p.arena_count, p.arena_numbers)
            except ValueError as error:
                engine.fail(str(error))
        if action == "set_round_count":
            if qualification_format == "none":
                engine.fail("The qualification phase is not configured.")
            if (
                state["finals"]
                or state.get("qualification_ties")
                or state.get("qualification_early_finish")
            ):
                engine.fail("Qualification has already ended.")
            if state["qualification"] and not state["qualification"][-1]["closed"]:
                engine.fail(
                    "Close the current round before changing the number of rounds."
                )
            if state["qualification"] and (
                p.qualification_round_count is None or p.qualification_round_count <= len(state["qualification"])
            ):
                engine.fail(
                    "Enter a number greater than the rounds already generated. To finish now, use early completion."
                )
            state["qualification_round_count"] = p.qualification_round_count
            state.pop("swiss_plan", None)
        elif action == "finish_qualification_early":
            if qualification_format == "none":
                engine.fail("The qualification phase is not configured.")
            engine.finish_qualification_early(
                state, confirmed=p.confirm_early_finish, actor=str(admin.id)
            )
        elif action in ("add", "import", "import_csv"):
            if action == "add":
                entries = [(None, p.name, p.club, p.experience)]
            elif action == "import_csv":
                entries = [
                    (None, item.name, item.club, item.experience)
                    for item in p.competitors
                ]
            else:
                if not p.pass_ids or not p.registration_ids:
                    engine.fail("Select the passes and registrations to import.")
                regs = competition_registration_rows(
                    session, t, p.registration_ids, p.pass_ids, discipline
                )
                if {r["id"] for r in regs} != set(p.registration_ids):
                    engine.fail(
                        "A registration is not confirmed or does not belong to this tournament and the selected passes."
                    )
                entries = registration_entries(regs)
            capacity = option["competitor_capacity"]
            try:
                additions = prepare_participants(
                    state["participants"], entries, capacity
                )
            except ValueError as error:
                engine.fail(str(error))
            state["participants"].extend(additions)
        elif action == "active":
            if state["finals"] or state["qualification_ties"]:
                engine.fail("Attendance cannot change after tie-breaks have been generated.")
            if state["qualification"] and not state["qualification"][-1]["closed"]:
                engine.fail("Close the round before changing attendance.")
            person = next(
                (x for x in state["participants"] if x["id"] == p.participant_id), None
            )
            if not person:
                engine.fail("Athlete not found.")
            limit = option["competitor_capacity"]
            if (
                p.active
                and not person["active"]
                and limit is not None
                and sum(x["active"] for x in state["participants"]) >= limit
            ):
                engine.fail(
                    "Capacity reached. No competitors from this batch were added."
                )
            apply_disqualification_flags(state)
            if p.active and person.get("disqualified"):
                engine.fail("A black card still disqualifies this athlete.")
            person["active"] = p.active
        elif action == "generate_round":
            if qualification_format == "none":
                engine.fail("The qualification phase is not configured.")
            engine.generate_round(
                state,
                allow_rematches=p.allow_rematches,
                actor=str(admin.id),
                seed=p.pairing_seed,
                arenas=arenas,
                require_finalists=finals_format != "none",
            )
        elif action == "edit_pairing":
            if p.phase != "qualification":
                engine.fail("Pairing review is only available during qualification.")
            before = {m["id"] for r in state["qualification"] for m in r["matches"]}
            engine.edit_pairing(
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
                engine.fail("The finals phase is not configured.")
            engine.generate_finals(
                state,
                arenas=arenas,
                qualification_configured=qualification_format != "none",
                resolved_ids=p.resolved_ids,
            )
        elif action == "generate_ties":
            if p.phase == "qualification":
                engine.fail("Qualification-cut ties are decided without extra matches.")
            if p.phase == "tag_ties":
                new_tie_sets = tie_break_sets.schedule(state, "tag_ties", arenas)
            elif p.phase != "finals":
                engine.fail("Invalid phase for a tie-break.")
            elif finals_format != "round_robin":
                engine.fail("The configured final format does not allow extra matches.")
            else:
                new_tie_sets = tie_break_sets.schedule(state, "final_ties", arenas)
                if state.get("completed"):
                    clear_publication(state)
        elif action == "resolve_tie":
            if not p.confirm_resolution or p.tie_break_id is None:
                engine.fail("Confirm the tie-break order before saving.")
            tie_set = next((item for item in state["tie_break_sets"] if item["id"] == p.tie_break_id), None)
            if tie_set is None or tie_set["phase"] not in ("final_ties", "tag_ties"):
                engine.fail("Tie-break not found.")
            pending = tie_break_sets.pending_groups(state, tie_set["phase"])
            if not any(previous_id == tie_set["id"] for _, _, previous_id, _ in pending):
                engine.fail("There is no deciding tie in this phase.")
            groups = tie_break_sets.groups_for_set(state, tie_set)
            expected = {competitor for group in groups for competitor in group}
            if len(p.resolved_ids) != len(expected) or set(p.resolved_ids) != expected:
                engine.fail("The tie-break ended in a tie. Staff must record the remaining order.")
            indexes = {competitor: index for index, competitor in enumerate(p.resolved_ids)}
            if any(max(indexes[i] for i in left) >= min(indexes[i] for i in right) for left, right in zip(groups, groups[1:])):
                engine.fail("The tie-break order cannot change already decided positions.")
            manual_tie_resolution = (tie_set["id"], list(p.resolved_ids))
            if tie_set["phase"] == "final_ties":
                clear_publication(state)
        elif action == "publish_results":
            engine.publish_results(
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
            r = next((x for x in state[p.phase] if x["number"] == p.round_number), None)
            if not r:
                engine.fail("Round not found.")
            m = next((x for x in r["matches"] if x["id"] == p.match_id), None)
            if not m:
                engine.fail("Match not found.")
            if not m["confirmed"]:
                engine.fail("Only a confirmed match can be reopened.")
            tie_break_sets.invalidate_manual_orders(session, state, p.phase, [m["a"], m["b"]], m["id"])
            walkover_side = {"a_walkover": "a", "b_walkover": "b"}.get(m["outcome"])
            if walkover_side and m[walkover_side] not in disqualified_ids(state):
                m["outcome"] = "normal"
            m["confirmed"] = False
            r["closed"] = False
            if p.phase != "tag_ties":
                clear_publication(state)
        else:
            r = next((x for x in state[p.phase] if x["number"] == p.round_number), None)
            if not r:
                engine.fail("Round not found.")
            if (
                p.phase != "qualification"
                and action in ("publish_round", "close_round", "start_match", "save_match", "restart_match")
                and any(
                    not prior["closed"]
                    for prior in state[p.phase]
                    if prior["number"] < r["number"]
                )
            ):
                engine.fail("Close the previous final round first.")
            if action == "publish_round":
                if not p.publication_authorized:
                    engine.fail("Confirm authorization to publish names and results.")
                if p.phase == "qualification":
                    engine.validate_pairing_publication(state, r)
                if not r["published"]:
                    refresh_draft_arenas(r, state, settings)
                    freeze_published_round_settings(
                        r,
                        points,
                        option["match_time_limit_seconds"],
                        control_points=option["control_points"],
                        max_exchanges_per_match=option["max_exchanges_per_match_by_phase"].get(
                            p.phase, option["max_exchanges_per_match"]
                        ),
                    )
                r["published"] = True
                state["published"] = True
                apply_published_walkovers(state)
            elif action == "close_round":
                if not r["published"] or not all(m["confirmed"] for m in r["matches"]):
                    engine.fail("Publish the round and confirm all matches.")
                r["closed"] = True
                if p.phase == "qualification":
                    engine.update_round_target(state)
            else:
                m = next((x for x in r["matches"] if x["id"] == p.match_id), None)
                if not m:
                    engine.fail("Match not found.")
                if action == "video":
                    if p.video and not p.publication_authorized:
                        engine.fail("Confirm authorization to publish the video.")
                    m["video"] = video_url(p.video)
                elif action == "start_match":
                    if not r["published"] or r["closed"]:
                        engine.fail("The round must be published and open.")
                    if m["confirmed"]:
                        engine.fail(
                            "The result is confirmed. Scores and exchanges are locked."
                        )
                    if m.get("finished_at") is not None:
                        engine.fail("This match has already finished.")
                    if m.get("started_at") is None:
                        m["started_at"] = datetime.now(timezone.utc)
                elif action == "save_match":
                    if m["confirmed"]:
                        engine.fail(
                            "The result is confirmed. Scores and exchanges are locked."
                        )
                    if not r["published"] or r["closed"]:
                        engine.fail("The round must be published and open.")
                    scores_or_confirms = bool(p.exchanges) or (
                        p.outcome == "normal"
                        and not p.neither_can_continue
                        and (p.time_expired or p.confirmed)
                    )
                    has_clock = (
                        m.get("started_at") is not None
                        or bool(m["exchanges"])
                    )
                    if scores_or_confirms and not has_clock:
                        engine.fail("Start the match before scoring it.")
                    if (
                        p.video
                        and not p.publication_authorized
                        and p.video != m["video"]
                    ):
                        engine.fail("Confirm authorization to publish the video.")
                    round_points = r.get("points") or points
                    deciding = p.phase in ("final_ties", "tag_ties")
                    outcome = p.outcome
                    if p.neither_can_continue:
                        outcome = "both_absent"
                    engine.score_match(
                        {
                            **state,
                            "points": round_points,
                            "max_exchanges_per_match": r["max_exchanges_per_match"],
                            "control_points": r["control_points"],
                            "deciding_match": deciding,
                        },
                        m,
                        {
                            **p.model_dump(
                                include={
                                    "exchanges",
                                    "time_expired",
                                    "confirmed",
                                }
                            ),
                            "outcome": outcome,
                            "video": video_url(p.video),
                        },
                    )
                    if m["confirmed"] and m.get("finished_at") is None:
                        m["finished_at"] = datetime.now(timezone.utc)
                    if state.get("completed") and p.phase != "tag_ties":
                        clear_publication(state)
                elif action == "restart_match":
                    if not r["published"] or r["closed"]:
                        engine.fail("The round must be published and open.")
                    if m["confirmed"]:
                        engine.fail("The result is confirmed. Reopen the match before restarting it.")
                    restart_match(session, state, m)
        if row is None:
            row = ensure_bracket(session, t, discipline)
        save_competition_state(session, row, state)
        if new_tie_sets:
            phase_kind = "tag_ties" if p.phase == "tag_ties" else "final_ties"
            tie_phase = session.scalar(select(Phase).where(Phase.bracket_id == row.id, Phase.kind == phase_kind))
            for plan in new_tie_sets:
                tag_id = None
                if plan["tag"] is not None:
                    tags = session.scalars(select(TournamentTag).where(TournamentTag.tournament_id == t.id, TournamentTag.name == plan["tag"])).all()
                    if len(tags) != 1:
                        engine.fail("The tag is missing or ambiguous.")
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
        state = load_competition_state(session, t, discipline, points)[1]
        response = projection(t, settings, row, state, True)
        session.commit()
        return response
    except Exception:
        session.rollback()
        raise
