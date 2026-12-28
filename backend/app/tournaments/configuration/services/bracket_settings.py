"""Persist and project tournament sporting configuration."""

from sqlalchemy import delete, select, func
from sqlalchemy.orm import Session

from app.tournaments.exceptions import RegistrationConflictError
from app.tournaments.brackets.models import Bracket, Competitor
from app.tournaments.configuration.models import (
    Discipline,
    TournamentArena,
    TournamentBracketSettings,
    TournamentDisciplineRules,
    TournamentDiscipline,
)
from app.tournaments.models import Tournament
from app.tournaments.offerings.models import TournamentProductDiscipline
from app.tournaments.registrations.models import TournamentDisciplineEntry
from app.tournaments.configuration.schemas.bracket_settings import BracketSettings
from app.tournaments.configuration.schemas.bracket_settings import BracketSettingsRecord

DISCIPLINE_SLUGS = (
    "longsword",
    "sabre",
    "rapier",
    "rapier_dagger",
    "singlestick",
    "sword_buckler",
    "sidesword",
)


def ensure_disciplines_exist(session: Session) -> dict[str, Discipline]:
    existing = {row.slug: row for row in session.scalars(select(Discipline)).all()}
    for slug in DISCIPLINE_SLUGS:
        if slug not in existing:
            row = Discipline(slug=slug)
            session.add(row)
            existing[slug] = row
    session.flush()
    return existing


def load_bracket_settings(session: Session, tournament: Tournament) -> BracketSettingsRecord | None:
    disciplines = session.execute(
        select(TournamentDiscipline, Discipline.slug)
        .join(Discipline, Discipline.id == TournamentDiscipline.discipline_id)
        .where(TournamentDiscipline.tournament_id == tournament.id)
        .order_by(TournamentDiscipline.id)
    ).all()
    if not disciplines:
        return None
    shared = tournament.bracket_settings
    assert shared is not None
    first = disciplines[0][0].rules
    arenas = session.scalars(
        select(TournamentArena)
        .where(TournamentArena.tournament_id == tournament.id)
        .order_by(TournamentArena.number)
    ).all()
    return {
        "avoid_club_opponents": shared.avoid_club_opponents,
        "avoid_club_judges": shared.avoid_club_judges,
        "scoring": {
            "method": first.scoring_method,
            "double_enabled": first.scoring_double_enabled,
            "control_points": {
                "mode": first.control_points_mode,
                "value": first.control_points_value,
            },
        },
        "disciplines": [
            {
                "discipline": slug,
                "competitor_capacity": row.competitor_capacity,
                "control_points": row.rules.control_points_value,
                "max_exchanges_per_match": row.rules.max_exchanges_per_match,
                "max_exchanges_per_match_by_phase": row.rules.max_exchanges_per_match_by_phase,
                "points": {
                    "limbs": row.rules.points_limbs,
                    "torso": row.rules.points_torso,
                    "head": row.rules.points_head,
                },
                "match_time_limit_seconds": row.rules.match_time_limit_seconds,
            }
            for row, slug in disciplines
        ],
        "qualification_format": shared.qualification_format,
        "finals_format": shared.finals_format,
        "arenas": [
            {
                "number": arena.number,
                "name": arena.name,
                "club": arena.club,
                "judge_name": arena.judge_name,
            }
            for arena in arenas
        ],
    }


def has_tournament_discipline_bracket(
    session: Session, tournament_discipline_id: int
) -> bool:
    return (
        session.scalar(
            select(Bracket.id).where(
                Bracket.tournament_discipline_id == tournament_discipline_id
            )
        )
        is not None
    )


def reject_removing_started_discipline(
    session: Session, tournament_discipline: TournamentDiscipline
) -> None:
    if session.scalar(
        select(TournamentProductDiscipline.id).where(
            TournamentProductDiscipline.tournament_discipline_id
            == tournament_discipline.id
        )
    ) or session.scalar(
        select(TournamentDisciplineEntry.id).where(
            TournamentDisciplineEntry.tournament_discipline_id
            == tournament_discipline.id
        )
    ):
        raise RegistrationConflictError("A discipline in use cannot be removed.")
    if has_tournament_discipline_bracket(session, tournament_discipline.id):
        raise RegistrationConflictError(
            "A discipline with a started bracket cannot be removed from tournament settings."
        )


