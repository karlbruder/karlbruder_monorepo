"""Apply the published scoring rules to an ordered exchange list."""

from .penalty_effects import (
    apply_yellow_deductions,
    interrupting_competitors,
    yellow_deduction,
)
from .sporting_errors import fail


def first_blood_competitor(match):
    exchanges = sorted(
        match.get("exchanges") or [],
        key=lambda item: item.get("number") or 0,
    )
    for item in exchanges:
        if item.get("kind") in ("none", "inconclusive"):
            continue
        if (item.get("points") or 0) > 0 and item.get("side") in ("a", "b"):
            return match[item["side"]]
    return None


def score_match(state, m, data):
    if m["confirmed"]:
        fail("This result is confirmed. Reopen the match before editing.")
    limit = state.get("max_exchanges_per_match", 7)
    deciding = bool(state.get("deciding_match"))
    exchanges = data["exchanges"]
    seconds = [a["seconds"] for a in exchanges if a.get("seconds") is not None]
    if seconds != sorted(seconds):
        fail("Exchange times must be in ascending order.")
    valid_count = sum(a["kind"] != "inconclusive" for a in exchanges)
    if not deciding and valid_count > limit:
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
    net_a, net_b = apply_yellow_deductions(state, m, scores[0], scores[1])
    if deciding:
        _reject_extra_deciding_play(state, m, exchanges, limit)
        if (
            data["confirmed"]
            and data["outcome"] == "normal"
            and not interrupted
            and net_a == net_b
        ):
            fail("A deciding match continues until the scores differ.")
    if (
        data["confirmed"]
        and data["outcome"] == "normal"
        and not interrupted
        and valid_count < limit
        and not data["time_expired"]
    ):
        fail("Reach the exchange limit or confirm that time expired.")
    if data["confirmed"] and len(interrupted) == 2 and data["outcome"] != "both_absent":
        fail("Both athletes have an interrupting card. Record an explicit decision.")
    m.update(data)
    m.update(
        score_a=net_a,
        score_b=net_b,
        first_blood=first,
    )


def _reject_extra_deciding_play(state, match, exchanges, limit):
    # Card timing is not stored. Any current yellow may or may not have applied yet,
    # so only reject a lead that no combination of them could have cancelled.
    slack_a, slack_b = (
        yellow_deduction(state, match.get("id"), match[side]) for side in ("a", "b")
    )
    scores = [0, 0]
    valid = 0
    for item in exchanges[:-1]:
        if item["kind"] == "inconclusive":
            continue
        valid += 1
        if item["kind"] != "none":
            points = (
                state.get("control_points", 3)
                if item["kind"] == "control"
                else state["points"][item["kind"]]
            )
            scores[0 if item["side"] == "a" else 1] += points
        difference = scores[0] - scores[1]
        if valid >= limit and (difference > slack_a or difference < -slack_b):
            fail("The deciding match already ended when the scores separated.")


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
