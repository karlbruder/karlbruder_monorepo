"""Derive phase rankings from confirmed results and closed byes."""


def standings(state, phase="qualification"):
    # Ranking units are 1/42 point. 1 + margin/10.5 = (42 + 4*margin)/42.
    ids = (
        None
        if phase == "qualification"
        else {p for r in state[phase] for m in r["matches"] for p in (m["a"], m["b"])}
    )
    rows = {
        p["id"]: {
            "id": p["id"],
            "name": p["name"],
            "club": p["club"],
            "active": p["active"],
            "for": 0,
            "against": 0,
            "wins": 0,
            "losses": 0,
            "draws": 0,
            "balance": 0,
            "units": 0,
            "first_bloods": 0,
            "byes": 0,
            "fights": 0,
        }
        for p in state["participants"]
        if ids is None or p["id"] in ids
    }
    for r in state[phase]:
        if r.get("bye") is not None and r.get("closed"):
            row = rows[r["bye"]]
            row["units"] += 42
            row["byes"] += 1
        for m in r["matches"]:
            if not m["confirmed"]:
                continue
            a, b = rows[m["a"]], rows[m["b"]]
            sa, sb = m["score_a"], m["score_b"]
            for x, y, own, other in ((a, b, sa, sb), (b, a, sb, sa)):
                x["for"] += own
                x["against"] += other
                x["balance"] += own - other
            if m.get("first_blood"):
                rows[m["first_blood"]]["first_bloods"] += 1
            result = m.get("outcome", "normal")
            if result == "both_absent":
                a["units"] -= 42 * m.get("red_a", 0)
                b["units"] -= 42 * m.get("red_b", 0)
                continue
            if result == "normal":
                a["fights"] += 1
                b["fights"] += 1
            if result in ("a_absent", "b_absent"):
                winner, loser = (b, a) if result == "a_absent" else (a, b)
                winner["wins"] += 1
                loser["losses"] += 1
                winner["units"] += 42
                winner["fights"] += 1
            elif sa == sb:
                a["draws"] += 1
                b["draws"] += 1
                if sa != 0:
                    a["units"] += 21
                    b["units"] += 21
            else:
                winner, loser = (a, b) if sa > sb else (b, a)
                winner["wins"] += 1
                loser["losses"] += 1
                bonus_margin = abs(max(sa, 0) - max(sb, 0))
                winner["units"] += 42 + min(84, 4 * bonus_margin)
            a["units"] -= 42 * m.get("red_a", 0)
            b["units"] -= 42 * m.get("red_b", 0)
    return sorted(
        rows.values(), key=lambda r: (-r["units"], -r["first_bloods"], r["id"])
    )
