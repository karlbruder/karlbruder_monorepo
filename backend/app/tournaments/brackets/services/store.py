"""Load and save bracket sporting state from relational tables."""

from datetime import date, datetime

from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.athletes.services.athletes import get_or_create_athlete
from app.core.db.bulk import bulk_create_objects, bulk_delete_objects, bulk_update_objects
from app.core.db.crud import create_object, delete_object, get_or_create_object, list_objects
from app.tournaments.brackets.models import (
    Bracket,
    Round,
    Competitor,
    Match,
    MatchExchange,
    Penalty,
    Phase,
    RoundArena,
    SwissPlanPairing,
    TieBreak,
    TieBreakMatch,
    TieBreakPlacement,
)
from app.tournaments.configuration.models import TournamentDiscipline, TournamentTag
from app.tournaments.models import Tournament
from app.tournaments.registrations.models import (
    TournamentRegistration,
    TournamentDisciplineEntry,
    RegistrationTag,
)
from app.tournaments.brackets.services.roster.eligibility import apply_disqualification_flags
from app.tournaments.brackets.schemas.pairing_audit import validate_pairing_audit
from app.tournaments.configuration.services.bracket_settings import find_tournament_discipline_by_slug
from app.tournaments.brackets.exceptions import BracketError
from app.tournaments.brackets.services.matches.scoring import find_first_blood_competitor
from app.tournaments.brackets.services.state import create_bracket_state
from app.tournaments.brackets.schemas.state import (
    BracketState,
    CompetitorId,
    EarlyFinish,
    MatchState,
    PairingAuditRecord,
    PairingRoundRecord,
    RoundState,
)
from app.tournaments.brackets.schemas.state import PHASE_NAMES, PhaseName
from typing import cast, overload
from app.tournaments.configuration.schemas.bracket_settings import ArenaRecord

PHASE_KINDS = PHASE_NAMES


def is_tournament_finished(session: Session, tournament_id: int) -> bool:
    disciplines = list_objects(session, TournamentDiscipline, TournamentDiscipline.tournament_id == tournament_id).all()
    if not disciplines:
        return False
    brackets = list_objects(session, Bracket, Bracket.tournament_discipline_id.in_([row.id for row in disciplines])).all()
    if len(brackets) != len(disciplines):
        return False
    return all(bracket.completed for bracket in brackets)


def load_bracket(session: Session, tournament_id: int, discipline: str) -> Bracket | None:
    tournament_discipline = find_tournament_discipline_by_slug(
        session, tournament_id, discipline
    )
    if tournament_discipline is None:
        return None
    return list_objects(
        session,
        Bracket,
        Bracket.tournament_discipline_id == tournament_discipline.id,
    ).one_or_none()


def get_or_create_bracket(session: Session, tournament: Tournament, discipline: str) -> Bracket:
    tournament_discipline = find_tournament_discipline_by_slug(
        session, tournament.id, discipline
    )
    if tournament_discipline is None:
        raise BracketError(
            "This discipline is not configured for the tournament."
        )
    bracket, _ = get_or_create_object(
        session,
        Bracket,
        Bracket.tournament_discipline_id == tournament_discipline.id,
        create=lambda: Bracket(tournament_discipline_id=tournament_discipline.id, revision=0),
    )
    return bracket


def load_bracket_state(
    session: Session,
    tournament: Tournament,
    discipline: str,
    points: dict[str, int],
) -> tuple[Bracket | None, BracketState]:
    bracket = load_bracket(session, tournament.id, discipline)
    if bracket is None:
        state = create_bracket_state(points)
    else:
        state = _build_state_from_bracket(session, bracket, points)
    tournament_discipline = find_tournament_discipline_by_slug(session, tournament.id, discipline)
    if tournament_discipline:
        state["capacity"] = tournament_discipline.competitor_capacity
    state["discipline"] = discipline
    shared = tournament.bracket_settings
    assert shared is not None
    state["avoid_club_opponents"] = shared.avoid_club_opponents
    state["avoid_club_judges"] = shared.avoid_club_judges
    return bracket, state


