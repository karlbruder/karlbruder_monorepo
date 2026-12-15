"""Opt-in read-only production roster source for local development only."""
import os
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
    return _paged(lambda last: f"SELECT id, name FROM public.tournaments WHERE id > {last} ORDER BY id")


def registrations(tournament_id: int, registration_ids=None, pass_ids=None):
    tournament_id = int(tournament_id)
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
               tp.id AS pass_id, p.name AS pass_name
        FROM public.tournament_registrations r
        JOIN public.tournament_products tp ON tp.id = r.tournament_product_id
        JOIN public.products p ON p.id = tp.product_id
        WHERE r.tournament_id = {tournament_id}
          AND tp.tournament_id = {tournament_id}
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
