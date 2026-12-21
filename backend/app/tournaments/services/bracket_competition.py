"""Competition calculations for the supplied Monomachia regulation, v30.11.26."""
from collections import Counter
from datetime import datetime, timezone
from secrets import token_hex
from uuid import uuid4

from . import swiss_pairing as swiss
from .arena_allocation import allocate_round
from .monomachia import FINALIST_COUNT, VALID_EXCHANGE_LIMIT, build_four_finalist_round_robin_pairings

class CompetitionError(ValueError):
    pass


def fail(message):
    raise CompetitionError(message)


def new_state(points):
    return {"points": points, "participants": [], "qualification": [], "finals": [],
            "qualification_ties": [], "final_ties": [], "round_count": None, "completed": False, "published": False}


def standings(state, phase="qualification"):
    # Ranking units are 1/42 point. 1 + margin/10.5 = (42 + 4*margin)/42.
    ids = None if phase == "qualification" else {p for r in state[phase] for m in r["matches"] for p in (m["a"], m["b"])}
    rows = {p["id"]: {"id": p["id"], "name": p["name"], "club": p["club"], "active": p["active"],
                      "for": 0, "against": 0, "wins": 0, "losses": 0, "draws": 0, "balance": 0,
                      "units": 0, "first_bloods": 0, "byes": 0, "fights": 0} for p in state["participants"] if ids is None or p["id"] in ids}
    for r in state[phase]:
        if r.get("bye") is not None and r.get("closed"):
            row = rows[r["bye"]]; row["units"] += 42; row["byes"] += 1
        for m in r["matches"]:
            if not m["confirmed"]: continue
            a, b = rows[m["a"]], rows[m["b"]]
            sa, sb = m["score_a"], m["score_b"]
            for x, y, own, other in ((a,b,sa,sb),(b,a,sb,sa)):
                x["for"] += own; x["against"] += other
                x["balance"] += own - other
            if m.get("first_blood"): rows[m["first_blood"]]["first_bloods"] += 1
            result = m.get("outcome", "normal")
            if result == "both_absent":
                a["units"] -= 42*m.get("red_a",0); b["units"] -= 42*m.get("red_b",0)
                continue
            if result == "normal":
                a["fights"] += 1; b["fights"] += 1
            if result in ("a_absent", "b_absent"):
                winner, loser = (b,a) if result == "a_absent" else (a,b)
                winner["wins"] += 1; loser["losses"] += 1; winner["units"] += 42; winner["fights"] += 1
            elif sa == sb:
                a["draws"] += 1; b["draws"] += 1
                if sa != 0: a["units"] += 21; b["units"] += 21
            else:
                winner, loser = (a,b) if sa > sb else (b,a)
                winner["wins"] += 1; loser["losses"] += 1
                bonus_margin = abs(max(sa, 0) - max(sb, 0))
                winner["units"] += 42 + min(84, 4*bonus_margin)
            a["units"] -= 42*m.get("red_a",0); b["units"] -= 42*m.get("red_b",0)
    return sorted(rows.values(), key=lambda r: (-r["units"], -r["first_bloods"], r["id"]))


def match(a,b):
    return {"id": uuid4().hex, "a": a, "b": b, "assaults": [], "score_a": 0, "score_b": 0,
            "confirmed": False, "video": "", "outcome": "normal", "first_blood": None,
            "yellow_a": 0, "yellow_b": 0, "red_a": 0, "red_b": 0}


def update_round_target(state):
    """Use the configured count, or calculate the default before qualification."""
    rounds = state["qualification"]
    if state["completed"] or state["finals"] or state.get("qualification_ties"):
        return
    if rounds and state.get("round_count") is not None:
        return
    configured = state.get("configured_round_count")
    if configured is not None:
        state["round_count"] = configured
        return
    size = (state.get("qualification_field_size", len(state["participants"])) if rounds
            else sum(bool(person["active"]) for person in state["participants"]))
    if size < 2:
        state["round_count"] = None
        return
    state["round_count"] = max((size - 1).bit_length(), len(rounds))