def freeze_published_round_settings(
    round_data: RoundState,
    points: dict[str, int],
    match_time_limit_seconds: int,
    *,
    control_points: int | None,
    max_exchanges_per_match: int,
) -> None:
    round_data.setdefault("control_points", control_points)
    round_data.setdefault("max_exchanges_per_match", max_exchanges_per_match)
    round_data.setdefault("policy_version", 1)
    if round_data.get("points") is None:
        round_data["points"] = {
            "limbs": points["limbs"],
            "torso": points["torso"],
            "head": points["head"],
        }
    if round_data.get("match_time_limit_seconds") is None:
        round_data["match_time_limit_seconds"] = match_time_limit_seconds


def save_bracket_state(session: Session, bracket: Bracket, state: BracketState) -> None:
    discipline = list_objects(session, TournamentDiscipline, TournamentDiscipline.id == bracket.tournament_discipline_id).one()
    rules = discipline.rules
    current_points = {
        "limbs": rules.points_limbs,
        "torso": rules.points_torso,
        "head": rules.points_head,
    }
    for kind in PHASE_KINDS:
        for round_data in state[kind]:
            if round_data.get("published"):
                freeze_published_round_settings(
                    round_data,
                    current_points,
                    rules.match_time_limit_seconds,
                    control_points=rules.control_points_value,
                    max_exchanges_per_match=rules.max_exchanges_per_match_by_phase.get(
                        kind, rules.max_exchanges_per_match
                    ),
                )
    bracket.completed = bool(state.get("completed"))
    bracket.published = bool(state.get("published"))
    bracket.qualification_planned_round_count = state.get(
        "qualification_planned_round_count"
    )
    bracket.qualification_round_count = state.get("qualification_round_count")
    bracket.qualification_field_size = state.get("qualification_field_size")
    _save_early_finish(bracket, state.get("qualification_early_finish"))
    _save_competitors(session, bracket, state)
    if _build_swiss_plan_from_bracket(session, bracket) != (state.get("swiss_plan") or []):
        _delete_swiss_plan(session, bracket)
        _save_swiss_plan(session, bracket, state.get("swiss_plan"))
    _save_final_positions(session, bracket, state.get("final_order"))
    _save_phases(session, bracket, state)
    session.flush()


def _validate_pairing_payload(payload: object) -> PairingAuditRecord:
    try:
        # Validated against the schema that this shape mirrors.
        return cast(PairingAuditRecord, validate_pairing_audit(payload))
    except ValidationError as error:
        raise BracketError("The pairing audit is invalid.") from error


def _save_early_finish(bracket: Bracket, early_finish: EarlyFinish | None) -> None:
    if not early_finish:
        bracket.qualification_early_finish_actor = None
        bracket.qualification_early_finish_at = None
        return
    finished_at: str | datetime | None = early_finish.get("at")
    if isinstance(finished_at, str):
        finished_at = datetime.fromisoformat(finished_at)
    if not early_finish.get("actor") or finished_at is None:
        raise BracketError(
            "The early qualification finish record is incomplete."
        )
    bracket.qualification_early_finish_actor = str(early_finish["actor"])
    bracket.qualification_early_finish_at = finished_at


def _delete_swiss_plan(session: Session, bracket: Bracket) -> None:
    bulk_delete_objects(session, SwissPlanPairing, SwissPlanPairing.bracket_id == bracket.id)


def _save_swiss_plan(
    session: Session,
    bracket: Bracket,
    swiss_plan: list[PairingRoundRecord] | None,
) -> None:
    if not swiss_plan:
        return
    roster = {row.id: row for row in list_objects(session, Competitor, Competitor.bracket_id == bracket.id)}
    pairings: list[SwissPlanPairing] = []
    for sequence, round_data in enumerate(swiss_plan, start=1):
        bye_competitor_id = round_data.get("bye")
        if bye_competitor_id is not None:
            if bye_competitor_id not in roster:
                raise BracketError(
                    "The Swiss plan refers to an unknown athlete."
                )
            pairings.append(
                SwissPlanPairing(
                    bracket_id=bracket.id,
                    sequence=sequence,
                    competitor_a_id=bye_competitor_id,
                    competitor_b_id=None,
                )
            )
        for competitor_a_id, competitor_b_id in round_data.get("pairs") or []:
            if competitor_a_id not in roster or competitor_b_id not in roster:
                raise BracketError(
                    "The Swiss plan refers to an unknown athlete."
                )
            pairings.append(
                SwissPlanPairing(
                    bracket_id=bracket.id,
                    sequence=sequence,
                    competitor_a_id=competitor_a_id,
                    competitor_b_id=competitor_b_id,
                )
            )
    bulk_create_objects(session, pairings)


