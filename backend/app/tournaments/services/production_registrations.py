"""Opt-in read-only production roster source for local development only."""
import os
from unicodedata import normalize
from datetime import date

import httpx

PROJECT_REF = "uczsguuiulivstnibwdi"
URL = f"https://api.supabase.com/v1/projects/{PROJECT_REF}/database/query/read-only"
TOKEN_ENV = "KRB_PROD_ROSTER_TOKEN"
PAGE_SIZE = 200


class ProductionRosterError(RuntimeError):
    pass


def enabled():
    return os.getenv("ENV_NAME", "local").lower() == "local" and bool(os.getenv(TOKEN_ENV, "").strip())


def _query(statement):
    if not enabled():
        raise ProductionRosterError("A origem krb-prod não está habilitada no backend local.")
    try:
        response = httpx.post(
            URL, json={"query": statement},
            headers={"Authorization": f"Bearer {os.environ[TOKEN_ENV].strip()}"},
            timeout=20.0, follow_redirects=False,
        )
    except httpx.HTTPError:
        raise ProductionRosterError("Não foi possível conectar ao krb-prod.") from None
    if response.status_code in (401, 403):
        raise ProductionRosterError("Acesso ao krb-prod negado. Verifique o token e a permissão database_read.")
    if not response.is_success:
        raise ProductionRosterError(f"Consulta ao krb-prod falhou (HTTP {response.status_code}).")
    try:
        rows = response.json()
    except ValueError:
        raise ProductionRosterError("Resposta inválida do krb-prod.") from None
    if not isinstance(rows, list) or any(not isinstance(row, dict) for row in rows):
        raise ProductionRosterError("Formato inesperado da resposta do krb-prod.")
    return rows


def _paged(statement):
    last = 0
    result = []
    # Bound work; never silently return a partial roster.
    for _ in range(100):
        rows = _query(statement(last) + f" LIMIT {PAGE_SIZE}")
        if not rows:
            return result
        try:
            ids = [int(row["id"]) for row in rows]
        except (KeyError, TypeError, ValueError):
            raise ProductionRosterError("Identificador inválido na resposta do krb-prod.") from None
        if ids != sorted(set(ids)) or ids[0] <= last:
            raise ProductionRosterError("Paginação inválida do krb-prod.")
        result.extend(rows)
        last = ids[-1]
        if len(rows) < PAGE_SIZE:
            return result
    raise ProductionRosterError("A consulta excedeu o limite de segurança. Contate a administração.")


def tournaments():
    return _paged(lambda last: f"SELECT id, name, slug FROM public.tournaments WHERE id > {last} ORDER BY id")


def is_production_database(url):
    """Only trust a direct connection or pooler identifying the production project."""
    host = (getattr(url, "host", None) or "").lower()
    user = getattr(url, "username", None) or ""
    return host == f"db.{PROJECT_REF}.supabase.co" or (
        host.endswith(".pooler.supabase.com") and user.endswith(f".{PROJECT_REF}")
    )


def resolve_tournament_id(local_id, name, slug):
    """Return a unique production event, or None for the full production catalog.

    Numeric local IDs are not production IDs. Never guess an event when the
    names or slugs do not identify it uniquely. The admin selects the actual
    event/pass and individual registrations from the catalog in that case.
    """
    rows = tournaments()

    def key(value):
        return " ".join(normalize("NFKC", value or "").casefold().split())

    candidates = [row for row in rows if slug and key(row.get("slug")) == key(slug)]
    if not candidates:
        candidates = [row for row in rows if name and key(row.get("name")) == key(name)]
    return candidates[0]["id"] if len(candidates) == 1 else None


def registrations(tournament_id: int | None, registration_ids=None, pass_ids=None):
    # None means all events in krb-prod, not the local database.
    scope = f" AND r.tournament_id = {int(tournament_id)}" if tournament_id is not None else ""
    filters = ""
    if registration_ids is not None:
        if not registration_ids or not pass_ids:
            return []
        ids = ",".join(str(int(i)) for i in sorted(set(registration_ids)))
        passes = ",".join(str(int(i)) for i in sorted(set(pass_ids)))
        filters = f" AND r.id IN ({ids}) AND tp.id IN ({passes})"
    return _paged(lambda last: f"""
        SELECT r.id, COALESCE(NULLIF(TRIM(r.social_name), ''), r.full_name) AS name,
               COALESCE(r.school_or_team_name, '') AS club,
               r.hema_started_year, r.registration_status,
               tp.id AS pass_id, p.name AS pass_name,
               t.id AS source_tournament_id, t.name AS source_tournament_name
        FROM public.tournament_registrations r
        JOIN public.tournament_products tp ON tp.id = r.tournament_product_id
        JOIN public.products p ON p.id = tp.product_id
        JOIN public.tournaments t ON t.id = r.tournament_id
        WHERE tp.tournament_id = r.tournament_id{scope}
          AND r.registration_status != 'cancelled'
          AND r.id > {last}{filters}
        ORDER BY r.id
    """)


def participant_key(registration_id):
    return f"krb-prod:{int(registration_id)}"


def entries(rows):
    result = []
    for row in rows:
        year = row.get("hema_started_year")
        now = date.today().year
        experience = now - year if isinstance(year, int) and now - 100 <= year <= now else 0
        result.append((participant_key(row["id"]), row["name"], row.get("club") or "", experience))
    return result
