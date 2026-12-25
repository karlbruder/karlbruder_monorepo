"""Qualification pairing workflows."""

from collections import Counter
from datetime import datetime, timezone
from secrets import token_hex

from ..arena_allocation import allocate_round
from ..bracket_errors import CompetitionError, fail
from ..competition_eligibility import eligible_participants
from ..pairing import swiss
from ..pairing.monomachia import FINALIST_COUNT
from ..standings import standings
from ..state import create_match_state


def update_round_target(state):
    """Use the configured count, or calculate the default before qualification."""
    rounds = state["qualification"]
    if state["completed"] or state["finals"] or state.get("qualification_ties"):
        return
    if state.get("qualification_round_count") is not None:
        return
    size = state.get("capacity")
    if size is None or size < 2:
        state["qualification_round_count"] = None
        return
    state["qualification_round_count"] = max((size - 1).bit_length(), len(rounds))


class PairingAuthorizationRequired(CompetitionError):
    pass


def pairing_context(state, seed, *, require_finalists=True):
    players = eligible_participants(state)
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
    return swiss.build_context(
        players,
        standings(state),
        previous,
        state["qualification_round_count"] - len(state["qualification"]),
        not state["qualification"],
        seed,
        avoid_club_opponents=state.get("avoid_club_opponents", False),
    )


def choose_pairing(ctx, allow_rematches, actor, manual=None, reserve=None):
    if allow_rematches and not actor:
        fail("An organizer must authorize rematches.")
    try:
        current, certificate, method, strict = swiss.choose(
            ctx, reserve, allow_rematches=allow_rematches, manual=manual
        )
    except swiss.AuthorizationRequired as exc:
        raise PairingAuthorizationRequired(str(exc)) from exc
    except swiss.PairingError as exc:
        raise CompetitionError(str(exc)) from exc
    info = swiss.audit(ctx, current, method, strict, actor, allow_rematches)
    info["created_at"] = datetime.now(timezone.utc).isoformat()
    info["created_by"] = actor
    info["certificate"] = [swiss.decode(r) for r in certificate]
    # Store the certificate for future use, never as published future fixtures.
    plan = [swiss.decode(r) for r in certificate[1:]] if strict else []
    return swiss.decode(current), plan, info


def generate_round(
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
    update_round_target(working)
    if not working["qualification_round_count"] and working.get("capacity") is None:
        fail("Enter a round count for unlimited capacity.")
    if (
        not working["qualification_round_count"]
        or len(rounds) >= working["qualification_round_count"]
    ):
        fail("All qualification rounds have already been generated.")
    ctx = pairing_context(
        working, seed or token_hex(16), require_finalists=require_finalists
    )
    chosen, plan, info = choose_pairing(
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
    allocate_round(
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


def finish_qualification_early(state, *, confirmed, actor):
    if not confirmed:
        fail("Confirm the early end of qualification.")
    if (
        state["completed"]
        or state["finals"]
        or state.get("qualification_ties")
        or state.get("qualification_early_finish")
    ):
        fail("Qualification has already ended.")
    rounds = state["qualification"]
    if not rounds or not all(round_["closed"] for round_ in rounds):
        fail("Close the current round before ending qualification.")
    update_round_target(state)
    if (
        not state["qualification_round_count"]
        or len(rounds) >= state["qualification_round_count"]
    ):
        fail("Qualification has completed the planned rounds.")
    state["qualification_early_finish"] = {
        "actor": actor,
        "at": datetime.now(timezone.utc).isoformat(),
        "completed_rounds": len(rounds),
        "planned_rounds": state["qualification_round_count"],
    }
    state.pop("swiss_plan", None)


def edit_pairing(state, round_number, pairs, bye, *, allow_rematches=False, actor=None):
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
    update_round_target(prior)
    old_info = draft.get("pairing_audit", {})
    ctx = pairing_context(
        prior, old_info.get("seed") or token_hex(16), require_finalists=False
    )
    current = swiss.encode(pairs, bye)
    old_pairs = {
        "pairs": [[m["a"], m["b"]] for m in draft["matches"]],
        "bye": draft["bye"],
    }
    reserve = [old_pairs, *state.get("swiss_plan", [])]
    chosen, plan, info = choose_pairing(ctx, allow_rematches, actor, current, reserve)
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
    unchanged = {swiss.edge(m["a"], m["b"]): m for m in draft["matches"]}
    draft["matches"] = [
        unchanged.get(swiss.edge(a, b)) or create_match_state(a, b)
        for a, b in chosen["pairs"]
    ]
    allocate_round(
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
    ctx = pairing_context(prior, info["seed"], require_finalists=False)
    current = swiss.encode([(m["a"], m["b"]) for m in draft["matches"]], draft["bye"])
    if not swiss.validate_round(ctx, current, info["strict_future"]):
        fail("The pairing is no longer valid. Review the draft.")
    if info["strict_future"]:
        plan = [current] + [
            swiss.encode(r["pairs"], r["bye"]) for r in state.get("swiss_plan", [])
        ]
        if not swiss.validate_plan(ctx, plan):
            fail("The plan for future rounds is no longer valid. Review the draft.")
    elif not info.get("authorized_by"):
        fail("The rematch exception was not authorized.")
