"""Project staff drafts and audience-safe sporting results."""

from copy import deepcopy
from app.tournaments.exceptions import RegistrationResourceNotFoundError
from . import bracket_competition as engine
from .competition_store import PHASE_KINDS
from .arena_allocation import refresh_draft_arenas


def competition_options(settings):
    settings = settings or {}
    return [
        {
            **option,
            "match_time_limit_seconds": option.get("match_time_limit_seconds", 180),
        }
        for option in settings.get("modalities", [])
    ]


def projection(tournament, settings, row, state, staff=False):
    safe = deepcopy(state)
    # The feasibility certificate is not an actual future fixture list.
    safe.pop("swiss_plan", None)
    if not staff:
        safe.pop("avoid_club_opponents", None)
        safe.pop("avoid_club_judges", None)
    if staff:
        # The reset control needs the explicit choice before we preview the default.
        if not safe["qualification"] and safe["qualification_round_count"] is not None:
            safe["configured_round_count"] = safe["qualification_round_count"]
        engine.update_round_target(safe)
        option = modality_for(settings, state["modality"])
        for phase in PHASE_KINDS:
            for draft in safe[phase]:
                if not draft["published"]:
                    refresh_draft_arenas(draft, safe, settings)
                    draft.update(
                        points=option["points"],
                        match_time_limit_seconds=option["match_time_limit_seconds"],
                        control_points=option["control_points"],
                        max_exchanges_per_match=option["max_exchanges_per_match_by_phase"].get(
                            phase, option["max_exchanges_per_match"]
                        ),
                    )
    for phase in ("qualification_ties", "final_ties", "tag_ties"):
        safe.setdefault(phase, [])
    if not staff:
        if safe.get("qualification_early_finish"):
            safe["qualification_early_finish"].pop("actor", None)
        published_competitor_ids = set()
        for phase in ("qualification", "finals", "qualification_ties", "final_ties", "tag_ties"):
            safe[phase] = [r for r in safe[phase] if r["published"]]
            for r in safe[phase]:
                if r.get("bye") is not None:
                    published_competitor_ids.add(r["bye"])
                r.pop("pairing_audit", None)
                if "arenas" in r:
                    r["arenas"] = [{"number": arena["number"]} for arena in r["arenas"]]
                for m in r["matches"]:
                    published_competitor_ids.update((m["a"], m["b"]))
                    m.pop("judge_club_conflict_count", None)
                    m.pop("judge_or_competitor_club_missing", None)
        safe["penalties"] = [
            {
                key: penalty[key]
                for key in (
                    "id",
                    "competitor_id",
                    "match_id",
                    "phase_id",
                    "color",
                    "deduction",
                )
            }
            for penalty in safe.get("penalties") or []
            if penalty.get("competitor_id") in published_competitor_ids
        ]
        safe["participants"] = [
            {
                "id": p["id"],
                "name": p["name"],
                "club": p["club"],
                "active": p["active"],
                "disqualified": bool(p.get("disqualified")),
                "tags": list(p.get("tags") or []),
            }
            for p in safe["participants"]
            if p["id"] in published_competitor_ids
        ]
    else:
        for p in safe["participants"]:
            p.pop("publication_authorized", None)
            p.pop("birth_date", None)
    finals_configured = (settings or {}).get("finals_format") != "none"
    final_rows = engine.standings(
        safe, "finals" if finals_configured else "qualification"
    )
    if safe["completed"] and safe.get("final_order"):
        published_order = {
            competitor_id: index
            for index, competitor_id in enumerate(safe["final_order"])
        }
        final_rows.sort(
            key=lambda row: (
                published_order.get(row["id"], len(published_order)),
                row["id"],
            )
        )
    projected = {
        "tournament": {
            "id": tournament.id,
            "name": tournament.name,
            "description": tournament.description,
            "location": tournament.location,
        },
        "modalities": competition_options(settings),
        "qualification_format": (settings or {}).get("qualification_format"),
        "finals_format": (settings or {}).get("finals_format"),
        "modality": state.get("modality"),
        "revision": row.revision if row else 0,
        **({"available_arenas": (settings or {}).get("arenas") or []} if staff else {}),
        "state": safe,
        "standings": engine.standings(safe),
        "final_standings": final_rows,
        "round_standings": {
            f"{phase}-{r['number']}": [
                entry
                for entry in engine.standings({**safe, phase: [r]}, phase)
                if entry["id"]
                in ({r["bye"]} | {i for m in r["matches"] for i in (m["a"], m["b"])})
            ]
            for phase in ("qualification", "finals", "qualification_ties", "final_ties", "tag_ties")
            for r in safe[phase]
        },
    }
    tag_names = sorted(
        {
            tag
            for person in safe.get("participants") or []
            for tag in person.get("tags") or []
        }
    )
    projected["tag_standings"] = {
        tag: [
            row
            for row in engine.standings(safe, "qualification")
            if tag in (row.get("tags") or []) and not row.get("disqualified")
        ]
        for tag in tag_names
    }
    if not staff:
        projected["state"].pop("phase_ids", None)
    return projected


def modality_for(settings, modality):
    for option in competition_options(settings):
        if option["modality"] == modality:
            return option
    raise RegistrationResourceNotFoundError(
        "This discipline is not configured for the tournament."
    )


def points_for(settings, modality):
    return modality_for(settings, modality)["points"]
