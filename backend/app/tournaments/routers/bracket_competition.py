"""Sporting projection and admin-only competition operations."""
from copy import deepcopy
from typing import Annotated, Literal
from urllib.parse import urlparse
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.auth.dependencies import get_current_user, require_admin
from app.auth.models import AnonymousUser, User
from app.core.db.session import get_session
from app.core.files import FileStorage, get_file_storage
from app.tournaments.models import TournamentDocument
from app.tournaments.models.tournament_product import TournamentProduct
from app.karlmart.catalog.models.product import Product
from app.tournaments.services.competition_participants import prepare_participants
from app.tournaments.services import production_registrations as prod
from app.tournaments.models.bracket_competition import BracketCompetition
from app.tournaments.models.tournament_registration import TournamentRegistration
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
    seconds: int | None = Field(default=None, ge=0, le=120)


class ManualParticipant(StrictModel):
    name: str = Field(min_length=1, max_length=200)
    club: str = Field(min_length=1, max_length=200)


class Action(StrictModel):
    revision: int = Field(ge=0)
    action: Literal["add", "import", "import_csv", "active", "generate_round", "edit_pairing", "generate_finals", "generate_ties", "publish_round", "close_round", "save_match", "video", "publish_results"]
    name: str = Field(default="", max_length=200)
    club: str = Field(default="", max_length=200)
    experience: int = Field(default=0, ge=0, le=100)
    registration_ids: list[int] = Field(default_factory=list, max_length=60)
    pass_ids: list[int] = Field(default_factory=list, max_length=60)
    source_tournament_id: int | None = Field(default=None, gt=0)
    competitors: list[ManualParticipant] = Field(default_factory=list, max_length=60)
    participant_id: str = ""
    active: bool = True
    publication_authorized: bool = False
    allow_rematches: bool = Field(default=False, strict=True)
    pairing_seed: str | None = Field(default=None, min_length=1, max_length=128)
    pairs: list[tuple[str, str]] = Field(default_factory=list, max_length=30)
    bye: str | None = None
    phase: Literal["rounds", "finals", "qualification_ties", "final_ties"] = "rounds"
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


def competition_options(tournament):
    settings = getattr(tournament, "bracket_settings", None) or {}
    return settings.get("modalities", [])


def current(session, tournament_id, modality):
    return session.scalar(select(BracketCompetition).where(BracketCompetition.tournament_id == tournament_id, BracketCompetition.modality == modality))


def video_url(value):
    value = value.strip()
    if not value: return ""
    parsed = urlparse(value)
    if parsed.scheme != "https" or parsed.netloc.lower() not in {"youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be"}:
        engine.fail("Informe um link HTTPS do YouTube.")
    return value


def projection(tournament, row, state, staff=False):
    safe = deepcopy(state)
    # The feasibility certificate is not an actual future fixture list.
    safe.pop("swiss_plan", None)
    if staff:
        engine.update_round_target(safe)
    for phase in ("qualification_ties", "final_ties"): safe.setdefault(phase, [])
    if not staff:
        safe["participants"] = [{"id": p["id"], "name": p["name"], "club": p["club"], "active": p["active"]} for p in safe["participants"]] if safe["published"] else []
        for phase in ("rounds", "finals", "qualification_ties", "final_ties"):
            safe[phase] = [r for r in safe[phase] if r["published"]]
            for r in safe[phase]:
                r.pop("pairing", None)
    else:
        for p in safe["participants"]: p.pop("publication_authorized", None)
    final_rows=engine.standings(safe,"finals")
    if safe["completed"]:
        final_rows.sort(key=lambda r:safe["final_order"].index(r["id"]))
    return {"tournament": {"id": tournament.id, "name": tournament.name, "description": tournament.description, "location": tournament.location},
            "modalities": competition_options(tournament), "revision": row.revision if row else 0,
            "state": safe, "standings": engine.standings(safe), "final_standings": final_rows,
            "round_standings": {f"{phase}-{r['number']}": [entry for entry in engine.standings({**safe,phase:[r]},phase) if entry["id"] in ({r["bye"]} | {i for m in r["matches"] for i in (m["a"],m["b"])})] for phase in ("rounds","finals","qualification_ties","final_ties") for r in safe[phase]}}


def points_for(tournament, modality):
    for option in competition_options(tournament):
        if option["modality"] == modality: return option["points"]
    raise HTTPException(404, "Modalidade não configurada neste torneio.")


@router.get("/api/tournaments/{tournament_id}/competition")
def overview(tournament_id: int, session: DB, user: Viewer):
    t = load_visible_tournament(session, tournament_id, user)
    return {"id": t.id,"name":t.name,"description":t.description,"location":t.location,"starts_at":t.starts_at,"modalities":competition_options(t)}


