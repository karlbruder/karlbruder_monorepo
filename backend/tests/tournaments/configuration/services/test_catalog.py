"""Tournament catalog authorization and configuration contracts."""

from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from uuid import uuid4

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi.testclient import TestClient
from jwt.exceptions import PyJWKClientConnectionError

from app.auth.supabase import tokens
from app.core.files import FileStorageError, get_file_storage
from app.main import karlbruder_app
from app.tournaments.models import TournamentDocumentVersion
from config import settings


class StaticJwksClient:
    def __init__(self, key):
        self.key = key

    def get_signing_key_from_jwt(self, _token):
        return SimpleNamespace(key=self.key)


class OfflineJwksClient:
    def get_signing_key_from_jwt(self, _token):
        raise PyJWKClientConnectionError("offline")


@pytest.fixture
def client(monkeypatch):
    from unittest.mock import Mock

    storage = Mock()
    storage.create_presigned_get_url.side_effect = (
        lambda key, **kwargs: f"https://archive.example.test/{key}"
    )
    karlbruder_app.dependency_overrides[get_file_storage] = lambda: storage
    signing_key = ec.generate_private_key(ec.SECP256R1())
    monkeypatch.setattr(
        tokens, "get_jwks_client", lambda: StaticJwksClient(signing_key.public_key())
    )
    with TestClient(karlbruder_app) as test_client:
        yield test_client, signing_key
    karlbruder_app.dependency_overrides.pop(get_file_storage, None)


def _headers(signing_key, role=None, *, user_metadata=None):
    now = datetime.now(UTC)
    token = jwt.encode(
        {
            "iss": settings.issuer,
            "aud": "authenticated",
            "exp": now + timedelta(minutes=5),
            "iat": now,
            "sub": str(uuid4()),
            "role": "authenticated",
            "email": "fixture@example.test",
            "user_metadata": user_metadata or {},
            "app_metadata": {"karlbruder_role": role} if role is not None else {},
        },
        signing_key,
        algorithm="ES256",
        headers={"kid": "fixture-key"},
    )
    return {"Authorization": f"Bearer {token}"}


_slug_serial = 0


def _event(name="Fixture Tournament", *, internal=False, **overrides):
    global _slug_serial
    _slug_serial += 1
    return {
        "name": name,
        "slug": f"fixture-{_slug_serial}",
        "bracket_settings": {"disciplines": [{"discipline": "longsword"}]},
        "starts_at": "2027-01-17T12:00:00Z",
        "is_internal": internal,
        **overrides,
    }


def test_admin_creates_two_generic_tournaments_and_public_reads_are_scoped(client):
    """An admin can create more than one tournament, and the public catalog returns each one.

    Registration rows and the next inscription serial stay out of that response.
    """
    test_client, key = client
    admin = _headers(key, "admin")
    first = test_client.post(
        "/api/staff/tournaments", json=_event("Monomachia Fixture"), headers=admin
    )
    second = test_client.post(
        "/api/staff/tournaments",
        json=_event("Second Fixture"),
        headers=admin,
    )
    assert first.status_code == second.status_code == 201
    first_data, second_data = first.json(), second.json()
    assert first_data["id"] != second_data["id"]
    assert first_data["name"] == "Monomachia Fixture"
    assert first_data["slug"].startswith("fixture-")
    assert "registration_fee_amount" not in first_data
    assert "registration_fee_amount" not in second_data
    assert "discipline" not in first_data
    assert "discipline" not in second_data
    assert "next_registration_number" not in first_data
    assert "registrations" not in first_data

    listing = test_client.get("/api/tournaments")
    assert listing.status_code == 200
    assert {event["id"] for event in listing.json()["items"]} == {
        first_data["id"],
        second_data["id"],
    }
    detail = test_client.get(f"/api/tournaments/{first_data['id']}")
    assert detail.status_code == 200
    assert detail.json()["name"] == first_data["name"]
    assert detail.json()["slug"] == first_data["slug"]
    assert "registration_fee_amount" not in detail.json()


def test_internal_event_is_hidden_from_guest_and_regular_user(client):
    """Guests and regular users see only public events. Guild members and admins also see internal ones."""
    test_client, key = client
    admin = _headers(key, "admin")
    public_tournament_id = test_client.post(
        "/api/staff/tournaments",
        json=_event("Public Fixture", slug="public-fixture"),
        headers=admin,
    ).json()["id"]
    internal_tournament_id = test_client.post(
        "/api/staff/tournaments",
        json=_event("Internal Fixture", internal=True, slug="internal-fixture"),
        headers=admin,
    ).json()["id"]

    for headers in ({}, _headers(key, "regular_user"), _headers(key)):
        listing = test_client.get("/api/tournaments", headers=headers)
        assert listing.status_code == 200
        assert [item["id"] for item in listing.json()["items"]] == [public_tournament_id]
        assert (
            test_client.get(
                f"/api/tournaments/{internal_tournament_id}", headers=headers
            ).status_code
            == 404
        )
        assert (
            test_client.get(
                "/api/tournaments", params={"name": "Internal Fixture"}, headers=headers
            ).json()["items"]
            == []
        )

    for role in ("guild_member", "admin"):
        headers = _headers(key, role)
        listing = test_client.get("/api/tournaments", headers=headers)
        assert {item["id"] for item in listing.json()["items"]} == {
            public_tournament_id,
            internal_tournament_id,
        }
        assert (
            test_client.get(
                f"/api/tournaments/{internal_tournament_id}", headers=headers
            ).status_code
            == 200
        )
        assert [
            event["id"]
            for event in test_client.get(
                "/api/tournaments", params={"name": "Internal Fixture"}, headers=headers
            ).json()["items"]
        ] == [internal_tournament_id]