class PairingAuthorizationRequired(CompetitionError):
    pass


def pairing_context(state, seed, *, require_finalists=True):
    players = [p for p in state["participants"] if p["active"]]
    if len(players) < 2:
        fail("At least two active athletes are required.")
    if require_finalists and not state["qualification"] and len(players) < FINALIST_COUNT:
        fail("At least four active athletes are required for the final.")
    previous = Counter(frozenset((m["a"], m["b"])) for r in state["qualification"] for m in r["matches"])
    return swiss.build_context(players, standings(state), previous,
                               state["round_count"] - len(state["qualification"]),
                               not state["qualification"], seed)


def choose_pairing(ctx, allow_rematches, actor, manual=None, reserve=None):
    if allow_rematches and not actor:
        fail("An organizer must authorize rematches.")
    try:
        current, certificate, method, strict = swiss.choose(
            ctx, reserve, allow_rematches=allow_rematches, manual=manual)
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


def generate_round(state, *, allow_rematches=False, actor=None, seed=None, arenas=None, require_finalists=True):
    if state["completed"] or state["finals"] or state.get("qualification_ties") or state.get("qualification_early_finish"):
        fail("Qualification has already ended.")
    rounds = state["qualification"]
    if rounds and not rounds[-1]["closed"]:
        fail("Close the previous round before generating another.")
    working = {**state}
    update_round_target(working)
    if not working["round_count"] or len(rounds) >= working["round_count"]:
        fail("All qualification rounds have already been generated.")
    ctx = pairing_context(working, seed or token_hex(16), require_finalists=require_finalists)
    chosen, plan, info = choose_pairing(ctx, allow_rematches, actor,
                                        reserve=state.get("swiss_plan"))
    draft = {"number": len(rounds)+1, "matches": [match(a,b) for a,b in chosen["pairs"]],
             "bye": chosen["bye"], "closed": False, "published": False, "pairing": info}
    allocate_round(draft, state["participants"], arenas)
    rounds.append(draft)
    if len(rounds) == 1:
        state["qualification_field_size"] = len(ctx["ids"])
    state["round_count"] = working["round_count"]
    state["swiss_plan"] = plan


def finish_qualification_early(state, *, confirmed, actor):
    if not confirmed:
        fail("Confirm the early end of qualification.")
    if state["completed"] or state["finals"] or state.get("qualification_ties") or state.get("qualification_early_finish"):
        fail("Qualification has already ended.")
    rounds = state["qualification"]
    if not rounds or not all(round_["closed"] for round_ in rounds):
        fail("Close the current round before ending qualification.")
    update_round_target(state)
    if not state["round_count"] or len(rounds) >= state["round_count"]:
        fail("Qualification has completed the planned rounds.")
    state["qualification_early_finish"] = {
        "actor": actor, "at": datetime.now(timezone.utc).isoformat(),
        "completed_rounds": len(rounds), "planned_rounds": state["round_count"],
    }
    state.pop("swiss_plan", None)


def qualification_complete(state):
    return bool(state["qualification"]) and all(round_["closed"] for round_ in state["qualification"]) and (
        bool(state.get("qualification_early_finish")) or len(state["qualification"]) == state["round_count"]
    )


