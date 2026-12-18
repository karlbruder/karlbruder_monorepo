"""Offline tests of the opt-in production roster source."""
from datetime import date

import httpx
import pytest

from app.tournaments.services import production_registrations as prod
from app.tournaments.services.competition_participants import prepare_participants


@pytest.fixture
def local_token(monkeypatch):
    monkeypatch.setenv("ENV_NAME", "local")
    monkeypatch.setenv(prod.TOKEN_ENV, "test-only-not-a-credential")


def test_disabled_by_default(monkeypatch):
    monkeypatch.setenv("ENV_NAME", "local")
    monkeypatch.delenv(prod.TOKEN_ENV, raising=False)
    assert not prod.enabled()
    with pytest.raises(prod.ProductionRosterError):
        prod.tournaments()


def test_disabled_in_deployed_environment(monkeypatch, local_token):
    monkeypatch.setenv("ENV_NAME", "prod")
    assert not prod.enabled()


def test_read_only_request(monkeypatch, local_token):
    def post(url, **kwargs):
        assert url == prod.URL
        assert url.endswith("/database/query/read-only")
        assert kwargs["headers"]["Authorization"] == "Bearer test-only-not-a-credential"
        assert "public.tournaments" in kwargs["json"]["query"]
        assert kwargs["follow_redirects"] is False
        return httpx.Response(201, json=[{"id": 5, "name": "Monomachia"}])
    monkeypatch.setattr(prod.httpx, "post", post)
    assert prod.tournaments() == [{"id": 5, "name": "Monomachia"}]


def test_permission_error_does_not_expose_token(monkeypatch, local_token):
    monkeypatch.setattr(prod.httpx, "post", lambda *a, **kw: httpx.Response(403, text="sensitive error body"))
    with pytest.raises(prod.ProductionRosterError, match="database_read") as exc:
        prod.tournaments()
    assert "sensitive" not in str(exc.value)


def test_selected_registration_and_pass_filters(monkeypatch):
    def query(sql):
        assert "r.tournament_id = 8" in sql
        assert "tp.tournament_id = r.tournament_id" in sql
        assert "r.registration_status != 'cancelled'" in sql
        assert "r.id IN (2,3)" in sql and "tp.id IN (5)" in sql
        return [{"id": 2}, {"id": 3}]
    monkeypatch.setattr(prod, "_query", query)
    assert len(prod.registrations(8, [3, 2, 2], [5])) == 2


def test_source_ids_do_not_collide_and_repeat_import_is_skipped():
    original = prepare_participants([], [(1, "Local", "A", 0)], 60)
    entries = prod.entries([{"id": 1, "name": "Remoto", "club": "B", "hema_started_year": date.today().year - 3}])
    additions = prepare_participants(original, entries, 60)
    assert additions[0]["registration_id"] == "krb-prod:1"
    assert additions[0]["experience"] == 3
    assert prepare_participants(original + additions, entries, 60) == []


def test_invalid_experience_is_unknown():
    assert prod.entries([{"id": 1, "name": "Atleta", "club": "", "hema_started_year": 6000}])[0][-1] is None


def test_resolve_by_slug_not_local_id(monkeypatch):
    monkeypatch.setattr(prod, "tournaments", lambda: [
        {"id": 9, "name": "Monomachia 2027", "slug": "monomachia-2027"},
        {"id": 3, "name": "Other event", "slug": "other"},
    ])
    assert prod.resolve_tournament_id(3, "Different title", "monomachia-2027") == 9
    assert prod.resolve_tournament_id(3, "monomachia 2027", "test-slug") == 9
    assert prod.resolve_tournament_id(3, "Unknown", "unknown") is None


def test_new_local_event_ignores_old_mapping(monkeypatch):
    monkeypatch.setenv("KRB_PROD_ROSTER_TOURNAMENT_MAP", '{"5": 1}')
    monkeypatch.setattr(prod, "tournaments", lambda: [{"id": 1, "name": "Monomachia"}])
    assert prod.resolve_tournament_id(5, "Teste", "teste") is None


def test_catalog_query_for_unmatched_event(monkeypatch):
    def query(sql):
        assert "JOIN public.tournaments t ON t.id = r.tournament_id" in sql
        assert "tp.tournament_id = r.tournament_id" in sql
        assert "r.tournament_id = 5" not in sql
        assert "r.registration_status != 'cancelled'" in sql
        return [{"id": 1, "source_tournament_id": 1}, {"id": 2, "source_tournament_id": 8}]
    monkeypatch.setattr(prod, "_query", query)
    assert len(prod.registrations(None)) == 2


def test_catalog_import_revalidates_selected_ids_and_passes(monkeypatch):
    def query(sql):
        assert "r.id IN (2,3)" in sql and "tp.id IN (5,6)" in sql
        assert "tp.tournament_id = r.tournament_id" in sql
        return [{"id": 2}, {"id": 3}]
    monkeypatch.setattr(prod, "_query", query)
    assert len(prod.registrations(None, [3, 2], [6, 5])) == 2
    assert prod.registrations(None, [2], []) == []


def test_ambiguous_tournament_names_are_not_guessed(monkeypatch):
    monkeypatch.setattr(prod, "tournaments", lambda: [
        {"id": 1, "name": "Same", "slug": "first"},
        {"id": 2, "name": "Same", "slug": "second"},
    ])
    assert prod.resolve_tournament_id(1, "Same", "unknown") is None


def test_production_database_identity():
    from types import SimpleNamespace
    assert prod.is_production_database(SimpleNamespace(host=f"db.{prod.PROJECT_REF}.supabase.co", username="postgres"))
    assert prod.is_production_database(SimpleNamespace(host="aws-0-us-east-2.pooler.supabase.com", username=f"postgres.{prod.PROJECT_REF}"))
    assert not prod.is_production_database(SimpleNamespace(host="db", username="postgres"))
    assert not prod.is_production_database(SimpleNamespace(host="aws-0-us-east-2.pooler.supabase.com", username="postgres.dev"))


def test_current_year_is_known_zero_and_missing_year_is_unknown():
    current = date.today().year
    rows = [
        {"id": 1, "name": "Ana", "club": "A", "hema_started_year": current},
        {"id": 2, "name": "Bia", "club": "B", "hema_started_year": None},
    ]
    people = prepare_participants([], prod.entries(rows), 60)
    assert people[0]["experience"] == 0 and people[0]["experience_known"]
    assert people[1]["experience"] is None and not people[1]["experience_known"]