def test_list_filters_by_name_and_event_dates_and_duplicate_slug_conflicts(client):
    test_client, key = client
    admin = _headers(key, "admin")
    first = test_client.post(
        "/api/staff/tournaments",
        json=_event("Monomachia Fixture", slug="monomachia-2027"),
        headers=admin,
    )
    second = test_client.post(
        "/api/staff/tournaments",
        json=_event(
            "Other Fixture", slug="other-2028", starts_at="2028-03-02T12:00:00Z"
        ),
        headers=admin,
    )
    assert first.status_code == second.status_code == 201
    assert first.json()["slug"] == "monomachia-2027"
    by_name = test_client.get("/api/tournaments", params={"name": "monomachia"})
    assert [item["id"] for item in by_name.json()["items"]] == [first.json()["id"]]
    assert by_name.json()["total"] == 1
    by_date = test_client.get(
        "/api/tournaments",
        params={"starts_from": "2028-03-01", "starts_to": "2028-03-02"},
    )
    assert [item["id"] for item in by_date.json()["items"]] == [second.json()["id"]]
    page = test_client.get("/api/tournaments", params={"limit": 1, "offset": 0})
    assert page.json()["total"] == 2
    assert len(page.json()["items"]) == 1
    assert (
        test_client.get(
            "/api/tournaments",
            params={"starts_from": "2028-02-01", "starts_to": "2028-01-01"},
        ).status_code
        == 422
    )

    duplicate = test_client.post(
        "/api/staff/tournaments",
        json=_event("Another Fixture", slug="monomachia-2027"),
        headers=admin,
    )
    assert duplicate.status_code == 409
    assert duplicate.json()["detail"] == "Tournament slug already exists"
    assert test_client.get("/api/tournaments").json()["total"] == 2


@pytest.mark.parametrize(
    "slug",
    ["Monomachia-2027", "monomachia_2027", "-mono", "mono-", "mono--2027", "a" * 101],
)
def test_invalid_slug_is_rejected_on_create(client, slug):
    test_client, key = client
    admin = _headers(key, "admin")
    assert (
        test_client.post(
            "/api/staff/tournaments", json=_event(slug=slug), headers=admin
        ).status_code
        == 422
    )
    assert test_client.get("/api/tournaments").json()["items"] == []


def test_missing_or_blank_slug_uses_name_and_event_year(client):
    test_client, key = client
    admin = _headers(key, "admin")
    omitted = _event("Monomachia")
    del omitted["slug"]
    blank = _event("Karlbruder Open", slug="  ")
    created = test_client.post("/api/staff/tournaments", json=omitted, headers=admin)
    blank_created = test_client.post("/api/staff/tournaments", json=blank, headers=admin)
    assert created.status_code == blank_created.status_code == 201
    assert created.json()["slug"] == "monomachia-2027"
    assert blank_created.json()["slug"] == "karlbruder-open-2027"
    assert "discipline" not in created.json()


def test_only_trusted_admin_claim_can_create(client):
    """Only the admin role in app_metadata can create a tournament. The same role in user_metadata is ignored."""
    test_client, key = client
    forged_profile = _headers(
        key, "regular_user", user_metadata={"karlbruder_role": "admin"}
    )
    for headers, expected in (
        ({}, 401),
        (_headers(key, "regular_user"), 403),
        (_headers(key, "guild_member"), 403),
        (_headers(key, "unknown"), 403),
        (forged_profile, 403),
    ):
        assert (
            test_client.post(
                "/api/staff/tournaments", json=_event(), headers=headers
            ).status_code
            == expected
        )
    assert test_client.get("/api/tournaments").json()["items"] == []


def test_invalid_supplied_bearer_token_fails_even_on_public_read(client):
    test_client, _ = client
    for authorization in ("Bearer not-a-jwt", "Basic malformed", "Bearer "):
        headers = {"Authorization": authorization}
        assert test_client.get("/api/tournaments", headers=headers).status_code == 401
        assert test_client.get("/api/tournaments/1", headers=headers).status_code == 401


def test_guest_catalog_does_not_fetch_jwks_and_supplied_token_outage_is_503(
    client, monkeypatch
):
    test_client, key = client
    monkeypatch.setattr(tokens, "get_jwks_client", lambda: OfflineJwksClient())

    assert test_client.get("/api/tournaments").status_code == 200
    assert test_client.get("/api/tournaments/1").status_code == 404

    headers = _headers(key, "regular_user")
    assert test_client.get("/api/tournaments", headers=headers).status_code == 503
    assert test_client.get("/api/tournaments/1", headers=headers).status_code == 503


