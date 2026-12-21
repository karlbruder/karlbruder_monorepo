"""Load and save bracket sporting state from relational tables."""

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.tournaments.models import (
    Bracket,
    CompetitionRound,
    Competitor,
    Match,
    MatchExchange,
    Phase,
    RoundArena,
    Tournament,
    TournamentDiscipline,
    TournamentRegistration,
)
from app.tournaments.services.bracket_settings import tournament_discipline_for_slug
from app.tournaments.services import bracket_competition as engine

PHASE_KINDS = ("qualification", "finals", "qualification_ties", "final_ties")


def tournament_is_finished(session: Session, tournament_id: int) -> bool:
    disciplines = session.scalars(
        select(TournamentDiscipline).where(TournamentDiscipline.tournament_id == tournament_id)
    ).all()
    if not disciplines:
        return False
    brackets = session.scalars(
        select(Bracket).where(Bracket.tournament_discipline_id.in_([row.id for row in disciplines]))
    ).all()
    if len(brackets) != len(disciplines):
        return False
    return all(bracket.completed for bracket in brackets)


def load_bracket(session: Session, tournament_id: int, modality: str) -> Bracket | None:
    tournament_discipline = tournament_discipline_for_slug(session, tournament_id, modality)
    if tournament_discipline is None:
        return None
    return session.scalar(select(Bracket).where(Bracket.tournament_discipline_id == tournament_discipline.id))


def ensure_bracket(session: Session, tournament: Tournament, modality: str) -> Bracket:
    tournament_discipline = tournament_discipline_for_slug(session, tournament.id, modality)
    if tournament_discipline is None:
        raise engine.CompetitionError("This discipline is not configured for the tournament.")
    bracket = session.scalar(select(Bracket).where(Bracket.tournament_discipline_id == tournament_discipline.id))
    if bracket is None:
        bracket = Bracket(tournament_discipline_id=tournament_discipline.id, revision=0)
        session.add(bracket)
        session.flush()
    return bracket


def load_competition_state(session: Session, tournament: Tournament, modality: str, points: dict) -> tuple[Bracket | None, dict]:
    bracket = load_bracket(session, tournament.id, modality)
    if bracket is None:
        return None, engine.new_state(points)
    return bracket, _state_from_bracket(session, bracket, points)


def freeze_published_round_settings(round_data: dict, points: dict, match_time_limit_seconds: int) -> None:
    if round_data.get("points") is None:
        round_data["points"] = {
            "limbs": points["limbs"],
            "torso": points["torso"],
            "head": points["head"],
        }
    if round_data.get("match_time_limit_seconds") is None:
        round_data["match_time_limit_seconds"] = match_time_limit_seconds


def save_competition_state(session: Session, bracket: Bracket, state: dict) -> None:
    discipline = session.get(TournamentDiscipline, bracket.tournament_discipline_id)
    current_points = {
        "limbs": discipline.points_limbs,
        "torso": discipline.points_torso,
        "head": discipline.points_head,
    }
    for kind in PHASE_KINDS:
        for round_data in state.get(kind) or []:
            if round_data.get("published"):
                freeze_published_round_settings(
                    round_data, current_points, discipline.match_time_limit_seconds
                )
    bracket.completed = bool(state.get("completed"))
    bracket.published = bool(state.get("published"))
    bracket.round_count = state.get("round_count")
    bracket.configured_round_count = state.get("configured_round_count")
    bracket.qualification_field_size = state.get("qualification_field_size")
    bracket.swiss_plan = state.get("swiss_plan")
    bracket.qualification_early_finish = state.get("qualification_early_finish")
    bracket.final_order = state.get("final_order")
    _save_competitors(session, bracket, state)
    _replace_phases(session, bracket, state)
    session.flush()


