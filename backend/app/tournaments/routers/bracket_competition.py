"""Sporting projection and admin-only competition operations."""
from copy import deepcopy
from typing import Annotated, Literal
from urllib.parse import urlparse

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session
from app.auth.dependencies import get_current_user, require_admin
from app.auth.models import AnonymousUser, User
from app.core.db.session import get_session
from app.core.files import FileStorage, get_file_storage
from app.tournaments.services.competition_participants import prepare_participants
from app.tournaments.services.competition_registrations import competition_registration_rows, registration_entries
from app.tournaments.services.arena_allocation import select_arenas
from app.tournaments.services.bracket_settings import load_bracket_settings
from app.tournaments.services.competition_store import (
    ensure_bracket,
    freeze_published_round_settings,
    load_competition_state,
    save_competition_state,
    tournament_is_finished,
)
from app.tournaments.services.tournament_catalog import load_visible_tournament
from app.tournaments.services import bracket_competition as engine

router = APIRouter()
DB = Annotated[Session, Depends(get_session)]
Viewer = Annotated[User | AnonymousUser, Depends(get_current_user)]
Admin = Annotated[User, Depends(require_admin)]


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Assault(StrictModel):
    side: Literal["a", "b", "none"]
    kind: Literal["limbs", "torso", "head", "control", "none", "inconclusive"]
    seconds: int | None = Field(default=None, ge=0)


class ManualParticipant(StrictModel):
    name: str = Field(min_length=1, max_length=200)
    club: str = Field(min_length=1, max_length=200)
    experience: int | None = Field(default=None, ge=0, le=100, strict=True)


class Action(StrictModel):
    revision: int = Field(ge=0)
    action: Literal["add", "import", "import_csv", "active", "set_round_count", "finish_qualification_early", "generate_round", "edit_pairing", "generate_finals", "generate_ties", "publish_round", "close_round", "save_match", "video", "publish_results"]
    round_count: int | None = Field(default=None, gt=0, strict=True)
    confirm_early_finish: bool = Field(default=False, strict=True)
    name: str = Field(default="", max_length=200)
    club: str = Field(default="", max_length=200)
    experience: int | None = Field(default=None, ge=0, le=100, strict=True)
    registration_ids: list[int] = Field(default_factory=list, max_length=60)
    pass_ids: list[int] = Field(default_factory=list, max_length=60)
    competitors: list[ManualParticipant] = Field(default_factory=list, max_length=60)
    participant_id: int | None = None
    active: bool = True
    publication_authorized: bool = False
    allow_rematches: bool = Field(default=False, strict=True)
    arena_count: int | None = Field(default=None, ge=1, le=60, strict=True)
    arena_numbers: list[Annotated[int, Field(strict=True, ge=1)]] | None = Field(default=None, max_length=60)
    pairing_seed: str | None = Field(default=None, min_length=1, max_length=128)
    pairs: list[tuple[int, int]] = Field(default_factory=list, max_length=30)
    bye: int | None = None
    phase: Literal["qualification", "finals", "qualification_ties", "final_ties"] = "qualification"
    round_number: int = Field(default=1, ge=1)
    match_id: str = ""
    assaults: list[Assault] = Field(default_factory=list, max_length=100)
    time_expired: bool = False
    confirmed: bool = False
    outcome: Literal["normal", "a_absent", "b_absent", "both_absent"] = "normal"
    yellow_a: int = Field(default=0, ge=0, le=3)
    yellow_b: int = Field(default=0, ge=0, le=3)
    red_a: int = Field(default=0, ge=0, le=3)
    red_b: int = Field(default=0, ge=0, le=3)
    video: str = Field(default="", max_length=1000)


def competition_options(settings):
    settings = settings or {}
    return [{**option, "match_time_limit_seconds": option.get("match_time_limit_seconds", 180)}
            for option in settings.get("modalities", [])]


def video_url(value):
    value = value.strip()
    if not value: return ""
    parsed = urlparse(value)
    if parsed.scheme != "https" or parsed.netloc.lower() not in {"youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be"}:
        engine.fail("Enter an HTTPS YouTube link.")
    return value