@pytest.mark.parametrize(
    "changes",
    [
        {"name": "   "},
        {"starts_at": "2027-01-17T12:00:00"},
        {"ends_at": "2027-01-16T12:00:00Z"},
        {"registration_opens_on": "2027-02-01", "registration_closes_on": "2027-01-01"},
        {"competitor_capacity": -1},
        {"registration_fee_amount": "75.00"},
        {"id": 999},
        {"next_registration_number": 500},
    ],
)
def test_admin_create_rejects_invalid_configuration(client, changes):
    test_client, key = client
    response = test_client.post(
        "/api/staff/tournaments", json=_event(**changes), headers=_headers(key, "admin")
    )
    assert response.status_code == 422
    assert test_client.get("/api/tournaments").json()["items"] == []


def test_unknown_event_returns_404_for_all_viewers(client):
    test_client, key = client
    assert test_client.get("/api/tournaments/404").status_code == 404
    assert (
        test_client.get(
            "/api/tournaments/404", headers=_headers(key, "admin")
        ).status_code
        == 404
    )


def test_pix_key_can_be_set_on_create_but_never_appears_in_catalog_reads(client):
    test_client, key = client
    admin = _headers(key, "admin")
    created = test_client.post(
        "/api/staff/tournaments",
        json=_event(
            "Pix Fixture",
            pix_key="EXAMPLE-FIXTURE-NOT-A-REAL-PIX-KEY",
        ),
        headers=admin,
    )
    assert created.status_code == 201
    event_id = created.json()["id"]
    assert "pix_key" not in created.json()

    listing = test_client.get("/api/tournaments").json()["items"]
    listed = next(item for item in listing if item["id"] == event_id)
    assert "pix_key" not in listed

    detail = test_client.get(f"/api/tournaments/{event_id}").json()
    assert "pix_key" not in detail


def test_catalog_routes_have_explicit_response_contracts(client):
    """OpenAPI publishes the catalog list and detail routes, including the list filters. It does not publish a by-slug route."""
    test_client, _ = client
    schema = test_client.get("/api/openapi.json").json()
    assert "/api/tournaments" in schema["paths"]
    assert "/api/tournaments/{tournament_id}" in schema["paths"]
    assert "/api/tournaments/by-slug/{slug}" not in schema["paths"]
    assert "201" in schema["paths"]["/api/staff/tournaments"]["post"]["responses"]
    assert "200" in schema["paths"]["/api/tournaments"]["get"]["responses"]
    assert {
        parameter["name"]
        for parameter in schema["paths"]["/api/tournaments"]["get"]["parameters"]
    } >= {"name", "starts_from", "starts_to", "limit", "offset"}


def test_staff_and_catalog_use_uploaded_policies_exclusively(client):
    """Legacy fields are absent from reads and rejected in staff writes."""
    test_client, key = client
    admin = _headers(key, "admin")
    staff_path = "/api/staff/tournaments"
    created = test_client.post(staff_path, json=_event(), headers=admin)
    assert created.status_code == 201, created.text
    event_id = created.json()["id"]
    legacy = {
        "rules_text": "Fixture rules",
        "rules_url": "https://example.test/rules",
        "cancellation_policy_text": "Fixture policy",
        "cancellation_policy_url": "https://example.test/policy",
    }
    for read in (
        created,
        test_client.get(f"{staff_path}/{event_id}", headers=admin),
        test_client.get(f"/api/tournaments/{event_id}"),
    ):
        assert read.status_code in (200, 201), read.text
        value = read.json()
        assert legacy.keys().isdisjoint(value)
        assert value["acceptance_content"]["pt"]["policies"] == {
            "rules": {"document": None},
            "cancellation_policy": {"document": None},
        }

    for write in (
        test_client.post(staff_path, json=_event(**legacy), headers=admin),
        test_client.patch(f"{staff_path}/{event_id}", json=_event(**legacy), headers=admin),
    ):
        assert write.status_code == 422, write.text
        assert {error["loc"][-1] for error in write.json()["detail"]} == legacy.keys()