def edit_pairing(state, round_number, pairs, bye, *, allow_rematches=False, actor=None):
    rounds = state["qualification"]
    if not rounds or rounds[-1]["number"] != round_number:
        fail("Only the latest qualification draft can be changed.")
    draft = rounds[-1]
    if draft["published"] or draft["closed"] or any(m["confirmed"] or m["assaults"] or m.get("video") for m in draft["matches"]):
        fail("Only a draft without results or videos can be changed.")
    if not actor:
        fail("Identify the organizer responsible for the review.")
    prior = {**state, "qualification": rounds[:-1]}
    update_round_target(prior)
    old_info = draft.get("pairing", {})
    ctx = pairing_context(prior, old_info.get("seed") or token_hex(16), require_finalists=False)
    current = swiss.encode(pairs, bye)
    old_pairs = {"pairs": [[m["a"],m["b"]] for m in draft["matches"]], "bye": draft["bye"]}
    reserve = [old_pairs, *state.get("swiss_plan", [])]
    chosen, plan, info = choose_pairing(ctx, allow_rematches, actor, current, reserve)
    # Keep original generation and append an audit entry for every manual edit.
    info["original"] = old_info.get("original", {k:v for k,v in old_info.items() if k != "edits"} or {"generated":old_pairs,"method":"legacy"})
    info["edits"] = [*old_info.get("edits", []), {"actor": actor, "at": info["created_at"], "before": old_pairs,
                    "after": chosen, "method": info["method"], "authorized_by": info["authorized_by"],
                    "strict_future": info["strict_future"], "certificate":info["certificate"]}]
    unchanged = {swiss.edge(m["a"],m["b"]):m for m in draft["matches"]}
    draft["matches"] = [unchanged.get(swiss.edge(a,b)) or match(a,b) for a,b in chosen["pairs"]]
    allocate_round(draft, state["participants"], draft.get("arenas"))
    draft["bye"] = chosen["bye"]
    draft["pairing"] = info
    state["round_count"] = prior["round_count"]
    state["swiss_plan"] = plan


def validate_pairing_publication(state, draft):
    if draft.get("published"):
        return
    info = draft.get("pairing")
    if not info:
        fail("This draft is outdated. Review and save the pairings before publication.")
    prior = {**state, "qualification": state["qualification"][:-1]}
    ctx = pairing_context(prior, info["seed"], require_finalists=False)
    current = swiss.encode([(m["a"],m["b"]) for m in draft["matches"]], draft["bye"])
    if not swiss.validate_round(ctx, current, info["strict_future"]):
        fail("The pairing is no longer valid. Review the draft.")
    if info["strict_future"]:
        plan = [current] + [swiss.encode(r["pairs"], r["bye"]) for r in state.get("swiss_plan", [])]
        if not swiss.validate_plan(ctx, plan):
            fail("The plan for future rounds is no longer valid. Review the draft.")
    elif not info.get("authorized_by"):
        fail("The rematch exception was not authorized.")


def tie_groups(state, phase):
    rows = [r for r in standings(state, phase) if r["active"]]
    grouped = {}
    for i, row in enumerate(rows): grouped.setdefault(row["units"], []).append((i,row["id"]))
    return [group for group in grouped.values() if len(group)>1 and (phase=="finals" or group[0][0]<FINALIST_COUNT<=group[-1][0])]


