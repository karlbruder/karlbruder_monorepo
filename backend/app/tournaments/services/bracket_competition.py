"""Qualification, tie-breaks and advancement for a discipline."""

from collections import Counter
from itertools import combinations, groupby
from datetime import datetime, timezone
from secrets import token_hex

from . import swiss_pairing as swiss
from .arena_allocation import allocate_round
from .monomachia import FINALIST_COUNT, build_four_finalist_round_robin_pairings

from .standings import standings
from .match_scoring import first_blood_competitor
from .match_scoring import score_match as score_match
from .sporting_errors import fail, CompetitionError
from .competition_eligibility import disqualified_ids, eligible_participants


def new_state(points):
    return {
        "points": points,
        "participants": [],
        "qualification": [],
        "finals": [],
        "qualification_ties": [],
        "final_ties": [],
        "tag_ties": [],
        "qualification_round_count": None,
        "completed": False,
        "published": False,
        "penalties": [],
        "phase_ids": {},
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
        "started_at": None,
        "finished_at": None,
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


def qualification_score_difference(state, competitor_id):
    total = 0
    for round_data in state.get("qualification") or []:
        for match_data in round_data.get("matches") or []:
            if not match_data.get("confirmed"):
                continue
            if match_data.get("outcome", "normal") != "normal":
                continue
            if competitor_id == match_data["a"]:
                total += match_data["score_a"] - match_data["score_b"]
            elif competitor_id == match_data["b"]:
                total += match_data["score_b"] - match_data["score_a"]
    return total


def qualification_first_bloods(state, competitor_id):
    total = 0
    for round_data in state.get("qualification") or []:
        for match_data in round_data.get("matches") or []:
            if (
                match_data.get("confirmed")
                and first_blood_competitor(match_data) == competitor_id
            ):
                total += 1
    return total


def _participant_birth_date(state, competitor_id):
    for person in state.get("participants") or []:
        if person["id"] == competitor_id:
            return person.get("birth_date")
    return None


def _order_qualification_cut_group(state, rows, group, resolved_ids):
    ordered = sorted(
        (rows[index] for index, _ in group),
        key=lambda row: (
            -qualification_score_difference(state, row["id"]),
            -qualification_first_bloods(state, row["id"]),
        ),
    )
    remaining = []
    start = 0
    while start < len(ordered):
        end = start + 1
        current = (
            qualification_score_difference(state, ordered[start]["id"]),
            qualification_first_bloods(state, ordered[start]["id"]),
        )
        while (
            end < len(ordered)
            and (
                qualification_score_difference(state, ordered[end]["id"]),
                qualification_first_bloods(state, ordered[end]["id"]),
            )
            == current
        ):
            end += 1
        tied = ordered[start:end]
        if len(tied) == 1:
            remaining.extend(tied)
        else:
            dates = [_participant_birth_date(state, row["id"]) for row in tied]
            if all(dates) and len(set(dates)) == len(dates):
                remaining.extend(
                    sorted(
                        tied, key=lambda row: _participant_birth_date(state, row["id"])
                    )
                )
            else:
                tied_ids = [row["id"] for row in tied]
                manual = [
                    competitor_id
                    for competitor_id in resolved_ids
                    if competitor_id in tied_ids
                ]
                if sorted(manual) != sorted(tied_ids) or len(manual) != len(tied_ids):
                    fail(
                        "The qualification cut is still tied. Staff must record the remaining order."
                    )
                remaining.extend(
                    next(row for row in tied if row["id"] == competitor_id)
                    for competitor_id in manual
                )
        start = end
    return remaining


def qualification_cut_order(state, resolved_ids=None, *, keep_ids=frozenset()):
    """Order eligible athletes. ``keep_ids`` stay ranked despite a black card."""
    rows = [
        row
        for row in standings(state, "qualification")
        if row["active"] and (not row.get("disqualified") or row["id"] in keep_ids)
    ]
    grouped = {}
    for index, row in enumerate(rows):
        grouped.setdefault(row["units"], []).append((index, row["id"]))
    manual = list(resolved_ids or [])
    for group in grouped.values():
        if len(group) > 1 and group[0][0] < FINALIST_COUNT <= group[-1][0]:
            ordered = _order_qualification_cut_group(state, rows, group, manual)
            for (index, _), row in zip(group, ordered):
                rows[index] = row
    return rows


def tie_groups(state, phase):
    rows = [
        r for r in standings(state, phase) if r["active"] and not r.get("disqualified")
    ]
    grouped = {}
    for i, row in enumerate(rows):
        grouped.setdefault(row["units"], []).append((i, row["id"]))
    if phase == "qualification":
        return []
    return [group for group in grouped.values() if len(group) > 1]


def tag_tie_groups(state):
    groups = []
    tag_names = sorted(
        {
            tag
            for person in state.get("participants") or []
            for tag in person.get("tags") or []
        }
    )
    qualification_rows = {
        row["id"]: row
        for row in standings(state, "qualification")
        if row["active"] and not row.get("disqualified")
    }
    for tag in tag_names:
        tagged = [
            qualification_rows[person["id"]]
            for person in state.get("participants") or []
            if tag in (person.get("tags") or []) and person["id"] in qualification_rows
        ]
        tagged.sort(key=lambda row: (-row["units"], -row["first_bloods"], row["id"]))
        if len(tagged) > 1 and tagged[0]["units"] == tagged[1]["units"]:
            groups.append(
                [
                    (index, row["id"])
                    for index, row in enumerate(tagged)
                    if row["units"] == tagged[0]["units"]
                ]
            )
    return groups


def tie_set_groups(state, phase, competitor_ids, matches):
    """Rank a single complete set without adding its points to other phases."""
    competitor_ids = list(competitor_ids)
    if len(competitor_ids) < 2 or len(set(competitor_ids)) != len(competitor_ids):
        fail("A tie-break requires at least two distinct athletes.")
    expected = {frozenset(pair) for pair in combinations(competitor_ids, 2)}
    actual = [frozenset((match["a"], match["b"])) for match in matches]
    if len(actual) != len(expected) or set(actual) != expected:
        fail("The tie-break matches do not match the tied athletes.")
    if not all(match.get("confirmed") for match in matches):
        fail("Complete all matches in the tie-break first.")
    result = standings({**state, phase: [{"matches": matches}]}, phase)
    groups = []
    last_units = None
    for row in result:
        if not groups or row["units"] != last_units:
            groups.append([])
            last_units = row["units"]
        groups[-1].append(row["id"])
    return groups


def _tie_rounds_from_groups(state, groups, arenas):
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
    return rounds


def generate_ties(state, phase, *, arenas=None):
    if phase == "qualification":
        fail("Qualification-cut ties are decided without extra matches.")
    if phase == "tag_ties":
        if state.get("tag_ties"):
            fail("Tie-break matches have already been generated.")
        if not qualification_complete(state):
            fail("Complete all qualification rounds.")
        groups = tag_tie_groups(state)
        if not groups:
            fail("There is no deciding tie in this phase.")
        state["tag_ties"] = _tie_rounds_from_groups(state, groups, arenas)
        return
    key = "final_ties"
    if state[key]:
        fail("Tie-break matches have already been generated.")
    if not state[phase] or not all(r["closed"] for r in state[phase]):
        fail("Close the regular matches first.")
    groups = tie_groups(state, phase)
    if any(item.get("phase") == "final_ties" for item in state.get("tie_break_sets", [])):
        from .tie_break_sets import validate_source_groups

        validate_source_groups(state, "final_ties")
    if not groups:
        fail("There is no deciding tie in this phase.")
    state[key] = _tie_rounds_from_groups(state, groups, arenas)


def resolved_order(state, phase, resolved_ids=None):
    if phase == "qualification":
        return qualification_cut_order(state, resolved_ids)
    rows = [
        r for r in standings(state, phase) if r["active"] and not r.get("disqualified")
    ]
    groups = tie_groups(state, phase)
    if not groups:
        return rows
    if any(item.get("phase") == "final_ties" for item in state.get("tie_break_sets", [])):
        from .tie_break_sets import resolved_group_order

        for group in groups:
            ids = [competitor_id for _, competitor_id in group]
            ordered_ids = resolved_group_order(state, "final_ties", None, ids)
            if ordered_ids is None:
                fail("The tie-break is still tied. Resolve it before publication.")
            ordered = [next(row for row in rows if row["id"] == competitor_id) for competitor_id in ordered_ids]
            for (index, _), row in zip(group, ordered):
                rows[index] = row
        return rows
    key = "final_ties"
    if not state[key] or not all(r["closed"] for r in state[key]):
        fail(
            "There is a deciding tie. Generate and complete the tie-break matches first."
        )
    current_ids = {competitor_id for group in groups for _, competitor_id in group}
    generated_ids = {
        competitor_id
        for round_data in state[key]
        for match in round_data["matches"]
        for competitor_id in (match["a"], match["b"])
    }
    if current_ids != generated_ids:
        fail(
            "Current ties no longer match the generated tie-break. Invalidate the tie-break and generate it again."
        )
    tie_rows = {r["id"]: r for r in standings(state, key)}
    manual = list(resolved_ids or [])
    for group in groups:
        ids = [i for _, i in group]
        # Separate sporting ranking, never credits in the regular phase.
        if any(i not in tie_rows for i in ids):
            fail("The tie-break is incomplete.")
        ordered = []
        for units in sorted({tie_rows[i]["units"] for i in ids}, reverse=True):
            tied = [i for i in ids if tie_rows[i]["units"] == units]
            if len(tied) > 1:
                selected = [i for i in manual if i in tied]
                if sorted(selected) != sorted(tied) or len(selected) != len(tied):
                    fail(
                        "The tie-break ended in a tie. Staff must record the remaining order."
                    )
                tied = selected
            ordered.extend(next(row for row in rows if row["id"] == i) for i in tied)
        for (idx, _), row in zip(group, ordered):
            rows[idx] = row
    return rows


def generate_finals(
    state, *, arenas=None, qualification_configured=True, resolved_ids=None
):
    if state["finals"]:
        fail("The final phase has already been generated.")
    if qualification_configured:
        update_round_target(state)
        if not qualification_complete(state):
            fail("Complete all qualification rounds.")
        rows = resolved_order(state, "qualification", resolved_ids)
        rows = (
            sorted(
                rows[:FINALIST_COUNT],
                key=lambda row: (-row["units"], -row["first_bloods"], row["id"]),
            )
            + rows[FINALIST_COUNT:]
        )
    else:
        rows = [
            row
            for row in standings(state)
            if row["active"] and not row.get("disqualified")
        ]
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


def finalist_ids(state):
    return {
        competitor_id
        for round_data in state["finals"]
        for match in round_data["matches"]
        for competitor_id in (match["a"], match["b"])
    }


def generated_finalists_still_match_qualification(state):
    """Check the final against the cut. A finalist's black card changes nothing here.

    A card on a qualification match may predate the final or be recorded after it.
    Card timing is not stored, so accept the final if it matches the cut with or
    without each such card's effect on its match. The athlete stays disqualified.
    """
    penalties = state.get("penalties") or []
    linked = [
        index
        for index, penalty in enumerate(penalties)
        if penalty["color"] == "black" and penalty.get("match_id") is not None
    ]
    for count in range(len(linked) + 1):
        for ignored in combinations(linked, count):
            adjusted = [
                {**penalty, "match_id": None} if index in ignored else penalty
                for index, penalty in enumerate(penalties)
            ]
            if _finalists_match_cut({**state, "penalties": adjusted}):
                return True
    return False


def _finalists_match_cut(state):
    finalists = finalist_ids(state)
    try:
        decided = qualification_cut_order(state, keep_ids=finalists)
        return {row["id"] for row in decided[: len(finalists)]} == finalists
    except CompetitionError:
        # The cut needs a staff order. Accept any choice among the tied athletes.
        rows = [
            row
            for row in standings(state, "qualification")
            if row["active"]
            and (not row.get("disqualified") or row["id"] in finalists)
        ]
        boundary_units = rows[len(finalists) - 1]["units"]
        must_qualify = {r["id"] for r in rows if r["units"] > boundary_units}
        tied = {r["id"] for r in rows if r["units"] == boundary_units}
        return must_qualify <= finalists <= must_qualify | tied


def promotion_groups(state):
    """Return the tied-on-points groups that can fill disqualified finalists' places."""
    finalists = finalist_ids(state)
    vacancies = len(finalists & disqualified_ids(state))
    groups = []
    if vacancies:
        rows = [
            row
            for row in standings(state, "qualification")
            if row["active"]
            and not row.get("disqualified")
            and row["id"] not in finalists
        ]
        for _, tied in groupby(rows, key=lambda row: row["units"]):
            if sum(map(len, groups)) >= vacancies:
                break
            groups.append([row["id"] for row in tied])
    return groups, vacancies


def promoted_order(state, resolved_ids=None):
    groups, vacancies = promotion_groups(state)
    promoted = []
    for group in groups:
        if len(group) > 1:
            selected = [i for i in resolved_ids or [] if i in group]
            if sorted(selected) != sorted(group):
                fail("Promoted places are tied. Staff must record the remaining order.")
            group = selected
        promoted.extend(group)
    return promoted[:vacancies]


def publish_results(state, *, finals_configured=True, resolved_ids=None):
    if finals_configured:
        if not state["finals"] or not all(r["closed"] for r in state["finals"]):
            fail("Close all three final rounds.")
        if state["qualification"] and not generated_finalists_still_match_qualification(
            state
        ):
            fail(
                "Current qualifiers no longer match the generated final. Invalidate the final and generate it again."
            )
        rows = standings(state, "finals")
        if any(not r["active"] and not r.get("disqualified") for r in rows):
            fail(
                "A finalist is inactive or disqualified. Review their status before publication."
            )
        state["final_order"] = [
            row["id"] for row in resolved_order(state, "finals", resolved_ids)
        ] + promoted_order(state, resolved_ids)
    else:
        if not qualification_complete(state):
            fail("Complete all qualification rounds.")
        active_rows = resolved_order(state, "qualification", resolved_ids)
        inactive_rows = [
            row
            for row in standings(state, "qualification")
            if not row["active"] and not row.get("disqualified")
        ]
        state["final_order"] = [row["id"] for row in active_rows] + [
            row["id"] for row in inactive_rows
        ]
    state["completed"] = True