def test_tournament_products_follow_visibility_and_keep_empty_catalogs(client, db_session):
    from decimal import Decimal
    from app.karlmart.catalog.models import Price, Product
    from app.tournaments.models import Tournament, TournamentProduct

    test_client, key = client
    admin = _headers(key, "admin")
    public_tournament_id = test_client.post("/api/staff/tournaments", json=_event(), headers=admin).json()["id"]
    internal_tournament_id = test_client.post("/api/staff/tournaments", json=_event(internal=True), headers=admin).json()["id"]
    product = Product(name="Internal entry", description="Members only")
    db_session.add(product)
    db_session.flush()
    db_session.add_all([
        TournamentProduct(tournament_id=internal_tournament_id, product_id=product.id),
        Price(product_id=product.id, amount=Decimal("50.00")),
    ])
    db_session.flush()

    assert test_client.get(f"/api/tournaments/{public_tournament_id}/products").json() == []
    assert test_client.get("/api/tournaments/999999999/products").status_code == 404
    for headers in ({}, _headers(key, "regular_user")):
        assert test_client.get(f"/api/tournaments/{internal_tournament_id}/products", headers=headers).status_code == 404
    for headers in (_headers(key, "guild_member"), admin):
        response = test_client.get(f"/api/tournaments/{internal_tournament_id}/products", headers=headers)
        assert response.status_code == 200
        assert [item["name"] for item in response.json()] == ["Internal entry"]
    tournament = db_session.get(Tournament, internal_tournament_id)
    tournament.is_internal = False
    db_session.flush()
    assert test_client.get(f"/api/tournaments/{internal_tournament_id}/products").status_code == 200
    tournament.is_internal = True
    db_session.flush()
    assert test_client.get(f"/api/tournaments/{internal_tournament_id}/products").status_code == 404


def test_policy_versions_are_scoped_visible_and_retained(client, db_session):
    """An eligible reader can fetch the exact archived version after replacement."""

    test_client, signing_key = client
    admin = _headers(signing_key, "admin")
    regular = _headers(signing_key, "regular_user")
    member = _headers(signing_key, "guild_member")
    storage = karlbruder_app.dependency_overrides[get_file_storage]()
    objects = {}
    storage.create_presigned_put_url.side_effect = lambda key, **kw: f"https://upload.test/{key}"
    storage.head_object.side_effect = lambda key: (len(objects[key]), None)
    storage.read_object_bytes.side_effect = lambda key, **kw: objects[key]
    storage.store_file.side_effect = lambda key, body, content_type: objects.update({key: body})
    storage.delete_file.side_effect = lambda key: objects.pop(key, None)
    public_tournament_id = test_client.post("/api/staff/tournaments", json=_event(), headers=admin).json()["id"]
    internal_tournament_id = test_client.post("/api/staff/tournaments", json=_event(internal=True), headers=admin).json()["id"]

    def publish(tournament_id, purpose, body):
        base = f"/api/staff/tournaments/{tournament_id}/policy-documents/{purpose}"
        issued = test_client.post(base + "/upload-url", headers=admin)
        assert issued.status_code == 200
        staged = issued.json()["storage_key"]
        objects[staged] = body
        result = test_client.post(base, headers=admin, json={"storage_key": staged, "original_file_name": "policy.pdf"})
        assert result.status_code == 201, result.text
        return result.json()

    base = f"/api/staff/tournaments/{public_tournament_id}/policy-documents/rules"
    assert test_client.post(base + "/upload-url", headers=regular).status_code == 403
    assert test_client.post(base, headers=regular, json={"storage_key": "x", "original_file_name": "x"}).status_code == 403
    first_pdf = b"%PDF-1.4 first"
    first = publish(public_tournament_id, "rules", first_pdf)
    staff_path = f"/api/staff/tournaments/{public_tournament_id}"
    assert test_client.patch(staff_path, headers=admin, json=_event(refunds_allowed=True)).status_code == 422
    cancellation = publish(public_tournament_id, "cancellation_policy", b"%PDF-1.4 cancel")
    saved = test_client.patch(staff_path, headers=admin, json=_event(refunds_allowed=True))
    assert saved.status_code == 200, saved.text
    assert saved.json()["refunds_allowed"] is True
    second = publish(public_tournament_id, "rules", b"%PDF-1.4 second")
    hidden_pdf = b"%PDF-1.4 hidden"
    hidden = publish(internal_tournament_id, "rules", hidden_pdf)
    current = test_client.get(f"/api/tournaments/{public_tournament_id}/policy-documents", headers=regular).json()
    assert current["rules"]["id"] == second["id"]
    assert current["cancellation_policy"]["id"] == cancellation["id"]
    from sqlalchemy import select
    from app.tournaments.models import TournamentDocument

    rules = db_session.scalar(select(TournamentDocument).where(TournamentDocument.tournament_id == public_tournament_id, TournamentDocument.purpose == "rules"))
    assert rules.current_version.id == second["id"]
    assert [version.id for version in rules.versions] == [second["id"], first["id"]]
    storage.read_object_bytes.reset_mock()
    old_url = f"/api/tournaments/{public_tournament_id}/policy-documents/rules/{first['id']}/download-url"
    old = test_client.get(old_url, headers=regular)
    assert test_client.get(old_url).status_code == 404
    assert old.status_code == 200
    assert old.json()["content_type"] == "application/pdf"
    assert objects[old.json()["download_url"].removeprefix("https://archive.example.test/")] == first_pdf
    storage.read_object_bytes.assert_not_called()
    hidden_url = f"/api/tournaments/{internal_tournament_id}/policy-documents/rules/{hidden['id']}/download-url"
    assert test_client.get(hidden_url, headers=regular).status_code == 404
    hidden_response = test_client.get(hidden_url, headers=member)
    assert hidden_response.status_code == 200
    assert objects[hidden_response.json()["download_url"].removeprefix("https://archive.example.test/")] == hidden_pdf
    assert test_client.get(f"/api/tournaments/{internal_tournament_id}/policy-documents", headers=regular).status_code == 404
    assert test_client.get(f"/api/tournaments/{internal_tournament_id}/policy-documents", headers=member).status_code == 200
    assert test_client.get(f"/api/tournaments/{public_tournament_id}/policy-documents/rules/{hidden['id']}/download-url").status_code == 404
    assert test_client.get(f"/api/tournaments/{public_tournament_id}/policy-documents/cancellation_policy/{first['id']}/download-url").status_code == 404
    staged = test_client.post(base + "/upload-url", headers=admin).json()["storage_key"]
    objects[staged] = b"invalid"
    assert test_client.post(base, headers=admin, json={"storage_key": staged, "original_file_name": "bad.pdf"}).status_code == 415
    assert test_client.get(f"/api/tournaments/{public_tournament_id}/policy-documents", headers=regular).json()["rules"]["id"] == second["id"]
    for body, expected in [(b"", 422), (b"%PDF" + b"x" * (10 * 1024 * 1024), 413)]:
        staged = test_client.post(base + "/upload-url", headers=admin).json()["storage_key"]
        objects[staged] = body
        assert test_client.post(base, headers=admin, json={"storage_key": staged, "original_file_name": "bad.pdf"}).status_code == expected
    assert test_client.delete(f"/api/staff/tournaments/{internal_tournament_id}", headers=admin).status_code == 204