def _state_from_bracket(session: Session, bracket: Bracket, points: dict) -> dict:
    state = engine.new_state(points)
    competitors = session.scalars(
        select(Competitor)
        .where(Competitor.bracket_id == bracket.id)
        .order_by(Competitor.id)
    ).all()
    state["participants"] = [
        {
            "id": row.id,
            "registration_id": row.registration_id,
            "name": row.display_name,
            "club": row.club,
            "experience": row.experience,
            "experience_known": row.experience_known,
            "active": row.active,
        }
        for row in competitors
    ]
    phases = {
        phase.kind: phase
        for phase in session.scalars(select(Phase).where(Phase.bracket_id == bracket.id))
    }
    for kind in PHASE_KINDS:
        phase = phases.get(kind)
        state[kind] = _rounds_from_phase(session, phase) if phase is not None else []
    state["round_count"] = bracket.round_count
    if bracket.configured_round_count is not None:
        state["configured_round_count"] = bracket.configured_round_count
    if bracket.qualification_field_size is not None:
        state["qualification_field_size"] = bracket.qualification_field_size
    if bracket.swiss_plan is not None:
        state["swiss_plan"] = bracket.swiss_plan
    if bracket.qualification_early_finish is not None:
        state["qualification_early_finish"] = bracket.qualification_early_finish
    if bracket.final_order is not None:
        state["final_order"] = bracket.final_order
    state["completed"] = bracket.completed
    state["published"] = bracket.published
    return state


def _rounds_from_phase(session: Session, phase: Phase) -> list[dict]:
    rounds = session.scalars(
        select(CompetitionRound)
        .where(CompetitionRound.phase_id == phase.id)
        .order_by(CompetitionRound.number)
    ).all()
    result = []
    for round_row in rounds:
        arenas = session.scalars(
            select(RoundArena).where(RoundArena.round_id == round_row.id).order_by(RoundArena.id)
        ).all()
        matches = session.scalars(
            select(Match).where(Match.round_id == round_row.id).order_by(Match.id)
        ).all()
        round_data = {
            "number": round_row.number,
            "bye": round_row.bye_competitor_id,
            "closed": round_row.closed,
            "published": round_row.published,
            "matches": [_match_from_row(session, match) for match in matches],
        }
        if round_row.pairing is not None:
            round_data["pairing"] = round_row.pairing
        if round_row.points_limbs is not None:
            round_data["points"] = {
                "limbs": round_row.points_limbs,
                "torso": round_row.points_torso,
                "head": round_row.points_head,
            }
        if round_row.match_time_limit_seconds is not None:
            round_data["match_time_limit_seconds"] = round_row.match_time_limit_seconds
        if arenas:
            round_data["arenas"] = [
                {"number": arena.number, "school": arena.school, "judge_name": arena.judge_name}
                for arena in arenas
            ]
        result.append(round_data)
    return result


def _match_from_row(session: Session, match: Match) -> dict:
    exchanges = session.scalars(
        select(MatchExchange).where(MatchExchange.match_id == match.id).order_by(MatchExchange.number)
    ).all()
    data = {
        "id": match.public_id,
        "a": match.competitor_a_id,
        "b": match.competitor_b_id,
        "assaults": [
            {
                "side": exchange.side,
                "kind": exchange.kind,
                "seconds": exchange.seconds,
                "points": exchange.points,
                "number": exchange.number,
            }
            for exchange in exchanges
        ],
        "score_a": match.score_a,
        "score_b": match.score_b,
        "confirmed": match.confirmed,
        "video": match.video,
        "outcome": match.outcome,
        "first_blood": match.first_blood_competitor_id,
        "yellow_a": match.yellow_a,
        "yellow_b": match.yellow_b,
        "red_a": match.red_a,
        "red_b": match.red_b,
    }
    if match.time_expired:
        data["time_expired"] = True
    if match.arena_number is not None:
        data["arena_number"] = match.arena_number
    if match.judge_school_conflict_count is not None:
        data["judge_school_conflict_count"] = match.judge_school_conflict_count
    if match.judge_or_competitor_school_missing is not None:
        data["judge_or_competitor_school_missing"] = match.judge_or_competitor_school_missing
    return data


def _mapped_competitor_id(value, id_map: dict):
    if value is None:
        return None
    return id_map.get(value, value)


