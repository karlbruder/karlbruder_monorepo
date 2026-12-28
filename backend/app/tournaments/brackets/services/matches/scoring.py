"""Apply the published scoring rules to an ordered exchange list."""

from app.tournaments.brackets.exceptions import fail_input
from app.tournaments.brackets.services.matches.penalty_effects import (
    apply_yellow_deductions,
    find_match_interrupting_competitors,
    sum_match_yellow_card_deductions,
)
from app.tournaments.brackets.exceptions import fail
from app.tournaments.brackets.schemas.state import (
    SIDES,
    BracketState,
    CompetitorId,
    Exchange,
    MatchResultUpdate,
    MatchState,
)


SCORELESS_KINDS = frozenset({"none", "inconclusive", "double", "afterblow", "ringout"})


def find_first_blood_competitor(match: MatchState) -> CompetitorId | None:
    exchanges = sorted(
        match.get("exchanges") or [],
        key=lambda item: item.get("number") or 0,
    )
    for item in exchanges:
        if item.get("kind") in SCORELESS_KINDS:
            continue
        if (item.get("points") or 0) > 0 and item.get("side") in ("a", "b"):
            return match["a"] if item["side"] == "a" else match["b"]
    return None


def _read_control_points(state: BracketState) -> int:
    value = state.get("control_points", 3)
    assert value is not None
    return value


def score_match_exchanges(state: BracketState, m: MatchState, data: MatchResultUpdate) -> None:
    if m["confirmed"]:
        fail("This result is confirmed. Reopen the match before editing.")
    limit = state.get("max_exchanges_per_match", 7)
    deciding = bool(state.get("deciding_match"))
    exchanges = data["exchanges"]
    valid_count = len(exchanges)
    if not deciding:
        assert limit is not None
        if valid_count > limit:
            fail("The exchange limit has been reached.")
    scores = [0, 0]
    first = None
    for index, item in enumerate(exchanges):
        if item["kind"] in SCORELESS_KINDS:
            if item["side"] != "none":
                fail_input("A non-scoring exchange cannot have a winning side.")
            item["points"] = 0
        else:
            if item["side"] not in ("a", "b"):
                fail_input("Select the side that scored.")
            points = (
                _read_control_points(state) if item["kind"] == "control" else state["points"][item["kind"]]
            )
            item["points"] = points
            pos = 0 if item["side"] == "a" else 1
            scores[pos] += points
            if points and first is None:
                first = m["a"] if item["side"] == "a" else m["b"]
        item["number"] = index + 1
    interrupted = find_match_interrupting_competitors(state, m)
    net_a, net_b = apply_yellow_deductions(state, m, scores[0], scores[1])
    if deciding:
        _reject_exchanges_after_match_decided(state, m, exchanges, limit)
        if (
            data["confirmed"]
            and data["outcome"] == "normal"
            and not interrupted
            and net_a == net_b
        ):
            fail("A deciding match continues until the scores differ.")
    if data["confirmed"] and len(interrupted) == 2 and data["outcome"] != "both_absent":
        fail("Both athletes have an interrupting card. Record an explicit decision.")
    m.update(data)
    m.update({"score_a": net_a, "score_b": net_b, "first_blood": first})


def _reject_exchanges_after_match_decided(
    state: BracketState,
    match: MatchState,
    exchanges: list[Exchange],
    limit: int | None,
) -> None:
    # Card timing is not stored. Any current yellow may or may not have applied yet,
    # so only reject a lead that no combination of them could have cancelled.
    slack_a, slack_b = (
        sum_match_yellow_card_deductions(state, match.get("id"), match[side]) for side in SIDES
    )
    scores = [0, 0]
    valid = 0
    for item in exchanges[:-1]:
        valid += 1
        if item["kind"] not in SCORELESS_KINDS:
            points = (
                _read_control_points(state) if item["kind"] == "control" else state["points"][item["kind"]]
            )
            scores[0 if item["side"] == "a" else 1] += points
        difference = scores[0] - scores[1]
        assert limit is not None
        if valid >= limit and (difference > slack_a or difference < -slack_b):
            fail("The deciding match already ended when the scores separated.")


def rescore_saved_match(
    state: BracketState,
    match: MatchState,
    points: dict[str, int],
    control_points: int | None,
) -> None:
    scores = [0, 0]
    first = None
    for item in match.get("exchanges") or []:
        if item["kind"] in SCORELESS_KINDS:
            continue
        if item["kind"] == "control":
            assert control_points is not None
            awarded = control_points
        else:
            awarded = points[item["kind"]]
        pos = 0 if item["side"] == "a" else 1
        scores[pos] += awarded
        if awarded and first is None:
            first = match["a"] if item["side"] == "a" else match["b"]
    net_a, net_b = apply_yellow_deductions(state, match, scores[0], scores[1])
    match["score_a"] = net_a
    match["score_b"] = net_b
    match["first_blood"] = first