def _save_final_positions(
    session: Session,
    bracket: Bracket,
    final_order: list[CompetitorId] | None,
) -> None:
    competitors = list_objects(session, Competitor, Competitor.bracket_id == bracket.id).all()
    current = [
        c.id
        for c in sorted(competitors, key=lambda c: c.final_position or 0)
        if c.final_position
    ]
    if current == (final_order or []):
        return
    bulk_update_objects(session, competitors, {"final_position": None})
    if not final_order:
        return
    roster = {competitor.id: competitor for competitor in competitors}
    for position, competitor_id in enumerate(final_order, start=1):
        if competitor_id not in roster:
            raise BracketError(
                "The published ranking refers to an unknown athlete."
            )
        roster[competitor_id].final_position = position
    session.flush()


def _build_state_from_bracket(
    session: Session,
    bracket: Bracket,
    points: dict[str, int],
) -> BracketState:
    state = create_bracket_state(points)
    competitors = list_objects(session, Competitor, Competitor.bracket_id == bracket.id, order_by=[Competitor.id]).all()
    links = dict(
        session.execute(
            select(
                TournamentDisciplineEntry.id, TournamentDisciplineEntry.registration_id
            ).where(
                TournamentDisciplineEntry.tournament_discipline_id
                == bracket.tournament_discipline_id
            )
        ).all()
    )
    state["qualification_planned_round_count"] = (
        bracket.qualification_planned_round_count
    )
    registration_ids = [
        links[row.discipline_entry_id]
        for row in competitors
        if row.discipline_entry_id in links
    ]
    tags_by_registration: dict[int, list[str]] = {}
    birth_dates: dict[int, date | None] = {}
    if registration_ids:
        for registration_id, tag_name in session.execute(
            select(RegistrationTag.registration_id, TournamentTag.name)
            .join(TournamentTag, TournamentTag.id == RegistrationTag.tag_id)
            .where(RegistrationTag.registration_id.in_(registration_ids))
            .order_by(TournamentTag.id)
        ):
            tags_by_registration.setdefault(registration_id, []).append(tag_name)
        birth_dates = dict(
            session.execute(
                select(
                    TournamentRegistration.id, TournamentRegistration.birth_date
                ).where(TournamentRegistration.id.in_(registration_ids))
            ).all()
        )
    registrations = {
        row.id: links.get(row.discipline_entry_id) if row.discipline_entry_id is not None else None
        for row in competitors
    }
    state["participants"] = [
        {
            "id": row.id,
            "registration_id": registrations[row.id],
            "name": row.display_name,
            "club": row.club,
            "experience": row.experience,
            "experience_known": row.experience_known,
            "active": row.active,
            "tags": tags_by_registration.get(registrations[row.id] or 0, []),
            "birth_date": birth_dates.get(registrations[row.id] or 0),
        }
        for row in competitors
    ]
    phases = {phase.kind: phase for phase in list_objects(session, Phase, Phase.bracket_id == bracket.id)}
    state["phase_ids"] = {kind: phase.id for kind, phase in phases.items()}
    for kind in PHASE_KINDS:
        phase = phases.get(kind)
        state[kind] = _build_rounds_from_phase(session, phase) if phase is not None else []
    tie_breaks = list_objects(session, TieBreak, TieBreak.bracket_id == bracket.id, order_by=[TieBreak.id]).all()
    tie_break_ids = [item.id for item in tie_breaks]
    matches_by_tie: dict[int, list[int]] = {item.id: [] for item in tie_breaks}
    placements_by_tie: dict[int, list[int]] = {item.id: [] for item in tie_breaks}
    for linked in session.scalars(
        select(TieBreakMatch).where(TieBreakMatch.tie_break_id.in_(tie_break_ids)).order_by(TieBreakMatch.id)
    ):
        matches_by_tie[linked.tie_break_id].append(linked.match_id)
    for placement in session.scalars(
        select(TieBreakPlacement).where(TieBreakPlacement.tie_break_id.in_(tie_break_ids)).order_by(TieBreakPlacement.position)
    ):
        placements_by_tie[placement.tie_break_id].append(placement.competitor_id)
    tags = {
        item.id: item.name
        for item in list_objects(
            session, TournamentTag, TournamentTag.id.in_([item.tag_id for item in tie_breaks if item.tag_id is not None])
        )
    }
    # The column only stores phase names.
    phase_names = {phase.id: cast(PhaseName, kind) for kind, phase in phases.items()}
    state["tie_break_sets"] = [
        {
            "id": item.id,
            "phase": phase_names[item.phase_id],
            "tag": tags.get(item.tag_id) if item.tag_id is not None else None,
            "tag_id": item.tag_id,
            "previous_id": item.previous_tie_break_id,
            "set_number": item.set_number,
            "match_ids": matches_by_tie[item.id],
            "manual_order": placements_by_tie[item.id] if item.manual_resolution_confirmed else None,
        }
        for item in tie_breaks
    ]
    state["penalties"] = [
        {
            "id": penalty.id,
            "competitor_id": penalty.competitor_id,
            "match_id": penalty.match_id,
            "phase_id": penalty.phase_id,
            "color": penalty.color,
            "deduction": penalty.deduction,
            "reason": penalty.reason,
            "issued_at": penalty.issued_at,
            "issued_by_user_id": (
                str(penalty.issued_by_user_id) if penalty.issued_by_user_id else None
            ),
        }
        for penalty in session.scalars(
            select(Penalty)
            .join(Competitor)
            .where(Competitor.bracket_id == bracket.id)
            .order_by(Penalty.id)
        )
    ]
    state["qualification_round_count"] = bracket.qualification_round_count
    if bracket.qualification_field_size is not None:
        state["qualification_field_size"] = bracket.qualification_field_size
    swiss_plan = _build_swiss_plan_from_bracket(session, bracket)
    if swiss_plan:
        state["swiss_plan"] = swiss_plan
    if bracket.qualification_early_finish_at is not None:
        state["qualification_early_finish"] = {
            "actor": bracket.qualification_early_finish_actor,
            "at": bracket.qualification_early_finish_at.isoformat(),
            "completed_rounds": len(state["qualification"]),
            "planned_rounds": bracket.qualification_round_count,
        }
    placed = [row for row in competitors if row.final_position is not None]
    if placed:
        state["final_order"] = [
            row.id for row in sorted(placed, key=lambda row: row.final_position or 0)
        ]
    state["completed"] = bracket.completed
    state["published"] = bracket.published
    apply_disqualification_flags(state)
    return state


