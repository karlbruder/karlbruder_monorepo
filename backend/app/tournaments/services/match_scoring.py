"""Apply the published scoring rules to an ordered exchange list."""

from .penalty_effects import apply_yellow_deductions, interrupting_competitors
from .sporting_errors import fail


def score_match(state, m, data):
    if m["confirmed"]:
        fail("This result is confirmed. Later changes require review.")
    limit = state.get("max_exchanges_per_match", 7)
    exchanges = data["exchanges"]
    seconds = [a["seconds"] for a in exchanges if a.get("seconds") is not None]
    if seconds != sorted(seconds):
        fail("Exchange times must be in ascending order.")
    if sum(a["kind"] != "inconclusive" for a in exchanges) > limit:
        fail("The exchange limit has been reached.")
    scores = [0, 0]
    first = None
    for index, item in enumerate(exchanges):
        if item["kind"] in ("none", "inconclusive"):
            if item["side"] != "none":
                fail("A non-scoring exchange cannot have a winning side.")
            item["points"] = 0
        else:
            if item["side"] not in ("a", "b"):
                fail("Select the side that scored.")
            points = (
                state.get("control_points", 3)
                if item["kind"] == "control"
                else state["points"][item["kind"]]
            )
            item["points"] = points
            pos = 0 if item["side"] == "a" else 1
            scores[pos] += points
            if points and first is None:
                first = m[item["side"]]
        item["number"] = index + 1
    interrupted = interrupting_competitors(state, m)
    if (
        data["confirmed"]
        and data["outcome"] == "normal"
        and not interrupted
        and sum(a["kind"] != "inconclusive" for a in exchanges) < limit
        and not data["time_expired"]
    ):
        fail("Reach the exchange limit or confirm that time expired.")
    if data["confirmed"] and len(interrupted) == 2:
        fail("Both athletes have an interrupting card. Record an explicit decision.")
    net_a, net_b = apply_yellow_deductions(state, m, scores[0], scores[1])
    m.update(data)
    m.update(
        score_a=net_a,
        score_b=net_b,
        first_blood=first,
    )


def rescore_saved_match(state, match, points, control_points):
    scores = [0, 0]
    first = None
    for item in match.get("exchanges") or []:
        if item["kind"] in ("none", "inconclusive"):
            continue
        awarded = control_points if item["kind"] == "control" else points[item["kind"]]
        pos = 0 if item["side"] == "a" else 1
        scores[pos] += awarded
        if awarded and first is None:
            first = match[item["side"]]
    net_a, net_b = apply_yellow_deductions(state, match, scores[0], scores[1])
    match["score_a"] = net_a
    match["score_b"] = net_b
    match["first_blood"] = first