def test_policy_publication_failure_preserves_previous_version(client, db_session, monkeypatch):
    """Storage and pre-commit database failures preserve the previous archive."""

    test_client, signing_key = client
    admin = _headers(signing_key, "admin")
    storage = karlbruder_app.dependency_overrides[get_file_storage]()
    objects = {}
    storage.create_presigned_put_url.return_value = "https://upload.test"
    storage.head_object.side_effect = lambda key: (len(objects[key]), None)
    storage.read_object_bytes.side_effect = lambda key, **kw: objects[key]
    storage.store_file.side_effect = lambda key, body, content_type: objects.update({key: body})
    storage.delete_file.side_effect = lambda key: objects.pop(key, None)
    tournament_id = test_client.post("/api/staff/tournaments", json=_event(), headers=admin).json()["id"]
    base = f"/api/staff/tournaments/{tournament_id}/policy-documents/rules"

    def stage():
        key = test_client.post(base + "/upload-url", headers=admin).json()["storage_key"]
        objects[key] = b"%PDF-1.4 contents"
        return key

    key = stage()
    original = test_client.post(base, headers=admin, json={"storage_key": key, "original_file_name": "first.pdf"}).json()
    saved_objects = objects.copy()
    key = stage()
    storage.store_file.side_effect = FileStorageError("storage unavailable")
    assert test_client.post(base, headers=admin, json={"storage_key": key, "original_file_name": "second.pdf"}).status_code == 503
    assert objects == saved_objects
    storage.store_file.side_effect = lambda key, body, content_type: objects.update({key: body})
    key = stage()

    flush = db_session.flush

    def fail_flush(*args, **kwargs):
        if any(isinstance(row, TournamentDocumentVersion) for row in db_session.new):
            raise RuntimeError("database unavailable")
        return flush(*args, **kwargs)

    with monkeypatch.context() as patch:
        patch.setattr(db_session, "flush", fail_flush)
        with pytest.raises(RuntimeError, match="database unavailable"):
            test_client.post(base, headers=admin, json={"storage_key": key, "original_file_name": "second.pdf"})
    assert storage.store_file.call_count == 3
    assert objects == saved_objects
    assert test_client.get(f"/api/tournaments/{tournament_id}/policy-documents", headers=admin).json()["rules"]["id"] == original["id"]