@router.get("/api/tournaments/{tournament_id}/competition-cover")
def competition_cover(tournament_id: int, session: DB, user: Viewer,
                      storage: Annotated[FileStorage, Depends(get_file_storage)]):
    # Public cover only; do not expose other additional documents or old versions.
    load_visible_tournament(session, tournament_id, user)
    documents = session.scalars(select(TournamentDocument).where(
        TournamentDocument.tournament_id == tournament_id,
        TournamentDocument.purpose.is_(None),
        TournamentDocument.is_current.is_(True),
        TournamentDocument.title == "Capa do torneio",
    )).all()
    if len(documents) != 1 or documents[0].current_version is None:
        return {"url": None}
    file = documents[0].current_version.archive.file
    if file.content_type not in ("image/png", "image/jpeg"):
        return {"url": None}
    return {"url": storage.create_presigned_get_url(file.storage_key, expires_in=900)}


@router.get("/api/tournaments/{tournament_id}/competition/{modality}")
def public_competition(tournament_id: int, modality: str, session: DB, user: Viewer):
    t = load_visible_tournament(session,tournament_id,user)
    row = current(session,tournament_id,modality)
    return projection(t,row,row.state if row else engine.new_state(points_for(t,modality)))


@router.get("/api/staff/tournaments/{tournament_id}/competition/{modality}")
def staff_competition(tournament_id: int, modality: str, session: DB, admin: Admin):
    t = load_visible_tournament(session,tournament_id,admin)
    row = current(session,tournament_id,modality)
    return projection(t,row,row.state if row else engine.new_state(points_for(t,modality)),True)


@router.get("/api/staff/tournaments/{tournament_id}/competition-registration-sources")
def registration_sources(tournament_id: int, session: DB, admin: Admin):
    load_visible_tournament(session, tournament_id, admin)
    if not prod.enabled():
        return {"enabled": False, "tournaments": []}
    try:
        return {"enabled": True, "tournaments": prod.tournaments()}
    except prod.ProductionRosterError as error:
        raise HTTPException(502, str(error)) from error


@router.get("/api/staff/tournaments/{tournament_id}/competition-registrations")
def eligible_registrations(tournament_id: int, session: DB, admin: Admin, source_tournament_id: int | None = None):
    load_visible_tournament(session,tournament_id,admin)
    if source_tournament_id is not None:
        if source_tournament_id <= 0:
            raise HTTPException(422, "Torneio de origem inválido.")
        try:
            return [{key: row[key] for key in ("id", "name", "club", "pass_id", "pass_name", "registration_status")}
                    for row in prod.registrations(source_tournament_id)]
        except prod.ProductionRosterError as error:
            raise HTTPException(502, str(error)) from error
    rows = session.execute(
        select(TournamentRegistration, TournamentProduct.id, Product.name)
        .join(TournamentProduct, TournamentRegistration.tournament_product_id == TournamentProduct.id)
        .join(Product, TournamentProduct.product_id == Product.id)
        .where(
            TournamentRegistration.tournament_id == tournament_id,
            TournamentRegistration.registration_status != "cancelled",
            TournamentProduct.tournament_id == tournament_id,
        )
        .order_by(Product.name, TournamentRegistration.full_name)
    ).all()
    return [
        {"id": r.id, "name": r.social_name or r.full_name,
         "club": r.school_or_team_name or "", "pass_id": pass_id,
         "pass_name": pass_name, "registration_status": r.registration_status}
        for r, pass_id, pass_name in rows
    ]