def projection(tournament, settings, row, state, staff=False):
    safe = deepcopy(state)
    # The feasibility certificate is not an actual future fixture list.
    safe.pop("swiss_plan", None)
    if staff:
        engine.update_round_target(safe)
    for phase in ("qualification_ties", "final_ties"): safe.setdefault(phase, [])
    if not staff:
        if safe.get("qualification_early_finish"):
            safe["qualification_early_finish"].pop("actor", None)
        published_competitor_ids = set()
        for phase in ("qualification", "finals", "qualification_ties", "final_ties"):
            safe[phase] = [r for r in safe[phase] if r["published"]]
            for r in safe[phase]:
                if r.get("bye") is not None:
                    published_competitor_ids.add(r["bye"])
                r.pop("pairing", None)
                if "arenas" in r:
                    r["arenas"] = [{"number": arena["number"]} for arena in r["arenas"]]
                for m in r["matches"]:
                    published_competitor_ids.update((m["a"], m["b"]))
                    m.pop("judge_school_conflict_count", None)
                    m.pop("judge_or_competitor_school_missing", None)
        safe["participants"] = [
            {"id": p["id"], "name": p["name"], "club": p["club"], "active": p["active"]}
            for p in safe["participants"] if p["id"] in published_competitor_ids
        ]
    else:
        for p in safe["participants"]: p.pop("publication_authorized", None)
    finals_configured = (settings or {}).get("finals_format") != "none"
    final_rows = engine.standings(safe, "finals" if finals_configured else "qualification")
    if safe["completed"] and safe.get("final_order"):
        published_order = {competitor_id: index for index, competitor_id in enumerate(safe["final_order"])}
        final_rows.sort(key=lambda row: (published_order.get(row["id"], len(published_order)), row["id"]))
    return {"tournament": {"id": tournament.id, "name": tournament.name, "description": tournament.description, "location": tournament.location},
            "modalities": competition_options(settings),
            "qualification_format": (settings or {}).get("qualification_format"),
            "finals_format": (settings or {}).get("finals_format"),
            "revision": row.revision if row else 0,
            **({"available_arenas": (settings or {}).get("arenas") or []} if staff else {}),
            "state": safe, "standings": engine.standings(safe), "final_standings": final_rows,
            "round_standings": {f"{phase}-{r['number']}": [entry for entry in engine.standings({**safe,phase:[r]},phase) if entry["id"] in ({r["bye"]} | {i for m in r["matches"] for i in (m["a"],m["b"])})] for phase in ("qualification","finals","qualification_ties","final_ties") for r in safe[phase]}}


def modality_for(settings, modality):
    for option in competition_options(settings):
        if option["modality"] == modality: return option
    raise HTTPException(404, "This discipline is not configured for the tournament.")


def points_for(settings, modality):
    return modality_for(settings, modality)["points"]


@router.get("/api/tournaments/{tournament_id}/competition")
def overview(tournament_id: int, session: DB, user: Viewer):
    t = load_visible_tournament(session, tournament_id, user)
    settings = load_bracket_settings(session, t)
    return {"id": t.id,"name":t.name,"description":t.description,"location":t.location,"starts_at":t.starts_at,"modalities":competition_options(settings)}


@router.get("/api/tournaments/{tournament_id}/competition-cover")
def competition_cover(tournament_id: int, session: DB, user: Viewer,
                      storage: Annotated[FileStorage, Depends(get_file_storage)]):
    from app.tournaments.services import tournament_cover

    return {"url": tournament_cover.cover_url(session, storage, tournament_id, user)}


@router.get("/api/tournaments/{tournament_id}/competition/{modality}")
def public_competition(tournament_id: int, modality: str, session: DB, user: Viewer):
    t = load_visible_tournament(session,tournament_id,user)
    settings = load_bracket_settings(session, t)
    row, state = load_competition_state(session, t, modality, points_for(settings, modality))
    return projection(t, settings, row, state)


@router.get("/api/staff/tournaments/{tournament_id}/competition/{modality}")
def staff_competition(tournament_id: int, modality: str, session: DB, admin: Admin):
    t = load_visible_tournament(session,tournament_id,admin)
    settings = load_bracket_settings(session, t)
    row, state = load_competition_state(session, t, modality, points_for(settings, modality))
    return projection(t, settings, row, state, True)