def test_staff_publish_titled_documents_for_signed_in_tournament_viewers(client):
    """Custom files are tournament-scoped reading material and leave acceptance terms intact."""
    http, signing_key = client
    admin = _headers(signing_key, "admin")
    regular = _headers(signing_key, "regular_user")
    member = _headers(signing_key, "guild_member")
    storage = karlbruder_app.dependency_overrides[get_file_storage]()
    objects = {}
    storage.create_presigned_put_url.return_value = "https://upload.test"
    storage.head_object.side_effect = lambda key: (len(objects[key]), None)
    storage.read_object_bytes.side_effect = lambda key, **kwargs: objects[key]
    storage.store_file.side_effect = lambda key, body, content_type: objects.update({key: body})
    storage.delete_file.side_effect = lambda key: objects.pop(key, None)
    tournament = http.post("/api/staff/tournaments", json=_event(), headers=admin).json()["id"]
    internal = http.post("/api/staff/tournaments", json=_event(internal=True), headers=admin).json()["id"]
    catalog = f"/api/tournaments/{tournament}"
    terms = http.get(catalog, headers=regular).json()["acceptance_tokens"]
    staff = f"/api/staff/tournaments/{tournament}"
    upload = staff + "/documents/upload-url"

    assert http.post(upload, headers=regular).status_code == 403
    for title in ["Competitor's Guide", "Venue Map"]:
        issued = http.post(upload, headers=admin)
        assert issued.status_code == 200
        key = issued.json()["storage_key"]
        objects[key] = b"%PDF-1.4 guide"
        payload = {"storage_key": key, "title": f" {title} ", "original_file_name": "guide.pdf"}
        assert http.post(staff + "/documents", headers=regular, json=payload).status_code == 403
        assert http.post(staff + "/documents", headers=admin, json={**payload, "title": "  "}).status_code == 422
        assert http.post(staff + "/policy-documents/rules", headers=admin, json={
            "storage_key": key, "original_file_name": "guide.pdf",
        }).status_code == 422
        published = http.post(staff + "/documents", headers=admin, json=payload)
        assert published.status_code == 201, published.text
        assert published.json()["title"] == title

    assert http.get(catalog + "/documents").status_code == 401
    listing = http.get(catalog + "/documents", headers=regular)
    assert [doc["title"] for doc in listing.json()] == ["Competitor's Guide", "Venue Map"]
    assert http.get(catalog, headers=regular).json()["acceptance_tokens"] == terms
    assert http.get(catalog + "/policy-documents", headers=regular).json() == {}
    version_id = listing.json()[0]["id"]
    link = f"/documents/{version_id}/download-url"
    assert http.get(catalog + link).status_code == 401
    signed = http.get(catalog + link, headers=regular)
    assert objects[signed.json()["download_url"].removeprefix("https://archive.example.test/")] == b"%PDF-1.4 guide"
    assert http.get(f"/api/tournaments/{internal}/documents", headers=regular).status_code == 404
    assert http.get(f"/api/tournaments/{internal}/documents", headers=member).json() == []
    assert http.get(f"/api/tournaments/{internal}" + link, headers=member).status_code == 404
    assert http.get(catalog + f"/policy-documents/rules/{version_id}/download-url", headers=regular).status_code == 404
    first, second = listing.json()
    document = staff + f"/documents/{first['document_id']}"
    assert http.patch(document, headers=admin, json={"title": "New guide"}).json()["id"] == first["id"]
    key = http.post(upload, headers=admin).json()["storage_key"]
    objects[key] = b"%PDF-1.4 updated guide"
    replacement = http.post(document + "/versions", headers=admin, json={"storage_key": key, "original_file_name": "updated.pdf"})
    assert replacement.status_code == 201
    assert replacement.json()["document_id"] == first["document_id"]
    assert replacement.json()["id"] != first["id"]
    assert http.delete(document, headers=admin).status_code == 204
    assert [item["document_id"] for item in http.get(catalog + "/documents", headers=regular).json()] == [second["document_id"]]
    assert http.get(catalog, headers=regular).json()["acceptance_tokens"] == terms


def test_policy_staging_is_bound_to_staff_tournament_and_purpose(client):
    from app.core.files import get_file_storage

    test_client, signing_key = client
    admin = _headers(signing_key, "admin")
    other_admin = _headers(signing_key, "admin")
    storage = karlbruder_app.dependency_overrides[get_file_storage]()
    storage.create_presigned_put_url.return_value = "https://upload.test"
    first = test_client.post("/api/staff/tournaments", json=_event(), headers=admin).json()["id"]
    second = test_client.post("/api/staff/tournaments", json=_event(), headers=admin).json()["id"]
    base = f"/api/staff/tournaments/{first}/policy-documents/rules"
    key = test_client.post(base + "/upload-url", headers=admin).json()["storage_key"]
    payload = {"storage_key": key, "original_file_name": "rules.pdf"}
    assert test_client.post(base, headers=other_admin, json=payload).status_code == 422
    assert test_client.post(f"/api/staff/tournaments/{second}/policy-documents/rules", headers=admin, json=payload).status_code == 422
    assert test_client.post(f"/api/staff/tournaments/{first}/policy-documents/cancellation_policy", headers=admin, json=payload).status_code == 422
    storage.head_object.assert_not_called()


def test_tournament_documents_allow_multiple_resources_but_one_policy_per_purpose(db_session):
    from sqlalchemy.exc import IntegrityError
    from app.tournaments.models import Tournament, TournamentDocument

    tournament = Tournament(name="Documents", slug=f"documents-{uuid4()}", starts_at=datetime.now(UTC))
    db_session.add(tournament)
    db_session.flush()
    db_session.add_all([
        TournamentDocument(tournament_id=tournament.id, purpose=None, title="City guide"),
        TournamentDocument(tournament_id=tournament.id, purpose=None, title="Travel guide"),
        TournamentDocument(tournament_id=tournament.id, purpose="rules", title="Rules"),
    ])
    db_session.flush()
    with pytest.raises(IntegrityError), db_session.begin_nested():
        db_session.add(TournamentDocument(tournament_id=tournament.id, purpose="rules", title="Other rules"))
        db_session.flush()