def _build_swiss_plan_from_bracket(session: Session, bracket: Bracket) -> list[PairingRoundRecord]:
    pairings = list_objects(
        session, SwissPlanPairing, SwissPlanPairing.bracket_id == bracket.id,
        order_by=[SwissPlanPairing.sequence, SwissPlanPairing.id],
    ).all()
    swiss_plan: list[PairingRoundRecord] = []
    current_sequence = None
    current_round: PairingRoundRecord = {"pairs": [], "bye": None}
    for pairing in pairings:
        if pairing.sequence != current_sequence:
            current_sequence = pairing.sequence
            current_round = {"pairs": [], "bye": None}
            swiss_plan.append(current_round)
        if pairing.competitor_b_id is None:
            current_round["bye"] = pairing.competitor_a_id
        else:
            current_round["pairs"].append(
                [pairing.competitor_a_id, pairing.competitor_b_id]
            )
    return swiss_plan


def _build_rounds_from_phase(session: Session, phase: Phase) -> list[RoundState]:
    rounds = list_objects(session, Round, Round.phase_id == phase.id, order_by=[Round.number]).all()
    result = []
    for round_row in rounds:
        arenas = list_objects(session, RoundArena, RoundArena.round_id == round_row.id, order_by=[RoundArena.id]).all()
        arena_numbers = {arena.id: arena.number for arena in arenas}
        matches = list_objects(session, Match, Match.round_id == round_row.id, order_by=[Match.display_order, Match.id]).all()
        round_data: RoundState = {
            "id": round_row.id,
            "number": round_row.number,
            "bye": round_row.bye_competitor_id,
            "closed": round_row.closed,
            "published": round_row.published,
            "matches": [
                _build_match_from_row(session, match, arena_numbers) for match in matches
            ],
        }
        if round_row.published:
            round_data.update(
                {
                    "control_points": round_row.control_points,
                    "max_exchanges_per_match": round_row.max_exchanges_per_match,
                    "policy_version": round_row.policy_version,
                }
            )
        if round_row.pairing_audit is not None:
            round_data["pairing_audit"] = _validate_pairing_payload(round_row.pairing_audit)
        if round_row.points_limbs is not None:
            # The three regions are always saved together.
            round_data["points"] = {
                "limbs": round_row.points_limbs,
                "torso": cast(int, round_row.points_torso),
                "head": cast(int, round_row.points_head),
            }
        if round_row.match_time_limit_seconds is not None:
            round_data["match_time_limit_seconds"] = round_row.match_time_limit_seconds
        if arenas:
            records: list[ArenaRecord] = []
            for arena in arenas:
                record: ArenaRecord = {"number": arena.number, "club": arena.club, "judge_name": arena.judge_name}
                if arena.name:
                    record["name"] = arena.name
                records.append(record)
            round_data["arenas"] = records
        result.append(round_data)
    return result