def replace_bracket_settings(
    session: Session, tournament: Tournament, settings: BracketSettingsRecord | BracketSettings | None
) -> None:
    if settings is None:
        tournament.bracket_settings = None
        configured = session.scalars(
            select(TournamentDiscipline).where(
                TournamentDiscipline.tournament_id == tournament.id
            )
        ).all()
        for configured_row in configured:
            reject_removing_started_discipline(session, configured_row)
        session.execute(
            delete(TournamentArena).where(
                TournamentArena.tournament_id == tournament.id
            )
        )
        session.execute(
            delete(TournamentDiscipline).where(
                TournamentDiscipline.tournament_id == tournament.id
            )
        )
        session.flush()
        return

    payload = (
        settings.model_dump(exclude_unset=True)
        if isinstance(settings, BracketSettings)
        else settings
    )
    shared = tournament.bracket_settings
    if shared is None:
        shared = tournament.bracket_settings = TournamentBracketSettings()
    shared.avoid_club_opponents = payload.get("avoid_club_opponents", False)
    shared.avoid_club_judges = payload.get("avoid_club_judges", False)
    scoring = payload.get("scoring") or {}
    control = scoring.get("control_points") or {}
    shared.qualification_format = payload.get("qualification_format", "swiss")
    shared.finals_format = payload.get("finals_format", "round_robin")
    catalog = ensure_disciplines_exist(session)

    session.execute(
        delete(TournamentArena).where(TournamentArena.tournament_id == tournament.id)
    )
    for arena in payload.get("arenas") or []:
        session.add(
            TournamentArena(
                tournament_id=tournament.id,
                number=arena["number"],
                name=arena.get("name", ""),
                club=arena.get("club") or "",
                judge_name=arena.get("judge_name") or "",
            )
        )

    existing = {
        row.discipline_id: row
        for row in session.scalars(
            select(TournamentDiscipline).where(
                TournamentDiscipline.tournament_id == tournament.id
            )
        )
    }
    kept_ids = set()
    for discipline_settings in payload["disciplines"]:
        discipline = catalog[discipline_settings["discipline"]]
        points = discipline_settings.get("points", {"limbs": 1, "torso": 2, "head": 3})
        duration = discipline_settings.get("match_time_limit_seconds", 180)
        row = existing.get(discipline.id)
        capacity = discipline_settings.get(
            "competitor_capacity", row.competitor_capacity if row else None
        )
        if row and capacity is not None:
            occupied = session.scalars(
                select(func.count())
                .select_from(TournamentDisciplineEntry)
                .where(
                    TournamentDisciplineEntry.tournament_discipline_id == row.id,
                    TournamentDisciplineEntry.status == "confirmed",
                )
            ).one()
            active = session.scalars(
                select(func.count(Competitor.id))
                .join(Bracket, Bracket.id == Competitor.bracket_id)
                .where(
                    Bracket.tournament_discipline_id == row.id,
                    Competitor.active.is_(True),
                )
            ).one()
            if capacity < active:
                raise RegistrationConflictError(
                    "Capacity cannot be below the active roster"
                )
            if capacity < occupied:
                raise RegistrationConflictError(
                    "Capacity cannot be below confirmed participation"
                )
        values = {
            "max_exchanges_per_match": discipline_settings.get("max_exchanges_per_match", 7),
            "max_exchanges_per_match_by_phase": discipline_settings.get(
                "max_exchanges_per_match_by_phase", {}
            ),
            "points_limbs": points["limbs"],
            "points_torso": points["torso"],
            "points_head": points["head"],
            "match_time_limit_seconds": duration,
            "scoring_method": scoring.get("method", "clean"),
            "scoring_double_enabled": bool(scoring.get("double_enabled", False)),
            "control_points_mode": control.get("mode", "specific"),
            "control_points_value": discipline_settings.get(
                "control_points", control.get("value", 3)
            ),
        }
        if row is None:
            row = TournamentDiscipline(
                tournament_id=tournament.id,
                discipline_id=discipline.id,
                competitor_capacity=capacity,
                rules=TournamentDisciplineRules(**values),
            )
            session.add(row)
        else:
            row.competitor_capacity = capacity
            for name, value in values.items():
                setattr(row.rules, name, value)
        kept_ids.add(discipline.id)
    for discipline_id, row in existing.items():
        if discipline_id not in kept_ids:
            reject_removing_started_discipline(session, row)
            session.delete(row)
    session.flush()
    session.expire(tournament, ["disciplines"])


def find_tournament_discipline_by_slug(
    session: Session, tournament_id: int, slug: str
) -> TournamentDiscipline | None:
    return session.scalar(
        select(TournamentDiscipline)
        .join(Discipline, Discipline.id == TournamentDiscipline.discipline_id)
        .where(
            TournamentDiscipline.tournament_id == tournament_id, Discipline.slug == slug
        )
    )