def generate_ties(state, phase, *, arenas=None):
    key = "qualification_ties" if phase=="qualification" else "final_ties"
    if state[key]: fail("Tie-break matches have already been generated.")
    if not state[phase] or not all(r["closed"] for r in state[phase]): fail("Close the regular matches first.")
    if phase=="qualification":
        update_round_target(state)
        if not qualification_complete(state): fail("Complete all qualification rounds.")
    groups=tie_groups(state,phase)
    if not groups: fail("There is no deciding tie in this phase.")
    rounds=[]
    for group in groups:
        ids=[i for _,i in group]
        if len(ids)%2: ids.append(None)
        for n in range(len(ids)-1):
            if n>=len(rounds): rounds.append({"number":n+1,"matches":[],"bye":None,"closed":False,"published":False})
            for a,b in zip(ids[:len(ids)//2],reversed(ids[len(ids)//2:])):
                if a is not None and b is not None: rounds[n]["matches"].append(match(a,b))
            ids=[ids[0],ids[-1],*ids[1:-1]]
    for draft in rounds:
        allocate_round(draft, state["participants"], arenas)
    state[key]=rounds


def resolved_order(state,phase):
    rows=[r for r in standings(state,phase) if r["active"]]
    groups=tie_groups(state,phase)
    if not groups: return rows
    key="qualification_ties" if phase=="qualification" else "final_ties"
    if not state[key] or not all(r["closed"] for r in state[key]): fail("There is a deciding tie. Generate and complete the tie-break matches first.")
    tie_rows={r["id"]:r for r in standings(state,key)}
    for group in groups:
        ids=[i for _,i in group]
        # Separate sporting ranking, never credits in the regular phase.
        if any(i not in tie_rows for i in ids): fail("The tie-break is incomplete.")
        if len({tie_rows[i]["units"] for i in ids})!=len(ids): fail("The tie-break ended in a tie. Staff must decide on another match before publication.")
        ordered=sorted((rows[idx] for idx,_ in group),key=lambda r:-tie_rows[r["id"]]["units"])
        for (idx,_),row in zip(group,ordered): rows[idx]=row
    return rows


def generate_finals(state, *, arenas=None, qualification_configured=True):
    if state["finals"]: fail("The final phase has already been generated.")
    if qualification_configured:
        update_round_target(state)
        if not qualification_complete(state): fail("Complete all qualification rounds.")
        rows = resolved_order(state,"qualification")
    else:
        rows = [row for row in standings(state) if row["active"]]
    if len(rows)<FINALIST_COUNT: fail("The rules require four active finalists.")
    finals_pairings = build_four_finalist_round_robin_pairings([row["id"] for row in rows[:FINALIST_COUNT]])
    state["finals"] = [{"number":i+1,"matches":[match(x,y) for x,y in pairs],"bye":None,"closed":False,"published":False} for i,pairs in enumerate(finals_pairings)]
    for draft in state["finals"]:
        allocate_round(draft, state["participants"], arenas)


def score_match(state, m, data):
    if m["confirmed"]: fail("This result is confirmed. Later changes require review.")
    assaults = data["assaults"]
    seconds = [a["seconds"] for a in assaults if a.get("seconds") is not None]
    if seconds != sorted(seconds): fail("Bound times must be in ascending order.")
    if sum(a["kind"] != "inconclusive" for a in assaults)>VALID_EXCHANGE_LIMIT: fail("A match can have at most seven valid bounds.")
    scores = [0,0]; first = None
    for index, item in enumerate(assaults):
        if item["kind"] in ("none","inconclusive"):
            if item["side"] != "none": fail("A non-scoring bound cannot have a winning side.")
            item["points"] = 0
        else:
            if item["side"] not in ("a","b"): fail("Select the side that scored.")
            points = 3 if item["kind"] == "control" else state["points"][item["kind"]]
            item["points"] = points
            pos = 0 if item["side"] == "a" else 1
            scores[pos] += points
            if points and first is None: first = m[item["side"]]
        item["number"] = index+1
    if data["confirmed"] and data["outcome"] == "normal" and sum(a["kind"] != "inconclusive" for a in assaults)<VALID_EXCHANGE_LIMIT and not data["time_expired"]: fail("Record seven bounds or confirm that time expired.")
    m.update(data)
    m.update(score_a=scores[0]-data["yellow_a"],score_b=scores[1]-data["yellow_b"],first_blood=first)


def publish_results(state, *, finals_configured=True):
    if finals_configured:
        if not state["finals"] or not all(r["closed"] for r in state["finals"]): fail("Close all three final rounds.")
        rows=standings(state,"finals")
        if any(not r["active"] for r in rows): fail("A finalist is inactive. Review their status before publication.")
        state["final_order"] = [r["id"] for r in resolved_order(state,"finals")]
    else:
        if not qualification_complete(state): fail("Complete all qualification rounds.")
        active_rows = resolved_order(state, "qualification")
        inactive_rows = [row for row in standings(state, "qualification") if not row["active"]]
        state["final_order"] = [row["id"] for row in active_rows] + [row["id"] for row in inactive_rows]
    state["completed"] = True
