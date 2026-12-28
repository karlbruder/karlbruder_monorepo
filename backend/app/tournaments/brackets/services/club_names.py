"""Shared club-name matching for pairings and arena assignments."""
from difflib import SequenceMatcher
from unicodedata import combining, normalize

CLUB_ALIASES = {
    "karlbruder": ("karlbruder", "kalbruder", "karlbruder itapira", "st karlbruder itapira"),
    "stahlfechter": ("stahlfechter", "stalhfechet", "stahlfechter rosa del pueblo"),
    "compagnia di marte": (
        "compagnia di marte", "a compagnia", "compagnia",
        "compaginia", "a compaginia", "compaginia di marte",
        "compaginia de marte", "compagnia de marte",
    ),
    "alcateia de prata": ("alcateia de prata",),
    "grifo de fogo": ("grifo de fogo", "grifo de fogo bauru"),
}
CLUB_SIMILARITY = 0.90
UNKNOWN_CLUBS = {
    "",
    "sem clube",
    "sem clube informado",
    "sem escola",
    "sem escola informada",
}


def are_club_names_similar(a: str, b: str) -> bool:
    """Compare substantial names conservatively and deterministically."""
    if not a or not b:
        return False
    if a == b:
        return True
    if min(len(a), len(b)) < 8 or (a in CLUB_ALIASES and b in CLUB_ALIASES):
        return False
    a, b = sorted((a, b))
    return SequenceMatcher(None, a, b, autojunk=False).ratio() >= CLUB_SIMILARITY


def normalize_club_name(club: str | None) -> str:
    """Resolve known aliases without modifying the athlete's stored club."""
    if not club:
        return ""
    name = normalize("NFKD", club.casefold())
    name = "".join(char for char in name if not combining(char))
    name = " ".join("".join(c if c.isalnum() else " " for c in name).split())
    if name in UNKNOWN_CLUBS:
        return ""
    for canonical, aliases in CLUB_ALIASES.items():
        if name in aliases:
            return canonical
    candidates = {
        canonical for canonical, aliases in CLUB_ALIASES.items()
        if f" {canonical} " in f" {name} "
        or any(are_club_names_similar(name, alias) for alias in aliases)
    }
    return next(iter(candidates)) if len(candidates) == 1 else name
