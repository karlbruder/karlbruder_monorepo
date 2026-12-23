"""Qualification, tie-breaks and advancement for a discipline."""

from collections import Counter
from datetime import datetime, timezone
from secrets import token_hex

from . import swiss_pairing as swiss
from .arena_allocation import allocate_round
from .monomachia import FINALIST_COUNT, build_four_finalist_round_robin_pairings

from .standings import standings
from .match_scoring import score_match as score_match
from .sporting_errors import fail, CompetitionError


def new_state(points):
    return {
        "points": points,
        "participants": [],
        "qualification": [],
        "finals": [],
        "qualification_ties": [],
        "final_ties": [],
        "qualification_round_count": None,
        "completed": False,
        "published": False,
    }


def match(a, b):
    return {
        "id": None,
        "a": a,
        "b": b,
        "exchanges": [],
        "score_a": 0,
        "score_b": 0,
        "confirmed": False,
        "video": "",
        "outcome": "normal",
        "first_blood": None,
        "yellow_a": 0,
        "yellow_b": 0,
        "red_a": 0,
        "red_b": 0,
    }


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
    players = [p for p in state["participants"] if p["active"]]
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
    if not working["qualification_round_count"] or len(rounds) >= working["qualification_round_count"]:
        fail("All qualification rounds have already been generated.")
    ctx = pairing_context(
        working, seed or token_hex(16), require_finalists=require_finalists
    )
    chosen, plan, info = choose_pairing(
        ctx, allow_rematches, actor, reserve=state.get("swiss_plan")
    )
    draft = {
        "number": len(rounds) + 1,
        "matches": [match(a, b) for a, b in chosen["pairs"]],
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
        state["qualification_planned_round_count"] = working["qualification_round_count"]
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
    if not state["qualification_round_count"] or len(rounds) >= state["qualification_round_count"]:
        fail("Qualification has completed the planned rounds.")
    state["qualification_early_finish"] = {
        "actor": actor,
        "at": datetime.now(timezone.utc).isoformat(),
        "completed_rounds": len(rounds),
        "planned_rounds": state["qualification_round_count"],
    }
    state.pop("swiss_plan", None)


def qualification_complete(state):
    return (
        bool(state["qualification"])
        and all(round_["closed"] for round_ in state["qualification"])
        and (
            bool(state.get("qualification_early_finish"))
            or len(state["qualification"]) == state["qualification_round_count"]
        )
    )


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
        unchanged.get(swiss.edge(a, b)) or match(a, b) for a, b in chosen["pairs"]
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


def tie_groups(state, phase):
    rows = [r for r in standings(state, phase) if r["active"]]
    grouped = {}
    for i, row in enumerate(rows):
        grouped.setdefault(row["units"], []).append((i, row["id"]))
    return [
        group
        for group in grouped.values()
        if len(group) > 1
        and (phase == "finals" or group[0][0] < FINALIST_COUNT <= group[-1][0])
    ]


def generate_ties(state, phase, *, arenas=None):
    key = "qualification_ties" if phase == "qualification" else "final_ties"
    if state[key]:
        fail("Tie-break matches have already been generated.")
    if not state[phase] or not all(r["closed"] for r in state[phase]):
        fail("Close the regular matches first.")
    if phase == "qualification":
        update_round_target(state)
        if not qualification_complete(state):
            fail("Complete all qualification rounds.")
    groups = tie_groups(state, phase)
    if not groups:
        fail("There is no deciding tie in this phase.")
    rounds = []
    for group in groups:
        ids = [i for _, i in group]
        if len(ids) % 2:
            ids.append(None)
        for n in range(len(ids) - 1):
            if n >= len(rounds):
                rounds.append(
                    {
                        "number": n + 1,
                        "matches": [],
                        "bye": None,
                        "closed": False,
                        "published": False,
                    }
                )
            for a, b in zip(ids[: len(ids) // 2], reversed(ids[len(ids) // 2 :])):
                if a is not None and b is not None:
                    rounds[n]["matches"].append(match(a, b))
            ids = [ids[0], ids[-1], *ids[1:-1]]
    for draft in rounds:
        allocate_round(
            draft,
            state["participants"],
            arenas,
            avoid_club_judges=state.get("avoid_club_judges", False),
        )
    state[key] = rounds


def resolved_order(state, phase):
    rows = [r for r in standings(state, phase) if r["active"]]
    groups = tie_groups(state, phase)
    if not groups:
        return rows
    key = "qualification_ties" if phase == "qualification" else "final_ties"
    if not state[key] or not all(r["closed"] for r in state[key]):
        fail(
            "There is a deciding tie. Generate and complete the tie-break matches first."
        )
    tie_rows = {r["id"]: r for r in standings(state, key)}
    for group in groups:
        ids = [i for _, i in group]
        # Separate sporting ranking, never credits in the regular phase.
        if any(i not in tie_rows for i in ids):
            fail("The tie-break is incomplete.")
        if len({tie_rows[i]["units"] for i in ids}) != len(ids):
            fail(
                "The tie-break ended in a tie. Staff must decide on another match before publication."
            )
        ordered = sorted(
            (rows[idx] for idx, _ in group), key=lambda r: -tie_rows[r["id"]]["units"]
        )
        for (idx, _), row in zip(group, ordered):
            rows[idx] = row
    return rows


def generate_finals(state, *, arenas=None, qualification_configured=True):
    if state["finals"]:
        fail("The final phase has already been generated.")
    if qualification_configured:
        update_round_target(state)
        if not qualification_complete(state):
            fail("Complete all qualification rounds.")
        rows = resolved_order(state, "qualification")
    else:
        rows = [row for row in standings(state) if row["active"]]
    if len(rows) < FINALIST_COUNT:
        fail("The rules require four active finalists.")
    finals_pairings = build_four_finalist_round_robin_pairings(
        [row["id"] for row in rows[:FINALIST_COUNT]]
    )
    state["finals"] = [
        {
            "number": i + 1,
            "matches": [match(x, y) for x, y in pairs],
            "bye": None,
            "closed": False,
            "published": False,
        }
        for i, pairs in enumerate(finals_pairings)
    ]
    for draft in state["finals"]:
        allocate_round(
            draft,
            state["participants"],
            arenas,
            avoid_club_judges=state.get("avoid_club_judges", False),
        )


def publish_results(state, *, finals_configured=True):
    if finals_configured:
        if not state["finals"] or not all(r["closed"] for r in state["finals"]):
            fail("Close all three final rounds.")
        rows = standings(state, "finals")
        if any(not r["active"] for r in rows):
            fail("A finalist is inactive. Review their status before publication.")
        state["final_order"] = [r["id"] for r in resolved_order(state, "finals")]
    else:
        if not qualification_complete(state):
            fail("Complete all qualification rounds.")
        active_rows = resolved_order(state, "qualification")
        inactive_rows = [
            row for row in standings(state, "qualification") if not row["active"]
        ]
        state["final_order"] = [row["id"] for row in active_rows] + [
            row["id"] for row in inactive_rows
        ]
    state["completed"] = True
