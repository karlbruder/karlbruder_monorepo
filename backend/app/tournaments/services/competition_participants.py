"""Validate a complete roster import before changing the competition state."""
from datetime import date
from uuid import uuid4
from unicodedata import normalize


def identity(name: str, club: str) -> tuple[str, str]:
    def key(value: str) -> str:
        return " ".join(normalize("NFKC", value).casefold().split())
    return key(name), key(club)


def practice_years_from_start(year: int | None) -> int | None:
    """Convert a registration or CSV start year without guessing missing data."""
    current_year = date.today().year
    if type(year) is int and current_year - 100 <= year <= current_year:
        return current_year - year
    return None


def prepare_participants(existing, entries, capacity: int):
    """Return additions atomically; keep distinct registered IDs for homonyms."""
    if not entries:
        raise ValueError("Nenhum competidor selecionado.")
    linked = {p["registration_id"] for p in existing if p.get("registration_id") is not None}
    identities = {}
    for person in existing:
        identities.setdefault(identity(person["name"], person["club"]), []).append(person.get("registration_id"))
    additions = []
    for registration_id, name, club, experience in entries:
        name, club = name.strip(), club.strip()
        if experience is not None and (type(experience) is not int or not 0 <= experience <= 100):
            raise ValueError("Informe entre 0 e 100 anos de experiência ou deixe em branco.")
        if not name or (registration_id is None and not club):
            raise ValueError("Informe o nome e a escola de todos os competidores avulsos.")
        if len(name) > 200 or len(club) > 200:
            raise ValueError("Nome e escola devem ter até 200 caracteres.")
        if registration_id is not None and registration_id in linked:
            continue
        key = identity(name, club)
        previous = identities.get(key, [])
        if previous and (registration_id is None or None in previous):
            raise ValueError(f"Possível competidor duplicado: {name} — {club}. Revise a lista antes de importar.")
        if len(existing) + len(additions) >= capacity:
            raise ValueError("Capacidade máxima atingida. Nenhum competidor deste lote foi adicionado.")
        additions.append({"id": uuid4().hex, "registration_id": registration_id, "name": name,
                          "club": club, "experience": experience,
                          "experience_known": experience is not None, "active": True})
        identities.setdefault(key, []).append(registration_id)
        if registration_id is not None:
            linked.add(registration_id)
    return additions
