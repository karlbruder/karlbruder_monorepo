"""Swiss MWPM with a validated rolling-horizon feasibility certificate.

NetworkX Blossom optimizes the current round with integer lexicographic costs.
Future rounds are only hypothetical: no prediction of sporting results.
"""

from collections import Counter
from hashlib import sha256
from itertools import combinations
from random import Random
from time import monotonic

import networkx as nx

from app.tournaments.brackets.club_names import normalize_club, similar_clubs

VERSION = "swiss-blossom-lookahead-v5"
BYE = "__bye__"


def pairing_key(value):
    """Keep integer competitor IDs ordered ahead of the bye sentinel."""
    if value == BYE:
        return (1, 0)
    return (0, value)


def ordered_vertices(vertices):
    return sorted(vertices, key=pairing_key)


def ordered_edges(edges):
    return sorted(edges, key=lambda pair: (pairing_key(pair[0]), pairing_key(pair[1])))


def experience_difference(a, b):
    """Unknown practice years do not create an artificial experience penalty."""
    if (
        all(isinstance(value, int) and not isinstance(value, bool) for value in (a, b))
        and 0 <= a <= 100
        and 0 <= b <= 100
    ):
        return abs(a - b)
    return 0


class PairingError(ValueError):
    pass


class AuthorizationRequired(PairingError):
    pass


def edge(a, b):
    return tuple(ordered_vertices((a, b)))


def encode(pairs, bye=None):
    return ordered_edges(
        [edge(a, b) for a, b in pairs] + ([edge(bye, BYE)] if bye is not None else [])
    )


def decode(round_edges):
    pairs = [list(e) for e in round_edges if BYE not in e]
    bye = next((b if a == BYE else a for a, b in round_edges if BYE in (a, b)), None)
    return {"pairs": pairs, "bye": bye}


def random_cost(seed, a, b, salt="current"):
    return (
        int.from_bytes(sha256(f"{seed}:{salt}:{a}:{b}".encode()).digest()[:4], "big")
        % 1024
    )


def build_context(
    players, rows, history, remaining, first, seed, *, avoid_club_opponents=False
):
    ids = ordered_vertices(p["id"] for p in players)
    if BYE in ids or len(ids) != len(set(ids)) or len(ids) < 2:
        raise PairingError("The athlete list is invalid for pairing.")
    ranks = {r["id"]: i for i, r in enumerate(r for r in rows if r["id"] in ids)}
    stats = {r["id"]: r for r in rows}
    values = (
        {
            p["id"]: p.get("experience")
            if p.get("experience_known", p.get("experience") not in (None, 0))
            else None
            for p in players
        }
        if first
        else {i: stats[i]["units"] for i in ids}
    )
    vertices = ids + ([BYE] if len(ids) % 2 else [])
    deficits = {i: 0 for i in ids}
    byes = {i: stats[i]["byes"] for i in ids}
    previous = {
        edge(*tuple(e)): count
        for e, count in history.items()
        if len(e) == 2 and all(i in ids for i in e)
    }
    clubs = {p["id"]: normalize_club(p.get("club")) for p in players} if first else {}
    club_conflicts = (
        {
            (a, b)
            for a, b in combinations(ids, 2)
            if avoid_club_opponents
            and similar_clubs(clubs.get(a, ""), clubs.get(b, ""))
        }
        if first
        else set()
    )
    costs = {}
    for a, b in combinations(ordered_vertices(vertices), 2):
        club_cost = (int((a, b) in club_conflicts),) if first else ()
        # Avoid using an unknown year as a cost-free substitute for a known
        # opponent. Compare known experience whenever club eligibility allows.
        mixed_experience = (
            (int((values.get(a) is None) != (values.get(b) is None)),)
            if first and BYE not in (a, b)
            else ((0,) if first else ())
        )
        if BYE in (a, b):
            i = b if a == BYE else a
            # Fairness applies only to the single BYE: first avoid a repeat BYE,
            # then prefer fewer BYEs and a smaller remaining fight deficit.
            costs[a, b] = (
                0,
                int(byes[i] > 0),
                byes[i],
                deficits[i],
                *club_cost,
                *mixed_experience,
                0,
                0,
                0,
                random_cost(seed, a, b),
            )
        else:
            costs[a, b] = (
                int(previous.get((a, b), 0) > 0),
                0,
                0,
                0,
                *club_cost,
                *mixed_experience,
                experience_difference(values[a], values[b])
                if first
                else abs(values[a] - values[b]),
                0 if first else abs(ranks[a] - ranks[b]),
                abs(stats[a]["first_bloods"] - stats[b]["first_bloods"]),
                random_cost(seed, a, b),
            )
    return {
        "ids": ids,
        "vertices": ordered_vertices(vertices),
        "deficits": deficits,
        "byes": byes,
        "previous": previous,
        "costs": costs,
        "remaining": remaining,
        "seed": seed,
        "first": first,
        "club_conflicts": club_conflicts,
    }