def _remap_pairs(pairs, id_map: dict):
    return [
        [_mapped_competitor_id(first, id_map), _mapped_competitor_id(second, id_map)]
        for first, second in pairs
    ]


def _remap_pairing_block(block, id_map: dict) -> None:
    if not isinstance(block, dict):
        return
    if "pairs" in block:
        block["pairs"] = _remap_pairs(block["pairs"], id_map)
    if "bye" in block:
        block["bye"] = _mapped_competitor_id(block.get("bye"), id_map)
    if "generated" in block:
        _remap_pairing_block(block["generated"], id_map)
    if "certificate" in block:
        for item in block["certificate"] or []:
            _remap_pairing_block(item, id_map)
    pairing_input = block.get("input")
    if isinstance(pairing_input, dict):
        if "active_ids" in pairing_input:
            pairing_input["active_ids"] = [
                _mapped_competitor_id(competitor_id, id_map)
                for competitor_id in pairing_input["active_ids"]
            ]
        for key in ("previous", "edge_costs", "school_conflicts"):
            if key not in pairing_input:
                continue
            remapped = []
            for item in pairing_input[key]:
                if key == "school_conflicts":
                    remapped.append([
                        _mapped_competitor_id(item[0], id_map),
                        _mapped_competitor_id(item[1], id_map),
                    ])
                else:
                    remapped.append([
                        [
                            _mapped_competitor_id(item[0][0], id_map),
                            _mapped_competitor_id(item[0][1], id_map),
                        ],
                        item[1],
                    ])
            pairing_input[key] = remapped
        for key in ("deficits", "byes"):
            if key in pairing_input and isinstance(pairing_input[key], dict):
                pairing_input[key] = {
                    _mapped_competitor_id(competitor_id, id_map): value
                    for competitor_id, value in pairing_input[key].items()
                }


def _remap_competitor_ids(state: dict, id_map: dict) -> None:
    if not id_map:
        return
    if state.get("final_order"):
        state["final_order"] = [
            _mapped_competitor_id(competitor_id, id_map)
            for competitor_id in state["final_order"]
        ]
    if state.get("swiss_plan"):
        for item in state["swiss_plan"]:
            _remap_pairing_block(item, id_map)
    for kind in PHASE_KINDS:
        for round_data in state.get(kind) or []:
            round_data["bye"] = _mapped_competitor_id(round_data.get("bye"), id_map)
            for match in round_data.get("matches") or []:
                match["a"] = _mapped_competitor_id(match["a"], id_map)
                match["b"] = _mapped_competitor_id(match["b"], id_map)
                match["first_blood"] = _mapped_competitor_id(match.get("first_blood"), id_map)
            if round_data.get("pairing"):
                _remap_pairing_block(round_data["pairing"], id_map)
                for edit in round_data["pairing"].get("edits") or []:
                    _remap_pairing_block(edit.get("before"), id_map)
                    _remap_pairing_block(edit.get("after"), id_map)
                    for item in edit.get("certificate") or []:
                        _remap_pairing_block(item, id_map)


def _save_competitors(session: Session, bracket: Bracket, state: dict) -> dict:
    participants = state.get("participants") or []
    existing = {
        row.id: row
        for row in session.scalars(select(Competitor).where(Competitor.bracket_id == bracket.id))
    }
    registration_ids = [
        person["registration_id"]
        for person in participants
        if person.get("registration_id") is not None
    ]
    account_ids = {}
    if registration_ids:
        account_ids = {
            registration.id: registration.user_id
            for registration in session.scalars(
                select(TournamentRegistration).where(TournamentRegistration.id.in_(registration_ids))
            )
        }
    id_map = {}
    kept = set()
    for person in participants:
        current_id = person["id"]
        row = existing.get(current_id) if isinstance(current_id, int) else None
        if row is None:
            row = Competitor(
                bracket_id=bracket.id,
                display_name=person["name"],
                club=person.get("club") or "",
            )
            session.add(row)
            session.flush()
        row.registration_id = person.get("registration_id")
        row.user_id = account_ids.get(row.registration_id)
        row.display_name = person["name"]
        row.club = person.get("club") or ""
        row.experience = person.get("experience")
        row.experience_known = bool(person.get("experience_known", person.get("experience") is not None))
        row.active = bool(person.get("active", True))
        id_map[current_id] = row.id
        person["id"] = row.id
        kept.add(row.id)
    session.flush()
    for competitor_id, row in existing.items():
        if competitor_id not in kept:
            session.delete(row)
    session.flush()
    _remap_competitor_ids(state, id_map)
    return id_map