def test_staff_document_changes_preserve_history_and_acceptance_tokens(client):
    http, signing_key = client
    admin = _headers(signing_key, "admin")
    regular = _headers(signing_key, "regular_user")
    storage = karlbruder_app.dependency_overrides[get_file_storage]()
    objects = {}
    storage.create_presigned_put_url.return_value = "https://upload.test"
    storage.head_object.side_effect = lambda key: (len(objects[key]), None)
    storage.read_object_bytes.side_effect = lambda key, **kwargs: objects[key]
    storage.store_file.side_effect = lambda key, body, content_type: objects.update({key: body})
    storage.delete_file.side_effect = lambda key: objects.pop(key, None)
    tournament = http.post("/api/staff/tournaments", json=_event(), headers=admin).json()["id"]
    staff = f"/api/staff/tournaments/{tournament}"
    catalog = f"/api/tournaments/{tournament}"
    policy = staff + "/policy-documents/rules"

    def stage(path, body):
        key = http.post(path + "/upload-url", headers=admin).json()["storage_key"]
        objects[key] = body
        return {"storage_key": key, "original_file_name": "rules.pdf"}

    first = http.post(policy, headers=admin, json=stage(policy, b"%PDF-1.4 original")).json()
    url = staff + f"/documents/{first['document_id']}"
    tokens = http.get(catalog, headers=regular).json()["acceptance_tokens"]
    assert http.patch(url, headers=regular, json={"title": "No"}).status_code == 403
    assert http.patch(url, headers=admin, json={"title": "  "}).status_code == 422
    renamed = http.patch(url, headers=admin, json={"title": " New title "})
    assert renamed.status_code == 200
    assert renamed.json()["id"] == first["id"]
    assert renamed.json()["title"] == "New title"
    assert http.get(catalog, headers=regular).json()["acceptance_tokens"] == tokens
    changed = http.post(url + "/versions", headers=admin, json=stage(policy, b"%PDF-1.4 replacement"))
    assert changed.status_code == 201
    assert changed.json()["document_id"] == first["document_id"]
    assert changed.json()["id"] != first["id"]
    assert http.delete(url, headers=admin).status_code == 204
    assert http.delete(url, headers=admin).status_code == 204
    assert http.get(catalog + "/policy-documents").json() == {}
    assert http.get(catalog, headers=regular).json()["acceptance_tokens"] != tokens
    assert http.patch(url, headers=admin, json={"title": "No"}).status_code == 404
    assert http.post(url + "/versions", headers=admin, json=stage(policy, b"%PDF-1.4 ignored")).status_code == 404
    assert http.get(catalog + f"/policy-documents/rules/{first['id']}/download-url", headers=regular).status_code == 200
    restored = http.post(policy, headers=admin, json=stage(policy, b"%PDF-1.4 restored"))
    assert restored.status_code == 201
    assert restored.json()["document_id"] == first["document_id"]
    assert restored.json()["title"] == "New title"


def test_staff_can_publish_and_remove_a_tournament_cover(client):
    """Staff can publish a PNG cover, read it back, and remove it."""

    test_client, signing_key = client
    admin = _headers(signing_key, "admin")
    storage = karlbruder_app.dependency_overrides[get_file_storage]()
    objects = {}
    storage.create_presigned_put_url.side_effect = lambda key, **kw: f"https://upload.test/{key}"
    storage.head_object.side_effect = lambda key: (len(objects[key]), None)
    storage.read_object_bytes.side_effect = lambda key, **kw: objects[key]
    storage.store_file.side_effect = lambda key, body, content_type: objects.update({key: body})
    storage.delete_file.side_effect = lambda key: objects.pop(key, None)
    tournament = test_client.post("/api/staff/tournaments", json=_event(), headers=admin).json()["id"]
    cover = f"/api/staff/tournaments/{tournament}/cover"
    png = b"\x89PNG\r\n\x1a\n" + b"\x00" * 8

    staged = test_client.post(cover + "/upload-url", headers=admin).json()["storage_key"]
    objects[staged] = b"%PDF-1.4 not-a-cover"
    assert test_client.post(cover, headers=admin, json={"storage_key": staged, "original_file_name": "cover.pdf"}).status_code == 415

    staged = test_client.post(cover + "/upload-url", headers=admin).json()["storage_key"]
    objects[staged] = png
    published = test_client.post(cover, headers=admin, json={"storage_key": staged, "original_file_name": "capa.png"})
    assert published.status_code == 201, published.text
    assert published.json()["original_file_name"] == "capa.png"
    staff = test_client.get(f"/api/staff/tournaments/{tournament}", headers=admin).json()
    assert staff["cover_file_name"] == "capa.png"
    cover_url = test_client.get(f"/api/tournaments/{tournament}/bracket-cover").json()["url"]
    assert cover_url is not None
    assert objects[cover_url.removeprefix("https://archive.example.test/")] == png
    assert test_client.delete(cover, headers=admin).status_code == 204
    assert test_client.get(f"/api/tournaments/{tournament}/bracket-cover").json()["url"] is None


def _create_staff_event(test_client, admin, **fields):
    created = test_client.post("/api/staff/tournaments", headers=admin, json=_event(**fields))
    assert created.status_code == 201, created.text
    return f"/api/staff/tournaments/{created.json()['id']}"


