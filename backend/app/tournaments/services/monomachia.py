"""Monomachia-specific sporting rules used by the shared bracket engine."""

FINALIST_COUNT = 4
VALID_EXCHANGE_LIMIT = 7


def build_four_finalist_round_robin_pairings(
    finalist_ids: list[str],
) -> list[list[tuple[str, str]]]:
    if len(finalist_ids) != FINALIST_COUNT:
        raise ValueError("Monomachia finals require four finalists.")
    first, second, third, fourth = finalist_ids
    return [
        [(first, fourth), (second, third)],
        [(first, third), (second, fourth)],
        [(first, second), (third, fourth)],
    ]
