"""Qualification pairing workflows."""

from collections import Counter
from datetime import datetime, timezone
from secrets import token_hex

from app.tournaments.brackets.services.arena_allocation import assign_arenas_and_judges_to_round
from app.tournaments.brackets.exceptions import BracketError, PairingAuthorizationRequired, fail
from app.tournaments.brackets.services.roster.eligibility import list_eligible_competitors
from app.tournaments.brackets.services.pairing import swiss
from app.tournaments.brackets.services.pairing.monomachia import FINALIST_COUNT
from app.tournaments.brackets.services.standings import calculate_standings
from app.tournaments.brackets.services.state import create_match_state
from app.tournaments.brackets.services.phases.qualification import update_qualification_round_target


def build_qualification_pairing_context(state, seed, *, require_finalists=True):
    players = list_eligible_competitors(state)
    if len(players) < 2:
        fail("At least two active athletes are required.")
    if (
        require_finalists
        and not state["qualification"]
        and len(players) < FINALIST_COUNT
    ):
        fail("At least four active athletes are required for the final.")
    previous = Counter(
        frozenset((m["a"], m["b"]))
        for r in state["qualification"]
        for m in r["matches"]
    )
    return swiss.build_pairing_context(
        players,
        calculate_standings(state),
        previous,
        state["qualification_round_count"] - len(state["qualification"]),
        not state["qualification"],
        seed,
        avoid_club_opponents=state.get("avoid_club_opponents", False),
    )


def choose_audited_pairing(ctx, allow_rematches, actor, manual=None, reserve=None):
    if allow_rematches and not actor:
        fail("An organizer must authorize rematches.")
    try:
        current, certificate, method, strict = swiss.choose_round_pairing(
            ctx, reserve, allow_rematches=allow_rematches, manual=manual
        )
    except swiss.AuthorizationRequired as exc:
        raise PairingAuthorizationRequired(str(exc)) from exc
    except swiss.PairingError as exc:
        raise BracketError(str(exc)) from exc
    info = swiss.build_pairing_audit(ctx, current, method, strict, actor, allow_rematches)
    info["created_at"] = datetime.now(timezone.utc).isoformat()
    info["created_by"] = actor
    info["certificate"] = [swiss.decode_round_pairings(r) for r in certificate]
    # Store the certificate for future use, never as published future fixtures.
    plan = [swiss.decode_round_pairings(r) for r in certificate[1:]] if strict else []
    return swiss.decode_round_pairings(current), plan, info


def add_qualification_round_to_state(
    state,
    *,
    allow_rematches=False,
    actor=None,
    seed=None,
    arenas=None,
    require_finalists=True,
):
    if (
        state["completed"]
        or state["finals"]
        or state.get("qualification_ties")
        or state.get("qualification_early_finish")
    ):
        fail("Qualification has already ended.")
    rounds = state["qualification"]
    if rounds and not rounds[-1]["closed"]:
        fail("Close the previous round before generating another.")
    working = {**state}
    update_qualification_round_target(working)
    if not working["qualification_round_count"] and working.get("capacity") is None:
        fail("Enter a round count for unlimited capacity.")
    if (
        not working["qualification_round_count"]
        or len(rounds) >= working["qualification_round_count"]
    ):
        fail("All qualification rounds have already been generated.")
    ctx = build_qualification_pairing_context(
        working, seed or token_hex(16), require_finalists=require_finalists
    )
    chosen, plan, info = choose_audited_pairing(
        ctx, allow_rematches, actor, reserve=state.get("swiss_plan")
    )
    draft = {
        "number": len(rounds) + 1,
        "matches": [create_match_state(a, b) for a, b in chosen["pairs"]],
        "bye": chosen["bye"],
        "closed": False,
        "published": False,
        "pairing_audit": info,
    }
    assign_arenas_and_judges_to_round(
        draft,
        state["participants"],
        arenas,
        avoid_club_judges=state.get("avoid_club_judges", False),
    )
    rounds.append(draft)
    if len(rounds) == 1:
        state["qualification_planned_round_count"] = working[
            "qualification_round_count"
        ]
        state["qualification_field_size"] = len(ctx["ids"])
    state["qualification_round_count"] = working["qualification_round_count"]
    state["swiss_plan"] = plan


def replace_draft_round_pairing(state, round_number, pairs, bye, *, allow_rematches=False, actor=None):
    rounds = state["qualification"]
    if not rounds or rounds[-1]["number"] != round_number:
        fail("Only the latest qualification draft can be changed.")
    draft = rounds[-1]
    if (
        draft["published"]
        or draft["closed"]
        or any(
            m["confirmed"] or m["exchanges"] or m.get("video") for m in draft["matches"]
        )
    ):
        fail("Only a draft without results or videos can be changed.")
    if not actor:
        fail("Identify the organizer responsible for the review.")
    prior = {**state, "qualification": rounds[:-1]}
    update_qualification_round_target(prior)
    old_info = draft.get("pairing_audit", {})
    ctx = build_qualification_pairing_context(
        prior, old_info.get("seed") or token_hex(16), require_finalists=False
    )
    current = swiss.encode_round_pairings(pairs, bye)
    old_pairs = {
        "pairs": [[m["a"], m["b"]] for m in draft["matches"]],
        "bye": draft["bye"],
    }
    reserve = [old_pairs, *state.get("swiss_plan", [])]
    chosen, plan, info = choose_audited_pairing(ctx, allow_rematches, actor, current, reserve)
    # Keep original generation and append an audit entry for every manual edit.
    info["original"] = old_info.get(
        "original",
        {k: v for k, v in old_info.items() if k != "edits"}
        or {"generated": old_pairs, "method": "legacy"},
    )
    info["edits"] = [
        *old_info.get("edits", []),
        {
            "actor": actor,
            "at": info["created_at"],
            "before": old_pairs,
            "after": chosen,
            "method": info["method"],
            "authorized_by": info["authorized_by"],
            "strict_future": info["strict_future"],
            "certificate": info["certificate"],
        },
    ]
    unchanged = {swiss.build_pairing_edge(m["a"], m["b"]): m for m in draft["matches"]}
    draft["matches"] = [
        unchanged.get(swiss.build_pairing_edge(a, b)) or create_match_state(a, b)
        for a, b in chosen["pairs"]
    ]
    assign_arenas_and_judges_to_round(
        draft,
        state["participants"],
        draft.get("arenas"),
        avoid_club_judges=state.get("avoid_club_judges", False),
    )
    draft["bye"] = chosen["bye"]
    draft["pairing_audit"] = info
    state["qualification_round_count"] = prior["qualification_round_count"]
    state["swiss_plan"] = plan


def validate_pairing_publication(state, draft):
    if draft.get("published"):
        return
    info = draft.get("pairing_audit")
    if not info:
        fail("This draft is outdated. Review and save the pairings before publication.")
    prior = {**state, "qualification": state["qualification"][:-1]}
    ctx = build_qualification_pairing_context(prior, info["seed"], require_finalists=False)
    current = swiss.encode_round_pairings([(m["a"], m["b"]) for m in draft["matches"]], draft["bye"])
    if not swiss.is_round_pairing_valid(ctx, current, info["strict_future"]):
        fail("The pairing is no longer valid. Review the draft.")
    if info["strict_future"]:
        plan = [current] + [
            swiss.encode_round_pairings(r["pairs"], r["bye"]) for r in state.get("swiss_plan", [])
        ]
        if not swiss.is_round_plan_valid(ctx, plan):
            fail("The plan for future rounds is no longer valid. Review the draft.")
    elif not info.get("authorized_by"):
        fail("The rematch exception was not authorized.")
