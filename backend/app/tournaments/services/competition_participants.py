"""Validate a complete roster import before changing the competition state."""
from datetime import date
from uuid import uuid4


def practice_years_from_start(year: int | None) -> int | None:
    """Convert a registration or CSV start year without guessing missing data."""
    current_year = date.today().year
    if isinstance(year, int) and not isinstance(year, bool) and current_year - 100 <= year <= current_year:
        return current_year - year
    return None


def prepare_participants(existing, entries, capacity: int):
    """Return additions atomically, deduplicating only known registration IDs."""
    if not entries:
        raise ValueError("Nenhum competidor selecionado.")
    linked = {p["registration_id"] for p in existing if p.get("registration_id") is not None}
    additions = []
    for registration_id, name, club, experience in entries:
        name, club = name.strip(), club.strip()
        if experience is not None and (not isinstance(experience, int) or isinstance(experience, bool) or not 0 <= experience <= 100):
            raise ValueError("Informe entre 0 e 100 anos de experiência ou deixe em branco.")
        if not name or (registration_id is None and not club):
            raise ValueError("Informe o nome e a escola de todos os competidores avulsos.")
        if len(name) > 200 or len(club) > 200:
            raise ValueError("Nome e escola devem ter até 200 caracteres.")
        if registration_id is not None and registration_id in linked:
            continue
        if len(existing) + len(additions) >= capacity:
            raise ValueError("Capacidade máxima atingida. Nenhum competidor deste lote foi adicionado.")
        additions.append({"id": uuid4().hex, "registration_id": registration_id, "name": name,
                          "club": club, "experience": experience,
                          "experience_known": experience is not None, "active": True})
        if registration_id is not None:
            linked.add(registration_id)
    return additions