@router.get("/api/staff/tournaments/{tournament_id}/competition-registrations")
def eligible_registrations(tournament_id: int, session: DB, admin: Admin):
    tournament = load_visible_tournament(session, tournament_id, admin)
    return [
        {key: row[key] for key in ("id", "name", "club", "pass_id", "pass_name", "registration_status",
                                 "source_tournament_id", "source_tournament_name")}
        for row in competition_registration_rows(session, tournament)
    ]


@router.post("/api/staff/tournaments/{tournament_id}/competition/{modality}/actions")
def mutate(tournament_id: int, modality: str, payload: Action, session: DB, admin: Admin):
    # All mutations of this tournament serialize, including first creation.
    t=load_visible_tournament(session,tournament_id,admin,lock=True)
    settings=load_bracket_settings(session, t) or {}
    option=modality_for(settings,modality)
    points=option["points"]
    qualification_format = settings.get("qualification_format")
    finals_format = settings.get("finals_format")
    if qualification_format not in ("none", "swiss") or finals_format not in ("none", "round_robin"):
        raise HTTPException(409,"Configure Swiss qualification and round-robin finals.")
    if qualification_format == "none" and finals_format == "none":
        raise HTTPException(409,"Configure at least one competition phase.")
    if tournament_is_finished(session, tournament_id) and payload.action != "video":
        raise HTTPException(409, "Tournament is finished and cannot be edited")
    row, state = load_competition_state(session, t, modality, points)
    if payload.revision != (row.revision if row else 0): raise HTTPException(409,"The data changed. Refresh the page before trying again.")
    state=deepcopy(state)
    for phase in ("qualification_ties", "final_ties"): state.setdefault(phase, [])
    p=payload; action=p.action
    try:
        if state["completed"] and action!="video": engine.fail("Final results are published. Sporting changes are locked.")
        arenas = []
        if action in ("generate_round", "generate_finals", "generate_ties"):
            try:
                arenas = select_arenas(settings, p.arena_count, p.arena_numbers)
            except ValueError as error:
                engine.fail(str(error))
        if action == "set_round_count":
            if qualification_format == "none":
                engine.fail("The qualification phase is not configured.")
            if state["finals"] or state.get("qualification_ties") or state.get("qualification_early_finish"):
                engine.fail("Qualification has already ended.")
            if state["qualification"] and not state["qualification"][-1]["closed"]:
                engine.fail("Close the current round before changing the number of rounds.")
            if state["qualification"] and (p.round_count is None or p.round_count <= len(state["qualification"])):
                engine.fail("Enter a number greater than the rounds already generated. To finish now, use early completion.")
            state["configured_round_count"] = p.round_count
            if state["qualification"]:
                state["round_count"] = p.round_count
                state.pop("swiss_plan", None)
            engine.update_round_target(state)
        elif action == "finish_qualification_early":
            if qualification_format == "none":
                engine.fail("The qualification phase is not configured.")
            engine.finish_qualification_early(state, confirmed=p.confirm_early_finish, actor=str(admin.id))
        elif action in ("add", "import", "import_csv"):
            if action == "add":
                entries = [(None, p.name, p.club, p.experience)]
            elif action == "import_csv":
                entries = [(None, item.name, item.club, item.experience) for item in p.competitors]
            else:
                if not p.pass_ids or not p.registration_ids:
                    engine.fail("Select the passes and registrations to import.")
                regs = competition_registration_rows(session, t, p.registration_ids, p.pass_ids)
                if {r["id"] for r in regs} != set(p.registration_ids):
                    engine.fail("A registration is not confirmed or does not belong to this tournament and the selected passes.")
                entries = registration_entries(regs)
            capacity = min(t.competitor_capacity if t.competitor_capacity is not None else 60, 60)
            try:
                additions = prepare_participants(state["participants"], entries, capacity)
            except ValueError as error:
                engine.fail(str(error))
            state["participants"].extend(additions)
        elif action=="active":
            if state["finals"] or state["qualification_ties"]: engine.fail("Attendance changes after tie-breaks require staff review.")
            if state["qualification"] and not state["qualification"][-1]["closed"]: engine.fail("Close the round before changing attendance.")
            person=next((x for x in state["participants"] if x["id"]==p.participant_id),None)
            if not person: engine.fail("Athlete not found.")
            person["active"]=p.active
            engine.update_round_target(state)
        elif action=="generate_round":
            if qualification_format == "none":
                engine.fail("The qualification phase is not configured.")
            engine.generate_round(state, allow_rematches=p.allow_rematches, actor=str(admin.id), seed=p.pairing_seed, arenas=arenas, require_finalists=finals_format != "none")
        elif action=="edit_pairing":
            if p.phase != "qualification": engine.fail("Pairing review is only available during qualification.")
            engine.edit_pairing(state, p.round_number, p.pairs, p.bye,
                                allow_rematches=p.allow_rematches, actor=str(admin.id))
        elif action=="generate_finals":
            if finals_format == "none":
                engine.fail("The finals phase is not configured.")
            engine.generate_finals(state, arenas=arenas, qualification_configured=qualification_format != "none")
        elif action=="generate_ties":
            if p.phase not in ("qualification","finals"): engine.fail("Invalid phase for a tie-break.")
            if p.phase=="qualification" and state["finals"]: engine.fail("The final phase has already been generated.")
            engine.generate_ties(state,p.phase, arenas=arenas)
        elif action=="publish_results": engine.publish_results(state, finals_configured=finals_format != "none")
        else:
            r=next((x for x in state[p.phase] if x["number"]==p.round_number),None)
            if not r: engine.fail("Round not found.")
            if p.phase != "qualification" and action in ("publish_round","close_round","save_match") and any(not prior["closed"] for prior in state[p.phase] if prior["number"]<r["number"]):
                engine.fail("Close the previous final round first.")
            if action=="publish_round":
                if not p.publication_authorized: engine.fail("Confirm authorization to publish names and results.")
                if p.phase == "qualification": engine.validate_pairing_publication(state, r)
                if not r["published"]:
                    freeze_published_round_settings(r, points, option["match_time_limit_seconds"])
                r["published"]=True; state["published"]=True
            elif action=="close_round":
                if not r["published"] or not all(m["confirmed"] for m in r["matches"]): engine.fail("Publish the round and confirm all matches.")
                r["closed"]=True
                if p.phase == "qualification": engine.update_round_target(state)
            else:
                m=next((x for x in r["matches"] if x["id"]==p.match_id),None)
                if not m: engine.fail("Match not found.")
                if action=="video":
                    if p.video and not p.publication_authorized: engine.fail("Confirm authorization to publish the video.")
                    m["video"]=video_url(p.video)
                elif action=="save_match":
                    if m["confirmed"]: engine.fail("The result is confirmed. Scores and bounds are locked.")
                    if not r["published"] or r["closed"]: engine.fail("The round must be published and open.")
                    if p.video and not p.publication_authorized and p.video!=m["video"]: engine.fail("Confirm authorization to publish the video.")
                    round_points = r.get("points") or points
                    round_duration = r.get("match_time_limit_seconds") or option["match_time_limit_seconds"]
                    if any(
                        assault.seconds is not None and assault.seconds > round_duration
                        for assault in p.assaults
                    ):
                        engine.fail("The recorded time exceeds the match duration.")
                    engine.score_match({**state, "points": round_points}, m, {**p.model_dump(include={"assaults","time_expired","confirmed","outcome","yellow_a","yellow_b","red_a","red_b"}),"video":video_url(p.video)})
        if row is None:
            row = ensure_bracket(session, t, modality)
        save_competition_state(session, row, state)
        row.revision += 1
        session.commit(); session.refresh(row)
        state = load_competition_state(session, t, modality, points)[1]
    except engine.PairingAuthorizationRequired as error:
        session.rollback(); raise HTTPException(409, {"code": "PAIRING_AUTHORIZATION_REQUIRED", "message": "Pairing authorization required"}) from error
    except engine.CompetitionError as error:
        session.rollback(); raise HTTPException(409,str(error)) from error
    return projection(t, settings, row, state, True)
