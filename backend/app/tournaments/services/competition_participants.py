"""Validate a complete roster import before changing the competition state."""
from uuid import uuid4
from unicodedata import normalize


def identity(name: str, club: str) -> tuple[str, str]:
    def key(value: str) -> str:
        return " ".join(normalize("NFKC", value).casefold().split())
    return key(name), key(club)


def prepare_participants(existing, entries, capacity: int):
    """Return additions atomically; keep distinct registered IDs for homonyms."""
    if not entries:
        raise ValueError("Nenhum competidor selecionado.")
    linked = {p["registration_id"] for p in existing if p.get("registration_id") is not None}
    identities = {}
    for person in existing:
        identities.setdefault(identity(person["name"], person["club"]), []).append(person.get("registration_id"))
    additions = []
    for rid, name, club, experience in entries:
        name, club = name.strip(), club.strip()
        if not name or (rid is None and not club):
            raise ValueError("Informe o nome e a escola de todos os competidores avulsos.")
        if len(name) > 200 or len(club) > 200:
            raise ValueError("Nome e escola devem ter até 200 caracteres.")
        if rid is not None and rid in linked:
            continue
        key = identity(name, club)
        previous = identities.get(key, [])
        if previous and (rid is None or None in previous):
            raise ValueError(f"Possível competidor duplicado: {name} — {club}. Revise a lista antes de importar.")
        if len(existing) + len(additions) >= capacity:
            raise ValueError("Capacidade máxima atingida. Nenhum competidor deste lote foi adicionado.")
        additions.append({"id": uuid4().hex, "registration_id": rid, "name": name,
                          "club": club, "experience": experience, "active": True})
        identities.setdefault(key, []).append(rid)
        if rid is not None:
            linked.add(rid)
    return additions