def _build_match_from_row(
    session: Session,
    match: Match,
    arena_numbers: dict[int, int],
) -> MatchState:
    exchanges = list_objects(session, MatchExchange, MatchExchange.match_id == match.id, order_by=[MatchExchange.number]).all()
    data: MatchState = {
        "id": match.id,
        "a": match.competitor_a_id,
        "b": match.competitor_b_id,
        "exchanges": [
            {
                "side": exchange.side,
                "kind": exchange.kind,
                "occurred_at": exchange.occurred_at,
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
        "first_blood": None,
        "started_at": match.started_at,
        "finished_at": match.finished_at,
    }
    data["first_blood"] = find_first_blood_competitor(data)
    if match.round_arena_id is not None:
        data["arena_number"] = arena_numbers[match.round_arena_id]
    if match.judge_club_conflict_count is not None:
        data["judge_club_conflict_count"] = match.judge_club_conflict_count
    if match.judge_or_competitor_club_missing is not None:
        data["judge_or_competitor_club_missing"] = (
            match.judge_or_competitor_club_missing
        )
    return data


@overload
def _map_competitor_id(value: None, id_map: dict[CompetitorId, int]) -> None: ...


@overload
def _map_competitor_id(value: CompetitorId, id_map: dict[CompetitorId, int]) -> CompetitorId: ...


def _map_competitor_id(
    value: CompetitorId | None,
    id_map: dict[CompetitorId, int],
) -> CompetitorId | None:
    if value is None:
        return None
    if value in id_map:
        return id_map[value]
    if isinstance(value, str) and value.isdigit() and int(value) in id_map:
        return id_map[int(value)]
    return value


def _remap_pairs(
    pairs: list[list[CompetitorId]],
    id_map: dict[CompetitorId, int],
) -> list[list[CompetitorId]]:
    return [
        [_map_competitor_id(first, id_map), _map_competitor_id(second, id_map)]
        for first, second in pairs
    ]


def _remap_pairing_block(block: object, id_map: dict[CompetitorId, int]) -> None:
    if not isinstance(block, dict):
        return
    if "pairs" in block:
        block["pairs"] = _remap_pairs(block["pairs"], id_map)
    if "bye" in block:
        block["bye"] = _map_competitor_id(block.get("bye"), id_map)
    if "generated" in block:
        _remap_pairing_block(block["generated"], id_map)
    if "certificate" in block:
        for item in block["certificate"] or []:
            _remap_pairing_block(item, id_map)
    pairing_input = block.get("input")
    if isinstance(pairing_input, dict):
        if "active_ids" in pairing_input:
            pairing_input["active_ids"] = [
                _map_competitor_id(competitor_id, id_map)
                for competitor_id in pairing_input["active_ids"]
            ]
        for key in ("previous", "edge_costs", "club_conflicts"):
            if key not in pairing_input:
                continue
            remapped = []
            for item in pairing_input[key]:
                if key == "club_conflicts":
                    remapped.append(
                        [
                            _map_competitor_id(item[0], id_map),
                            _map_competitor_id(item[1], id_map),
                        ]
                    )
                else:
                    remapped.append(
                        [
                            [
                                _map_competitor_id(item[0][0], id_map),
                                _map_competitor_id(item[0][1], id_map),
                            ],
                            item[1],
                        ]
                    )
            pairing_input[key] = remapped
        for key in ("deficits", "byes"):
            if key in pairing_input and isinstance(pairing_input[key], dict):
                pairing_input[key] = {
                    str(_map_competitor_id(competitor_id, id_map)): value
                    for competitor_id, value in pairing_input[key].items()
                }


def _remap_competitor_ids(state: BracketState, id_map: dict[CompetitorId, int]) -> None:
    if not id_map:
        return
    if state.get("final_order"):
        state["final_order"] = [
            _map_competitor_id(competitor_id, id_map)
            for competitor_id in state["final_order"]
        ]
    if state.get("swiss_plan"):
        for item in state["swiss_plan"]:
            _remap_pairing_block(item, id_map)
    for kind in PHASE_KINDS:
        for round_data in state[kind]:
            round_data["bye"] = _map_competitor_id(round_data.get("bye"), id_map)
            for match in round_data.get("matches") or []:
                match["a"] = _map_competitor_id(match["a"], id_map)
                match["b"] = _map_competitor_id(match["b"], id_map)
                match["first_blood"] = _map_competitor_id(
                    match.get("first_blood"), id_map
                )
            if round_data.get("pairing_audit"):
                _remap_pairing_block(round_data["pairing_audit"], id_map)
                for edit in round_data["pairing_audit"].get("edits") or []:
                    _remap_pairing_block(edit.get("before"), id_map)
                    _remap_pairing_block(edit.get("after"), id_map)
                    for item in edit.get("certificate") or []:
                        _remap_pairing_block(item, id_map)
                if round_data["pairing_audit"].get("original"):
                    _remap_pairing_block(
                        round_data["pairing_audit"]["original"], id_map
                    )


def _save_competitors(session: Session, bracket: Bracket, state: BracketState) -> dict[CompetitorId, int]:
    participants = state.get("participants") or []
    existing = {row.id: row for row in list_objects(session, Competitor, Competitor.bracket_id == bracket.id)}
    registration_ids = [
        person["registration_id"]
        for person in participants
        if person.get("registration_id") is not None
    ]
    sources = (
        {
            source.id: source
            for source in session.execute(
                select(
                    TournamentRegistration.id,
                    TournamentDisciplineEntry.id.label("entry_id"),
                    TournamentRegistration.user_id,
                    TournamentRegistration.identity_document_type,
                    TournamentRegistration.identity_document_number_normalized,
                )
                .join(TournamentDisciplineEntry)
                .where(
                    TournamentDisciplineEntry.tournament_discipline_id
                    == bracket.tournament_discipline_id,
                    TournamentRegistration.id.in_(registration_ids),
                )
            )
        }
        if registration_ids
        else {}
    )
    athlete_ids = {row.athlete_id for row in existing.values() if row.athlete_id is not None}
    id_map = {}
    kept = set()
    for person in participants:
        current_id = person["id"]
        row = existing.get(current_id) if isinstance(current_id, int) else None
        registration_id = person.get("registration_id")
        if registration_id is not None and registration_id not in sources:
            raise BracketError("Missing discipline entry.")
        source = sources.get(registration_id)
        if row is None:
            athlete, _ = get_or_create_athlete(
                session,
                display_name=person["name"],
                club=person.get("club") or "",
                user_id=source.user_id if source else None,
                identity_document_type=(
                    source.identity_document_type if source else person.get("identity_document_type")
                ),
                identity_document_number_normalized=(
                    source.identity_document_number_normalized
                    if source
                    else person.get("identity_document_number_normalized")
                ),
            )
            if athlete.id in athlete_ids:
                raise BracketError("This athlete is already in the bracket.")
            athlete_ids.add(athlete.id)
            row = Competitor(
                bracket_id=bracket.id,
                athlete_id=athlete.id,
                display_name=person["name"],
                club=person.get("club") or "",
            )
            create_object(session, row)
        row.discipline_entry_id = source.entry_id if source else None
        row.user_id = source.user_id if source else None
        row.display_name = person["name"]
        row.club = person.get("club") or ""
        row.experience = person.get("experience")
        row.experience_known = bool(
            person.get("experience_known", person.get("experience") is not None)
        )
        row.active = bool(person.get("active", True))
        id_map[current_id] = row.id
        person["id"] = row.id
        kept.add(row.id)
    session.flush()
    for competitor_id, row in existing.items():
        if competitor_id not in kept:
            delete_object(session, row)
    session.flush()
    _remap_competitor_ids(state, id_map)
    return id_map


def _save_phases(session: Session, bracket: Bracket, state: BracketState) -> None:
    phases = {p.kind: p for p in list_objects(session, Phase, Phase.bracket_id == bracket.id)}
    rounds = {
        (r.phase_id, r.number): r
        for r in session.scalars(
            select(Round).join(Phase).where(Phase.bracket_id == bracket.id)
        )
    }
    ids = [r.id for r in rounds.values()]
    arenas = {(a.round_id, a.number): a for a in list_objects(session, RoundArena, RoundArena.round_id.in_(ids))}
    new_matches = []
    kept_round_ids = set()
    matches = {(m.round_id, m.id): m for m in list_objects(session, Match, Match.round_id.in_(ids))}
    exchanges = {
        (e.match_id, e.number): e
        for e in session.scalars(
            select(MatchExchange).join(Match).where(Match.round_id.in_(ids))
        )
    }
    for kind in PHASE_KINDS:
        for data in state[kind]:
            if kind not in phases:
                phases[kind] = Phase(bracket_id=bracket.id, kind=kind)
                create_object(session, phases[kind])
            phase = phases[kind]
            row = rounds.get((phase.id, data["number"]))
            if row is None:
                row = Round(phase_id=phase.id, number=data["number"])
                session.add(row)
            # _save_competitors has already replaced temporary IDs.
            row.bye_competitor_id = cast("int | None", data.get("bye"))
            row.closed = bool(data.get("closed"))
            row.published = bool(data.get("published"))
            row.pairing_audit = (
                dict(_validate_pairing_payload(data["pairing_audit"]))
                if data.get("pairing_audit") is not None
                else None
            )
            points = data.get("points") or {}
            row.points_limbs, row.points_torso, row.points_head = (
                points.get(k) for k in ("limbs", "torso", "head")
            )
            row.match_time_limit_seconds = data.get("match_time_limit_seconds")
            row.max_exchanges_per_match = data.get("max_exchanges_per_match")
            row.control_points = data.get("control_points")
            row.policy_version = data.get("policy_version")
            if row.id is None:
                session.flush()
            kept_round_ids.add(row.id)
            assigned = {}
            for arena in data.get("arenas", []):
                key = (row.id, arena["number"])
                assignment = arenas.pop(key, None) or RoundArena(
                    round_id=row.id, number=arena["number"]
                )
                assignment.name = arena.get("name", "")
                assignment.club = arena.get("club", "")
                assignment.judge_name = arena.get("judge_name", "")
                session.add(assignment)
                assigned[assignment.number] = assignment
            if any(arena.id is None for arena in assigned.values()):
                session.flush()
            for display_order, item in enumerate(data["matches"]):
                match_id = item.get("id")
                if match_id is None:
                    match = Match(round_id=row.id)
                    new_matches.append((item, match))
                else:
                    match = matches.pop((row.id, match_id))
                match.display_order = display_order
                match.competitor_a_id, match.competitor_b_id = cast(int, item["a"]), cast(int, item["b"])
                number = item.get("arena_number")
                match.round_arena_id = (
                    assigned[number].id if number is not None else None
                )
                match.judge_club_conflict_count = item.get("judge_club_conflict_count")
                match.judge_or_competitor_club_missing = item.get(
                    "judge_or_competitor_club_missing"
                )
                for field in ("score_a", "score_b"):
                    setattr(match, field, item.get(field, 0))
                match.confirmed = bool(item.get("confirmed"))
                match.outcome = item.get("outcome", "normal")
                match.video = item.get("video", "")
                match.started_at = item.get("started_at")
                match.finished_at = item.get("finished_at")
                session.add(match)
                if match.id is None and item.get("exchanges"):
                    session.flush()
                for number, action in enumerate(item.get("exchanges", []), 1):
                    exchange = exchanges.pop((match.id, number), None) or MatchExchange(
                        match_id=match.id, number=number
                    )
                    exchange.side, exchange.kind = action["side"], action["kind"]
                    exchange.occurred_at = action.get("occurred_at")
                    exchange.points = action.get("points", 0)
                    session.add(exchange)
    if new_matches:
        session.flush()
        for item, match in new_matches:
            item["id"] = match.id
    # Removed draft pairs, discarded later-phase rounds and provisional exchanges disappear.
    for discarded in (*exchanges.values(), *matches.values(), *arenas.values()):
        delete_object(session, discarded)
    session.flush()
    for round_row in rounds.values():
        if round_row.id not in kept_round_ids:
            delete_object(session, round_row)