def total_cost(pairs, costs):
    return tuple(
        sum(costs[e][k] for e in pairs) for k in range(len(next(iter(costs.values()))))
    )


def integer_weights(costs, m):
    """Global lexicographic weights, not merely per-edge priorities."""
    maxima = [
        max(v[k] for v in costs.values())
        for k in range(len(next(iter(costs.values()))))
    ]
    weights = [1] * len(maxima)
    for k in range(len(maxima) - 2, -1, -1):
        weights[k] = 1 + m * sum(
            weights[j] * maxima[j] for j in range(k + 1, len(maxima))
        )
    return weights


def matching(vertices, costs):
    if not costs:
        return None
    weights = integer_weights(costs, len(vertices) // 2)
    graph = nx.Graph()
    graph.add_nodes_from(ordered_vertices(vertices))
    for (a, b), v in sorted(
        costs.items(),
        key=lambda item: (pairing_key(item[0][0]), pairing_key(item[0][1])),
    ):
        graph.add_edge(a, b, weight=sum(x * w for x, w in zip(v, weights)))
    result = nx.min_weight_matching(graph, weight="weight")
    if len(result) * 2 != len(vertices):
        return None
    return ordered_edges(edge(a, b) for a, b in result)


def eligible_edges(
    ctx, strict, deficits=None, remaining=None, used=None, *, first_round=True
):
    deficits = ctx["deficits"] if deficits is None else deficits
    remaining = ctx["remaining"] if remaining is None else remaining
    used = set(ctx["previous"]) if used is None else used
    return {
        e: v
        for e, v in ctx["costs"].items()
        if (BYE in e and deficits[e[1] if e[0] == BYE else e[0]] < remaining)
        or (BYE not in e and (not strict or e not in used))
    }


def validate_round(ctx, edges, strict):
    actual = [i for e in edges for i in e]
    if ordered_vertices(actual) != ctx["vertices"] or any(
        e not in ctx["costs"] for e in edges
    ):
        return False
    allowed = eligible_edges(ctx, strict)
    return all(e in allowed for e in edges)


def validate_plan(ctx, plan, strict=True):
    if plan is None or len(plan) != ctx["remaining"]:
        return False
    used = set(ctx["previous"])
    counts = Counter()
    for round_index, pairs in enumerate(plan):
        if ordered_vertices(i for e in pairs for i in e) != ctx["vertices"]:
            return False
        for e in pairs:
            if e not in ctx["costs"]:
                return False
            if BYE in e:
                continue
            if strict and e in used:
                return False
            used.add(e)
            counts.update(e)
    return all(counts[i] >= d for i, d in ctx["deficits"].items())


def load_reserve(ctx, reserve):
    if not reserve:
        return None
    try:
        plan = [encode(r["pairs"], r.get("bye")) for r in reserve]
    except (TypeError, ValueError, KeyError):
        return None
    return plan if validate_plan(ctx, plan) else None


def circle_plan(ctx, first=None):
    """Constructive 1-factorization of a complete graph (dummy for odd N)."""
    if ctx["previous"] or ctx["remaining"] > len(ctx["vertices"]) - 1:
        return None
    v = ctx["vertices"][:]
    Random(ctx["seed"]).shuffle(v)
    if first is not None:
        # Any perfect matching of a complete graph can be its first factor.
        # Map its edges to the opposite positions of the circle method.
        v = [a for a, b in first] + [b for a, b in reversed(first)]
    plan = []
    for _ in range(ctx["remaining"]):
        plan.append(
            ordered_edges(
                edge(a, b) for a, b in zip(v[: len(v) // 2], reversed(v[len(v) // 2 :]))
            )
        )
        v = [v[0], v[-1], *v[1:-1]]
    return plan if validate_plan(ctx, plan) else None


def quick_completion(ctx, first, strict, attempts=3):
    """Try cheap matching completions; every returned certificate is validated."""
    for attempt in range(attempts):
        plan = [first] if first is not None else []
        used = set(ctx["previous"])
        deficits = ctx["deficits"].copy()
        byes = ctx["byes"].copy()

        def consume(pairs):
            for e in pairs:
                if BYE in e:
                    byes[e[1] if e[0] == BYE else e[0]] += 1
                else:
                    used.add(e)
                    for i in e:
                        deficits[i] = max(0, deficits[i] - 1)

        if first is not None:
            consume(first)
        while len(plan) < ctx["remaining"]:
            remaining = ctx["remaining"] - len(plan)
            allowed = eligible_edges(
                ctx, strict, deficits, remaining, used, first_round=not plan
            )
            costs = {}
            for a, b in allowed:
                i = b if a == BYE else a
                costs[a, b] = (
                    (
                        int(byes[i] > 0),
                        byes[i],
                        deficits[i],
                        0,
                        random_cost(ctx["seed"], a, b, f"{attempt}:{remaining}"),
                    )
                    if BYE in (a, b)
                    else (
                        0,
                        0,
                        0,
                        int((a, b) in used),
                        random_cost(ctx["seed"], a, b, f"{attempt}:{remaining}"),
                    )
                )
            selected = matching(ctx["vertices"], costs)
            if selected is None:
                break
            plan.append(selected)
            consume(selected)
        if validate_plan(ctx, plan, strict):
            return plan
    return None


def impossible_strict(ctx):
    r = ctx["remaining"]
    allowed = [e for e in ctx["costs"] if BYE not in e and e not in ctx["previous"]]
    degree = Counter(i for e in allowed for i in e)
    return any(ctx["deficits"][i] > min(r, degree[i]) for i in ctx["ids"]) or len(
        allowed
    ) < r * (len(ctx["ids"]) // 2)


def milp_completion(ctx, first=None, limit=3.0, optimize=False, fallback=None):
    """Binary feasibility/optimization model using HiGHS MILP.

    Optimize current-round criteria in separate integer-valued stages so
    floating point solver coefficients never encode the large Blossom weights.
    Unknown/timeout is distinct from proven infeasible. Never accept an invalid
    incumbent, even if the solver reports success.
    """
    import numpy as np
    from scipy.optimize import Bounds, LinearConstraint, milp
    from scipy.sparse import coo_matrix

    if impossible_strict(ctx):
        return None, "infeasible"
    deadline = monotonic() + limit
    rcount = ctx["remaining"]
    allowed = [e for e in ctx["costs"] if BYE in e or e not in ctx["previous"]]
    variables = [(r, e) for r in range(rcount) for e in allowed]
    if len(variables) > 200_000:
        return fallback if validate_plan(ctx, fallback) else None, "limit"
    indices = {v: k for k, v in enumerate(variables)}
    # One assignment per vertex/round, at most one actual confrontation per pair,
    # and enough actual confrontations for every athlete over the horizon.
    rows = []
    cols = []
    vals = []
    lows = []
    highs = []

    def constraint(entries, lo, hi):
        row = len(lows)
        for j, v in entries:
            rows.append(row)
            cols.append(j)
            vals.append(v)
        lows.append(lo)
        highs.append(hi)

    incident = {i: [e for e in allowed if i in e] for i in ctx["vertices"]}
    for r in range(rcount):
        for i in ctx["vertices"]:
            constraint(((indices[r, e], 1) for e in incident[i]), 1, 1)
    for e in allowed:
        if BYE not in e:
            constraint(((indices[r, e], 1) for r in range(rcount)), 0, 1)
    for i, d in ctx["deficits"].items():
        constraint(
            (
                (indices[r, e], 1)
                for r in range(rcount)
                for e in incident[i]
                if BYE not in e
            ),
            d,
            np.inf,
        )
    nvars = len(variables)
    low = np.zeros(nvars)
    high = np.ones(nvars)
    if first is not None:
        if any(e not in allowed for e in first):
            return None, "infeasible"
        for e in allowed:
            low[indices[0, e]] = high[indices[0, e]] = int(e in first)
    best = fallback if validate_plan(ctx, fallback) else None

    def extract(result):
        if result.x is None:
            return None
        plan = [[] for _ in range(rcount)]
        for (r, e), value in zip(variables, result.x):
            if value > 0.5:
                plan[r].append(e)
        plan = [ordered_edges(p) for p in plan]
        return (
            plan
            if validate_plan(ctx, plan) and (first is None or plan[0] == first)
            else None
        )

    stages = list(range(len(next(iter(ctx["costs"].values()))))) if optimize else [None]
    for stage in stages:
        objective = np.zeros(nvars)
        if stage is not None:
            for e in allowed:
                objective[indices[0, e]] = ctx["costs"][e][stage]
            if not objective.any():
                continue
        budget = deadline - monotonic()
        if budget <= 0:
            return best, "limit"
        matrix = coo_matrix((vals, (rows, cols)), shape=(len(lows), nvars)).tocsc()
        try:
            result = milp(
                objective,
                integrality=np.ones(nvars),
                bounds=Bounds(low, high),
                constraints=LinearConstraint(matrix, lows, highs),
                options={"time_limit": budget, "mip_rel_gap": 0.0},
            )
        except (ValueError, RuntimeError):
            # A solver failure is not proof of infeasibility. Retain only an
            # independently validated certificate; otherwise block the draft.
            return best, "limit"
        found = extract(result)
        if found is not None and (
            best is None
            or total_cost(found[0], ctx["costs"]) < total_cost(best[0], ctx["costs"])
        ):
            best = found
        if not optimize:
            if found is not None:
                return found, "feasible"
            return None, "infeasible" if result.status == 2 else "limit"
        if result.status != 0 or found is None:
            return (
                best,
                "infeasible" if result.status == 2 and best is None else "limit",
            )
        optimum = total_cost(found[0], ctx["costs"])[stage]
        constraint(
            (
                (indices[0, e], ctx["costs"][e][stage])
                for e in allowed
                if ctx["costs"][e][stage]
            ),
            optimum,
            optimum,
        )
    return best, "optimal" if best is not None else "limit"


def choose(ctx, reserve=None, allow_rematches=False, manual=None):
    """Return current matching, its certificate, and honest optimization status."""
    if ctx["remaining"] < 1:
        raise PairingError("No qualification rounds remain.")
    if manual is not None and not validate_round(ctx, manual, False):
        raise PairingError(
            "Each active athlete must appear exactly once. Check the bye and remaining matches."
        )
    old = load_reserve(ctx, reserve) or circle_plan(ctx)
    strict_costs = eligible_edges(ctx, True)
    current = manual if manual is not None else matching(ctx["vertices"], strict_costs)
    strict_possible = not impossible_strict(ctx)
    if current is not None and validate_round(ctx, current, True) and strict_possible:
        certificate = None
        if old and current in old:
            certificate = [current] + [r for r in old if r != current]
        if not validate_plan(ctx, certificate):
            certificate = circle_plan(ctx, current) or quick_completion(
                ctx, current, True
            )
        if certificate is None:
            certificate, _ = milp_completion(ctx, current, limit=2.0)
        if certificate is not None:
            return (
                current,
                certificate,
                "manual" if manual is not None else "blossom_optimal",
                True,
            )
    if manual is None and strict_possible:
        # Best reserved first round, with all remaining rounds still available.
        fallback = None
        if old:
            candidates = [pairs for pairs in old if validate_round(ctx, pairs, True)]
            if candidates:
                best = min(
                    candidates, key=lambda pairs: total_cost(pairs, ctx["costs"])
                )
                fallback = [best] + [r for r in old if r != best]
        certificate, status = milp_completion(
            ctx, limit=4.0, optimize=True, fallback=fallback
        )
        if certificate is not None:
            return (
                certificate[0],
                certificate,
                "horizon_optimal" if status == "optimal" else "viable_incumbent",
                True,
            )
    if not allow_rematches:
        raise AuthorizationRequired("Pairing authorization required")
    if manual is None:
        # Authorization relaxes ONLY the rematch restriction; still minimize the
        # count of repeated confrontations before every sporting criterion.
        current = matching(ctx["vertices"], eligible_edges(ctx, False))
    if current is None:
        raise PairingError(
            "No complete pairing is possible. Review the active athletes."
        )
    certificate = quick_completion(ctx, current, False, attempts=1)
    if certificate is None:
        raise PairingError(
            "Could not schedule the remaining rounds. Review the active athletes."
        )
    return (
        current,
        certificate,
        "manual_exception" if manual is not None else "blossom_exception",
        False,
    )


def audit(ctx, current, method, strict, actor, authorized):
    import scipy

    return {
        "algorithm": VERSION,
        "networkx_version": nx.__version__,
        "scipy_version": scipy.__version__,
        "seed": ctx["seed"],
        "method": method,
        "strict_future": strict,
        "rematches": sum(e in ctx["previous"] for e in current),
        "authorized_by": actor if authorized and not strict else None,
        "objective_criteria": [
            "rematches",
            "repeated_bye",
            "previous_byes",
            "bye_fight_deficit",
            *(["same_club", "mixed_known_experience"] if ctx["first"] else []),
            "experience_or_ranking_points_difference",
            "ranking_distance",
            "first_bloods_difference",
            "seed_tiebreak",
        ],
        "objective": list(total_cost(current, ctx["costs"])),
        "weights": [
            str(w)
            for w in integer_weights(
                eligible_edges(ctx, strict), len(ctx["vertices"]) // 2
            )
        ],
        "input": {
            "active_ids": ctx["ids"],
            "deficits": ctx["deficits"],
            "byes": ctx["byes"],
            "remaining": ctx["remaining"],
            "previous": [
                [list(e), n]
                for e, n in sorted(
                    ctx["previous"].items(),
                    key=lambda item: (pairing_key(item[0][0]), pairing_key(item[0][1])),
                )
            ],
            "edge_costs": [
                [list(e), list(v)]
                for e, v in sorted(
                    ctx["costs"].items(),
                    key=lambda item: (pairing_key(item[0][0]), pairing_key(item[0][1])),
                )
            ],
            "club_conflicts": [list(e) for e in ordered_edges(ctx["club_conflicts"])],
        },
        "generated": decode(current),
    }