def _replace_phases(session: Session, bracket: Bracket, state: dict) -> None:
    phase_ids = list(session.scalars(select(Phase.id).where(Phase.bracket_id == bracket.id)))
    if phase_ids:
        round_ids = list(session.scalars(select(CompetitionRound.id).where(CompetitionRound.phase_id.in_(phase_ids))))
        if round_ids:
            match_ids = list(session.scalars(select(Match.id).where(Match.round_id.in_(round_ids))))
            if match_ids:
                session.execute(delete(MatchExchange).where(MatchExchange.match_id.in_(match_ids)))
                session.execute(delete(Match).where(Match.id.in_(match_ids)))
            session.execute(delete(RoundArena).where(RoundArena.round_id.in_(round_ids)))
            session.execute(delete(CompetitionRound).where(CompetitionRound.id.in_(round_ids)))
        session.execute(delete(Phase).where(Phase.id.in_(phase_ids)))
        session.flush()

    roster = {
        row.id: row
        for row in session.scalars(select(Competitor).where(Competitor.bracket_id == bracket.id))
    }
    for kind in PHASE_KINDS:
        rounds = state.get(kind) or []
        if not rounds:
            continue
        phase = Phase(bracket_id=bracket.id, kind=kind)
        session.add(phase)
        session.flush()
        for round_data in rounds:
            snapshot_points = round_data.get("points") or {}
            round_row = CompetitionRound(
                phase_id=phase.id,
                number=round_data["number"],
                bye_competitor_id=round_data.get("bye"),
                closed=bool(round_data.get("closed")),
                published=bool(round_data.get("published")),
                pairing=round_data.get("pairing"),
                points_limbs=snapshot_points.get("limbs"),
                points_torso=snapshot_points.get("torso"),
                points_head=snapshot_points.get("head"),
                match_time_limit_seconds=round_data.get("match_time_limit_seconds"),
            )
            session.add(round_row)
            session.flush()
            for arena in round_data.get("arenas") or []:
                session.add(RoundArena(
                    round_id=round_row.id,
                    number=arena["number"],
                    school=arena.get("school") or "",
                    judge_name=arena.get("judge_name") or "",
                ))
            for match_data in round_data.get("matches") or []:
                match = Match(
                    round_id=round_row.id,
                    public_id=match_data["id"],
                    competitor_a_id=roster[match_data["a"]].id,
                    competitor_b_id=roster[match_data["b"]].id,
                    score_a=match_data.get("score_a", 0),
                    score_b=match_data.get("score_b", 0),
                    confirmed=bool(match_data.get("confirmed")),
                    video=match_data.get("video") or "",
                    outcome=match_data.get("outcome") or "normal",
                    first_blood_competitor_id=match_data.get("first_blood"),
                    yellow_a=match_data.get("yellow_a", 0),
                    yellow_b=match_data.get("yellow_b", 0),
                    red_a=match_data.get("red_a", 0),
                    red_b=match_data.get("red_b", 0),
                    time_expired=bool(match_data.get("time_expired")),
                    arena_number=match_data.get("arena_number"),
                    judge_school_conflict_count=match_data.get("judge_school_conflict_count"),
                    judge_or_competitor_school_missing=match_data.get("judge_or_competitor_school_missing"),
                )
                session.add(match)
                session.flush()
                for index, assault in enumerate(match_data.get("assaults") or [], start=1):
                    session.add(MatchExchange(
                        match_id=match.id,
                        number=assault.get("number") or index,
                        side=assault["side"],
                        kind=assault["kind"],
                        seconds=assault.get("seconds"),
                        points=assault.get("points") or 0,
                    ))
