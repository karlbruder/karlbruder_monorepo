"""Allocate completed pairings to balanced arena queues without changing opponents."""
from functools import lru_cache

from .school_names import normalize_club, similar_clubs


def select_arenas(settings, count, numbers=None):
    """Select configured arenas and retain count-only requests for existing clients."""
    configured = settings.get("arenas") or []
    if numbers is not None:
        if count is not None:
            raise ValueError("Selecione as arenas ou informe a quantidade, não ambos.")
        available = {arena["number"]: arena for arena in configured}
        if (not numbers or len(numbers) != len(set(numbers))
                or any(type(number) is not int or number not in available for number in numbers)):
            raise ValueError("Selecione arenas distintas configuradas neste torneio.")
        return [dict(arena) for arena in configured if arena["number"] in numbers]
    if not configured:
        if count is not None:
            raise ValueError("Configure as arenas nas informações do torneio primeiro.")
        return []
    if type(count) is not int or not 1 <= count <= len(configured):
        raise ValueError(f"Selecione de 1 a {len(configured)} arenas para gerar a rodada.")
    return [dict(arena) for arena in configured[:count]]


def allocate_round(round_data, participants, arenas):
    """Minimize the number of conflicting matches, then conflicting athletes.

    Every arena gets floor(M/K) or ceil(M/K) matches. Dummy assignments
    consume only optional slots, leaving all mandatory slots occupied. A
    cyclic preference breaks equivalent costs without sacrificing either
    conflict objective. The match order remains the original pairing order.
    """
    if not arenas:
        return

    from scipy.optimize import linear_sum_assignment

    matches = round_data["matches"]
    total, count = len(matches), len(arenas)
    snapshot = [
        {"number": arena["number"], "school": arena.get("school") or "",
         "judge_name": arena.get("judge_name") or ""}
        for arena in arenas
    ]
    round_data["arenas"] = snapshot
    if not total:
        return

    normal = lru_cache(maxsize=None)(normalize_club)
    schools = {p["id"]: normal(p.get("club") or "") for p in participants}
    judges = [normal(arena["school"]) for arena in snapshot]
    conflicts = [
        [sum(similar_clubs(schools.get(m[side], ""), judge) for side in ("a", "b"))
         for judge in judges]
        for m in matches
    ]

    base, extra = divmod(total, count)
    slots = [(j, False) for j in range(count) for _ in range(base)]
    if extra:
        slots.extend((j, True) for j in range(count))

    # One conflict-free match dominates any possible change in athlete
    # conflicts, and one athlete conflict dominates all cyclic tie costs.
    tie_scale = total * max(0, count - 1) + 1
    def cost(i, j):
        hits = conflicts[i][j]
        return (int(hits > 0) * (2 * total + 1) + hits) * tie_scale + (j - i % count) % count

    costs = [[cost(i, j) for j, _ in slots] for i in range(total)]
    forbidden = total * max(max(row) for row in costs) + 1
    costs.extend(
        [[0 if optional else forbidden for _, optional in slots]
         for _ in range(len(slots) - total)]
    )
    rows, columns = linear_sum_assignment(costs)

    for i, slot in zip(rows, columns):
        if i >= total:
            continue
        j, _ = slots[slot]
        m = matches[i]
        m["arena_number"] = snapshot[j]["number"]
        m["arena_conflicts"] = conflicts[i][j]
        m["arena_school_unknown"] = not judges[j] or any(
            not schools.get(m[side], "") for side in ("a", "b")
        )