@router.post("/api/staff/tournaments/{tournament_id}/competition/{modality}/actions")
def mutate(tournament_id: int, modality: str, payload: Action, session: DB, admin: Admin):
    # All mutations of this tournament serialize, including first creation.
    t=load_visible_tournament(session,tournament_id,admin,lock=True)
    points=points_for(t,modality)
    settings=getattr(t,"bracket_settings",None) or {}
    if (settings.get("pool_format"),settings.get("elimination_format")) != ("swiss","round_robin"):
        raise HTTPException(409,"Configure a fase classificatória suíça e a fase final todos contra todos.")
    row=current(session,tournament_id,modality)
    if payload.revision != (row.revision if row else 0): raise HTTPException(409,"Os dados mudaram. Atualize a página antes de tentar novamente.")
    state=deepcopy(row.state) if row else engine.new_state(points)
    for phase in ("qualification_ties", "final_ties"): state.setdefault(phase, [])
    p=payload; action=p.action
    try:
        if state["completed"] and action!="video": engine.fail("Resultados finais publicados. Alterações esportivas estão bloqueadas.")
        if action in ("add", "import", "import_csv"):
            if state["rounds"]:
                engine.fail("A lista de atletas está bloqueada após gerar a primeira rodada.")
            if action == "add":
                entries = [(None, p.name, p.club, p.experience)]
            elif action == "import_csv":
                entries = [(None, item.name, item.club, 0) for item in p.competitors]
            else:
                if not p.pass_ids or not p.registration_ids:
                    engine.fail("Selecione os passes e as inscrições que deseja importar.")
                if p.source_tournament_id is not None:
                    try:
                        regs = prod.registrations(p.source_tournament_id, p.registration_ids, p.pass_ids)
                    except prod.ProductionRosterError as error:
                        raise HTTPException(502, str(error)) from error
                    if {r["id"] for r in regs} != set(p.registration_ids):
                        engine.fail("Uma inscrição do krb-prod foi cancelada ou não pertence aos passes selecionados.")
                    entries = prod.entries(regs)
                else:
                    regs = session.scalars(
                        select(TournamentRegistration)
                        .join(TournamentProduct, TournamentRegistration.tournament_product_id == TournamentProduct.id)
                        .where(
                            TournamentRegistration.tournament_id == tournament_id,
                            TournamentRegistration.registration_status != "cancelled",
                            TournamentRegistration.id.in_(p.registration_ids),
                            TournamentProduct.tournament_id == tournament_id,
                            TournamentProduct.id.in_(p.pass_ids),
                        )
                    ).all()
                    if len(regs) != len(set(p.registration_ids)):
                        engine.fail("Uma inscrição foi cancelada ou não pertence a este torneio e aos passes selecionados.")
                    from datetime import date
                    entries = [
                        (r.id, r.social_name or r.full_name, r.school_or_team_name or "",
                         max(0, date.today().year - r.hema_started_year) if r.hema_started_year else 0)
                        for r in regs
                    ]
            capacity = min(t.competitor_capacity if t.competitor_capacity is not None else 60, 60)
            try:
                additions = prepare_participants(state["participants"], entries, capacity)
            except ValueError as error:
                engine.fail(str(error))
            state["participants"].extend(additions)
        elif action=="active":
            if state["finals"] or state["qualification_ties"]: engine.fail("Alterações de presença após os desempates exigem revisão da organização.")
            if state["rounds"] and not state["rounds"][-1]["closed"]: engine.fail("Encerre a rodada antes de alterar presença.")
            person=next((x for x in state["participants"] if x["id"]==p.participant_id),None)
            if not person: engine.fail("Atleta não encontrado.")
            person["active"]=p.active
            engine.update_round_target(state)
        elif action=="generate_round":
            engine.generate_round(state, allow_rematches=p.allow_rematches, actor=str(admin.id), seed=p.pairing_seed)
        elif action=="edit_pairing":
            if p.phase != "rounds": engine.fail("A revisão de pareamentos é exclusiva da classificatória.")
            engine.edit_pairing(state, p.round_number, p.pairs, p.bye,
                                allow_rematches=p.allow_rematches, actor=str(admin.id))
        elif action=="generate_finals": engine.generate_finals(state)
        elif action=="generate_ties":
            if p.phase not in ("rounds","finals"): engine.fail("Fase inválida para desempate.")
            if p.phase=="rounds" and state["finals"]: engine.fail("A fase final já foi gerada.")
            engine.generate_ties(state,p.phase)
        elif action=="publish_results": engine.publish_results(state)
        else:
            r=next((x for x in state[p.phase] if x["number"]==p.round_number),None)
            if not r: engine.fail("Rodada não encontrada.")
            if p.phase != "rounds" and action in ("publish_round","close_round","save_match") and any(not prior["closed"] for prior in state[p.phase] if prior["number"]<r["number"]):
                engine.fail("Encerre a rodada final anterior primeiro.")
            if action=="publish_round":
                if not p.publication_authorized: engine.fail("Confirme a autorização para publicar nomes e resultados.")
                if p.phase == "rounds": engine.validate_pairing_publication(state, r)
                r["published"]=True; state["published"]=True
            elif action=="close_round":
                if not r["published"] or not all(m["confirmed"] for m in r["matches"]): engine.fail("Publique a rodada e confirme todas as lutas.")
                r["closed"]=True
                if p.phase == "rounds": engine.update_round_target(state)
            else:
                m=next((x for x in r["matches"] if x["id"]==p.match_id),None)
                if not m: engine.fail("Luta não encontrada.")
                if action=="video":
                    if p.video and not p.publication_authorized: engine.fail("Confirme a autorização de divulgação do vídeo.")
                    m["video"]=video_url(p.video)
                elif action=="save_match":
                    if m["confirmed"]: engine.fail("Resultado confirmado. O placar e os assaltos estão bloqueados.")
                    if not r["published"] or r["closed"]: engine.fail("A rodada precisa estar publicada e aberta.")
                    if p.video and not p.publication_authorized and p.video!=m["video"]: engine.fail("Confirme a autorização de divulgação do vídeo.")
                    engine.score_match(state,m,{**p.model_dump(include={"assaults","time_expired","confirmed","outcome","yellow_a","yellow_b","red_a","red_b"}),"video":video_url(p.video)})
        if not row:
            row=BracketCompetition(tournament_id=tournament_id,modality=modality,revision=0,state=state); session.add(row)
        row.state=state; row.revision+=1
        session.commit(); session.refresh(row)
    except engine.PairingAuthorizationRequired as error:
        session.rollback(); raise HTTPException(409, {"code": "PAIRING_AUTHORIZATION_REQUIRED", "message": str(error)}) from error
    except engine.CompetitionError as error:
        session.rollback(); raise HTTPException(409,str(error)) from error
    return projection(t,row,row.state,True)