def test_tournament_patch_keeps_omitted_fields_and_clears_explicit_nulls(client):
    test_client, key = client
    admin = _headers(key, "admin")
    path = _create_staff_event(
        test_client, admin,
        location="Hall", description="About", pix_key="pix@example.test",
        ends_at="2027-01-18T12:00:00Z", registration_opens_on="2026-10-01",
    )
    before = test_client.get(path, headers=admin).json()

    renamed = test_client.patch(path, headers=admin, json={"name": "  Renamed  "})

    assert renamed.status_code == 200, renamed.text
    assert renamed.json() == {**before, "name": "Renamed"}

    cleared = test_client.patch(path, headers=admin, json={"location": None, "pix_key": None, "ends_at": None})

    assert cleared.status_code == 200, cleared.text
    assert cleared.json() == {**before, "name": "Renamed", "location": None, "pix_key": None, "ends_at": None}


def test_tournament_patch_derives_the_slug_only_for_an_explicit_null(client):
    test_client, key = client
    admin = _headers(key, "admin")
    path = _create_staff_event(test_client, admin, name="Open Cup", slug="chosen-slug")

    assert test_client.patch(path, headers=admin, json={"name": "Other Cup"}).json()["slug"] == "chosen-slug"
    assert test_client.patch(path, headers=admin, json={"slug": None}).json()["slug"] == "other-cup-2027"


@pytest.mark.parametrize(
    ("changes", "error_type", "location"),
    [
        ({"name": None}, "string_type", ["body", "name"]),
        ({"name": "x" * 201}, "string_too_long", ["body", "name"]),
        ({"starts_at": None}, "datetime_type", ["body", "starts_at"]),
        ({"is_internal": None}, "bool_type", ["body", "is_internal"]),
        ({"bracket_settings": None}, "model_attributes_type", ["body", "bracket_settings"]),
        (
            {"bracket_settings": {"disciplines": [{"discipline": "longsword"}], "scoring": {"method": "afterblow"}}},
            "unsupported_scoring_method", ["body"],
        ),
    ],
)
def test_tournament_patch_validates_the_supplied_values(client, changes, error_type, location):
    test_client, key = client
    admin = _headers(key, "admin")
    path = _create_staff_event(test_client, admin)
    before = test_client.get(path, headers=admin).json()

    rejected = test_client.patch(path, headers=admin, json=changes)

    assert rejected.status_code == 422, rejected.text
    error = rejected.json()["detail"][0]
    assert (error["type"], error["loc"]) == (error_type, location)
    assert test_client.get(path, headers=admin).json() == before


@pytest.mark.parametrize(
    ("changes", "message"),
    [
        ({"ends_at": "2027-01-01T12:00:00Z"}, "ends_at must not precede starts_at"),
        ({"starts_at": "2027-02-01T12:00:00Z"}, "ends_at must not precede starts_at"),
        ({"registration_closes_on": "2026-09-01"}, "registration_closes_on must not precede registration_opens_on"),
        (
            {"registration_opens_on": "2026-11-02", "registration_closes_on": "2026-11-01"},
            "registration_closes_on must not precede registration_opens_on",
        ),
    ],
)
def test_tournament_patch_checks_date_order_against_stored_dates(client, changes, message):
    test_client, key = client
    admin = _headers(key, "admin")
    path = _create_staff_event(
        test_client, admin, ends_at="2027-01-18T12:00:00Z", registration_opens_on="2026-10-01"
    )
    before = test_client.get(path, headers=admin).json()

    rejected = test_client.patch(path, headers=admin, json=changes)

    assert rejected.status_code == 422, rejected.text
    assert rejected.json()["detail"] == message
    assert test_client.get(path, headers=admin).json() == before


def test_tournament_patch_rejects_unknown_fields(client):
    test_client, key = client
    admin = _headers(key, "admin")
    path = _create_staff_event(test_client, admin)

    assert test_client.patch(path, headers=admin, json={"id": 5}).status_code == 422


def test_tag_patch_keeps_the_omitted_field_and_rejects_null(client):
    test_client, key = client
    admin = _headers(key, "admin")
    tags = f"{_create_staff_event(test_client, admin)}/tags"
    tag = test_client.post(tags, headers=admin, json={"name": "Women", "eligibility_description": "Open to women"}).json()
    path = f"{tags}/{tag['id']}"

    renamed = test_client.patch(path, headers=admin, json={"name": " Juniors "})
    assert renamed.json() == {**tag, "name": "Juniors"}
    described = test_client.patch(path, headers=admin, json={"eligibility_description": "Under 18"})
    assert described.json() == {**tag, "name": "Juniors", "eligibility_description": "Under 18"}

    rejected = test_client.patch(path, headers=admin, json={"name": None})
    assert rejected.status_code == 422, rejected.text
    assert rejected.json()["detail"][0]["loc"] == ["body", "name"]
    assert test_client.patch(path, headers=admin, json={"name": " "}).status_code == 422
