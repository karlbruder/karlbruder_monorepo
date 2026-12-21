"""Persist and project tournament sporting configuration."""

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.tournaments.exceptions import RegistrationConflictError
from app.tournaments.models import Bracket, Discipline, Tournament, TournamentArena, TournamentDiscipline
from app.tournaments.schemas import BracketSettings

DISCIPLINE_SLUGS = (
    "longsword",
    "sabre",
    "rapier",
    "rapier_dagger",
    "singlestick",
    "sword_buckler",
    "sidesword",
)


def ensure_discipline_catalog(session: Session) -> dict[str, Discipline]:
    existing = {
        row.slug: row
        for row in session.scalars(select(Discipline)).all()
    }
    for slug in DISCIPLINE_SLUGS:
        if slug not in existing:
            row = Discipline(slug=slug)
            session.add(row)
            existing[slug] = row
    session.flush()
    return existing


def load_bracket_settings(session: Session, tournament: Tournament) -> dict | None:
    disciplines = session.execute(
        select(TournamentDiscipline, Discipline.slug)
        .join(Discipline, Discipline.id == TournamentDiscipline.discipline_id)
        .where(TournamentDiscipline.tournament_id == tournament.id)
        .order_by(TournamentDiscipline.id)
    ).all()
    if not disciplines:
        return None
    first = disciplines[0][0]
    arenas = session.scalars(
        select(TournamentArena)
        .where(TournamentArena.tournament_id == tournament.id)
        .order_by(TournamentArena.number)
    ).all()
    return {
        "scoring": {
            "method": first.scoring_method,
            "double_enabled": first.scoring_double_enabled,
            "control_points": {
                "mode": first.control_points_mode,
                "value": first.control_points_value,
            },
        },
        "modalities": [
            {
                "modality": slug,
                "points": {
                    "limbs": row.points_limbs,
                    "torso": row.points_torso,
                    "head": row.points_head,
                },
                "match_time_limit_seconds": row.match_time_limit_seconds,
            }
            for row, slug in disciplines
        ],
        "qualification_format": first.qualification_format,
        "finals_format": first.finals_format,
        "arenas": [
            {"number": arena.number, "school": arena.school, "judge_name": arena.judge_name}
            for arena in arenas
        ],
    }


def tournament_discipline_has_bracket(session: Session, tournament_discipline_id: int) -> bool:
    return session.scalar(
        select(Bracket.id).where(Bracket.tournament_discipline_id == tournament_discipline_id)
    ) is not None


def reject_removing_started_discipline(session: Session, tournament_discipline: TournamentDiscipline) -> None:
    if tournament_discipline_has_bracket(session, tournament_discipline.id):
        raise RegistrationConflictError(
            "A discipline with a started bracket cannot be removed from tournament settings."
        )


def replace_bracket_settings(session: Session, tournament: Tournament, settings: dict | BracketSettings | None) -> None:
    if settings is None:
        existing = session.scalars(
            select(TournamentDiscipline).where(TournamentDiscipline.tournament_id == tournament.id)
        ).all()
        for row in existing:
            reject_removing_started_discipline(session, row)
        session.execute(delete(TournamentArena).where(TournamentArena.tournament_id == tournament.id))
        session.execute(delete(TournamentDiscipline).where(TournamentDiscipline.tournament_id == tournament.id))
        session.flush()
        return

    payload = settings.model_dump() if isinstance(settings, BracketSettings) else settings
    catalog = ensure_discipline_catalog(session)
    scoring = payload.get("scoring") or {}
    control = scoring.get("control_points") or {}
    qualification_format = payload["qualification_format"]
    finals_format = payload["finals_format"]

    session.execute(delete(TournamentArena).where(TournamentArena.tournament_id == tournament.id))
    for arena in payload.get("arenas") or []:
        session.add(TournamentArena(
            tournament_id=tournament.id,
            number=arena["number"],
            school=arena.get("school") or "",
            judge_name=arena.get("judge_name") or "",
        ))

    existing = {
        row.discipline_id: row
        for row in session.scalars(
            select(TournamentDiscipline).where(TournamentDiscipline.tournament_id == tournament.id)
        )
    }
    kept_ids = set()
    for modality in payload["modalities"]:
        discipline = catalog[modality["modality"]]
        points = modality["points"]
        duration = modality.get("match_time_limit_seconds", 180)
        row = existing.get(discipline.id)
        values = {
            "points_limbs": points["limbs"],
            "points_torso": points["torso"],
            "points_head": points["head"],
            "match_time_limit_seconds": duration,
            "qualification_format": qualification_format,
            "finals_format": finals_format,
            "scoring_method": scoring.get("method", "clean"),
            "scoring_double_enabled": bool(scoring.get("double_enabled", False)),
            "control_points_mode": control.get("mode", "specific"),
            "control_points_value": control.get("value", 3),
        }
        if row is None:
            row = TournamentDiscipline(
                tournament_id=tournament.id,
                discipline_id=discipline.id,
                **values,
            )
            session.add(row)
        else:
            for name, value in values.items():
                setattr(row, name, value)
        kept_ids.add(discipline.id)
    for discipline_id, row in existing.items():
        if discipline_id not in kept_ids:
            reject_removing_started_discipline(session, row)
            session.delete(row)
    session.flush()


def tournament_discipline_for_slug(session: Session, tournament_id: int, slug: str) -> TournamentDiscipline | None:
    return session.scalar(
        select(TournamentDiscipline)
        .join(Discipline, Discipline.id == TournamentDiscipline.discipline_id)
        .where(TournamentDiscipline.tournament_id == tournament_id, Discipline.slug == slug)
    )
