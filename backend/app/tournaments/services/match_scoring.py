"""Apply the published scoring rules to an ordered exchange list."""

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
    if (
        data["confirmed"]
        and data["outcome"] == "normal"
        and sum(a["kind"] != "inconclusive" for a in exchanges) < limit
        and not data["time_expired"]
    ):
        fail("Reach the exchange limit or confirm that time expired.")
    m.update(data)
    m.update(
        score_a=scores[0] - data["yellow_a"],
        score_b=scores[1] - data["yellow_b"],
        first_blood=first,
    )
