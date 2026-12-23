"""Staff choose which tournament documents anonymous visitors can find and open."""

from types import SimpleNamespace

import pytest
from sqlalchemy import func, select

from app.core.files import get_file_storage
from app.main import karlbruder_app
from app.tournaments.models import TournamentDocument, TournamentDocumentVersion
from tests.tournaments import test_tournaments as base
from tests.tournaments.models.test_registration_finances import _document, _registration

PUBLIC = "/api/tournament-documents"


@pytest.fixture(name="api")
def api_fixture(monkeypatch):
    """A client with staff, regular, and member headers and an in-memory object store."""
    yield from _api(monkeypatch)


def _api(monkeypatch):
    for client in base.client.__wrapped__(monkeypatch):
        http, signing_key = client
        storage = karlbruder_app.dependency_overrides[get_file_storage]()
        objects = {}
        storage.create_presigned_put_url.return_value = "https://upload.test"
        storage.head_object.side_effect = lambda key: (len(objects[key]), None)
        storage.read_object_bytes.side_effect = lambda key, **kwargs: objects[key]
        storage.store_file.side_effect = lambda key, body, content_type: objects.update({key: body})
        storage.delete_file.side_effect = lambda key: objects.pop(key, None)
        api = SimpleNamespace(
            http=http,
            objects=objects,
            admin=base._headers(signing_key, "admin"),
            regular=base._headers(signing_key, "regular_user"),
            member=base._headers(signing_key, "guild_member"),
        )
        api.tournament = lambda *, internal=False, **overrides: http.post(
            "/api/staff/tournaments", json=base._event(internal=internal, **overrides), headers=api.admin
        ).json()["id"]
        api.additional = lambda tournament, title, body=b"%PDF-1.4 guide": _publish(api, tournament, None, body, title)
        api.policy = lambda tournament, purpose, body=b"%PDF-1.4 policy": _publish(api, tournament, purpose, body, None)
        api.set_public = lambda tournament, document, value=True: http.patch(
            f"/api/staff/tournaments/{tournament}/documents/{document['document_id']}",
            headers=api.admin,
            json={"is_public": value},
        )
        api.stored_bytes = lambda response: objects[response.json()["download_url"].removeprefix("https://archive.example.test/")]
        yield api


def _publish(api, tournament, purpose, body, title):
    staff = f"/api/staff/tournaments/{tournament}"
    path = staff + (f"/policy-documents/{purpose}" if purpose else "/documents")
    key = api.http.post(path + "/upload-url", headers=api.admin).json()["storage_key"]
    api.objects[key] = body
    payload = {"storage_key": key, "original_file_name": "file.pdf"}
    if title:
        payload["title"] = title
    response = api.http.post(path, headers=api.admin, json=payload)
    assert response.status_code == 201, response.text
    return response.json()


def _replace(api, tournament, document, body):
    path = f"/api/staff/tournaments/{tournament}/documents/{document['document_id']}"
    key = api.http.post(f"/api/staff/tournaments/{tournament}/documents/upload-url", headers=api.admin).json()["storage_key"]
    api.objects[key] = body
    response = api.http.post(path + "/versions", headers=api.admin, json={"storage_key": key, "original_file_name": "next.pdf"})
    assert response.status_code == 201, response.text
    return response.json()


def _titles(api, **params):
    response = api.http.get(PUBLIC, params=params)
    assert response.status_code == 200, response.text
    return [item["title"] for item in response.json()["items"]]


def test_new_documents_are_private_and_absent_from_public_discovery(api):
    """A document is not public until staff say so, whatever its kind."""
    tournament = api.tournament()
    guide = api.additional(tournament, "Guide")
    rules = api.policy(tournament, "rules")

    assert guide["is_public"] is False
    assert rules["is_public"] is False
    assert api.http.get(PUBLIC).json() == {"items": [], "total": 0, "limit": 20, "offset": 0}
    assert api.http.get(f"{PUBLIC}/{guide['document_id']}/download-url").status_code == 404
    assert api.http.get(f"{PUBLIC}/{rules['document_id']}/download-url", headers=api.regular).status_code == 404


def test_public_discovery_returns_documented_shape_without_credentials(api):
    """A guest can list a public document and learn what the landing page needs to show it."""
    tournament = api.tournament(name="Monomachia 2027")
    guide = api.additional(tournament, "Venue Map")
    rules = api.policy(tournament, "rules")
    assert api.set_public(tournament, guide).json()["is_public"] is True
    assert api.set_public(tournament, rules).json()["is_public"] is True

    body = api.http.get(PUBLIC).json()
    assert body["total"] == 2
    assert (body["limit"], body["offset"]) == (20, 0)
    assert body["items"] == [
        {
            "document_id": guide["document_id"],
            "tournament_id": tournament,
            "tournament_name": "Monomachia 2027",
            "title": "Venue Map",
            "purpose": None,
            "original_file_name": "file.pdf",
            "content_type": "application/pdf",
            "size_bytes": len(b"%PDF-1.4 guide"),
        },
        {
            "document_id": rules["document_id"],
            "tournament_id": tournament,
            "tournament_name": "Monomachia 2027",
            "title": "Rules",
            "purpose": "rules",
            "original_file_name": "file.pdf",
            "content_type": "application/pdf",
            "size_bytes": len(b"%PDF-1.4 policy"),
        },
    ]
    assert api.http.get(PUBLIC, headers=api.regular).json() == body


def test_public_discovery_filters_title_case_insensitively_and_paginates(api):
    """The name filter is a substring match on the title, and pages keep a stable order."""
    tournament = api.tournament()
    for title in ["Venue Map", "Travel guide", "City GUIDE", "Percent 100%"]:
        api.set_public(tournament, api.additional(tournament, title))

    assert _titles(api, name="guide") == ["Travel guide", "City GUIDE"]
    assert _titles(api, name="MAP") == ["Venue Map"]
    assert _titles(api, name="100%") == ["Percent 100%"]
    assert _titles(api, name="%") == ["Percent 100%"]
    assert _titles(api, name="missing") == []
    assert api.http.get(PUBLIC, params={"name": "guide"}).json()["total"] == 2
    first = api.http.get(PUBLIC, params={"limit": 3}).json()
    second = api.http.get(PUBLIC, params={"limit": 3, "offset": 3}).json()
    assert first["total"] == second["total"] == 4
    assert [item["title"] for item in first["items"] + second["items"]] == [
        "Venue Map", "Travel guide", "City GUIDE", "Percent 100%",
    ]


@pytest.mark.parametrize(
    "params",
    [{"name": ""}, {"name": "x" * 201}, {"limit": 0}, {"limit": 101}, {"offset": -1}],
)
def test_public_discovery_rejects_invalid_query_parameters(api, params):
    assert api.http.get(PUBLIC, params=params).status_code == 422


def test_public_download_uses_the_document_id_and_returns_the_current_version(api):
    """Retrieval by document ID follows replacements, so the link never serves an older file."""
    tournament = api.tournament()
    guide = api.additional(tournament, "Guide", b"%PDF-1.4 first")
    api.set_public(tournament, guide)
    url = f"{PUBLIC}/{guide['document_id']}/download-url"

    first = api.http.get(url)
    assert first.status_code == 200, first.text
    assert set(first.json()) == {"download_url", "content_type", "expires_in_seconds"}
    assert first.json()["content_type"] == "application/pdf"
    assert api.stored_bytes(first) == b"%PDF-1.4 first"

    replacement = _replace(api, tournament, guide, b"%PDF-1.4 second")
    assert replacement["is_public"] is True
    assert api.stored_bytes(api.http.get(url)) == b"%PDF-1.4 second"
    assert api.stored_bytes(api.http.get(url, headers=api.regular)) == b"%PDF-1.4 second"
    assert api.http.get(f"{PUBLIC}/999999999/download-url").status_code == 404


def test_revoking_visibility_stops_discovery_and_retrieval_immediately(api):
    """A document made private again disappears from listings and signed links stop being issued."""
    tournament = api.tournament()
    guide = api.additional(tournament, "Guide")
    url = f"{PUBLIC}/{guide['document_id']}/download-url"
    api.set_public(tournament, guide)
    assert api.http.get(url).status_code == 200
    assert _titles(api) == ["Guide"]

    revoked = api.set_public(tournament, guide, False)
    assert revoked.status_code == 200
    assert revoked.json()["is_public"] is False
    assert api.http.get(url).status_code == 404
    assert api.http.get(url, headers=api.admin).status_code == 404
    assert _titles(api) == []
    assert api.http.get(f"/api/tournaments/{tournament}/documents", headers=api.regular).json()[0]["title"] == "Guide"


def test_internal_tournament_documents_are_never_public(api):
    """Marking an internal tournament's document public does not expose it to anyone."""
    internal = api.tournament(internal=True)
    guide = api.additional(internal, "Members only")
    assert api.set_public(internal, guide).json()["is_public"] is True

    assert _titles(api) == []
    for headers in (None, api.regular, api.member, api.admin):
        response = api.http.get(f"{PUBLIC}/{guide['document_id']}/download-url", headers=headers)
        assert response.status_code == 404
    assert api.http.get(PUBLIC, headers=api.member).json()["total"] == 0
    assert api.http.get(f"/api/tournaments/{internal}/policy-documents").status_code == 404


def test_removing_a_document_makes_it_private_and_republishing_needs_a_new_choice(api, db_session):
    """Removal hides a document and makes it private. Republishing a policy restores the identity but not the visibility."""
    tournament = api.tournament()
    guide = api.additional(tournament, "Guide")
    rules = api.policy(tournament, "rules")
    api.set_public(tournament, guide)
    api.set_public(tournament, rules)
    assert sorted(_titles(api)) == ["Guide", "Rules"]

    staff = f"/api/staff/tournaments/{tournament}/documents"
    assert api.http.delete(f"{staff}/{guide['document_id']}", headers=api.admin).status_code == 204
    assert api.http.delete(f"{staff}/{rules['document_id']}", headers=api.admin).status_code == 204
    assert _titles(api) == []
    assert api.http.get(f"{PUBLIC}/{guide['document_id']}/download-url").status_code == 404
    assert api.http.get(f"{PUBLIC}/{rules['document_id']}/download-url").status_code == 404
    assert api.set_public(tournament, guide, False).status_code == 404

    restored = api.policy(tournament, "rules", b"%PDF-1.4 restored")
    assert restored["document_id"] == rules["document_id"]
    assert restored["is_public"] is False
    assert _titles(api) == []
    assert api.set_public(tournament, restored).status_code == 200
    assert _titles(api) == ["Rules"]
    stored = db_session.scalar(select(TournamentDocument).where(TournamentDocument.id == guide["document_id"]))
    assert stored.is_public is False
    assert db_session.scalar(select(func.count(TournamentDocumentVersion.id)).where(TournamentDocumentVersion.document_id == rules["document_id"])) == 2


def test_replacement_and_removal_keep_earlier_versions(api, db_session):
    """Public replacement updates discovery to the new file and erases no archive."""
    tournament = api.tournament()
    guide = api.additional(tournament, "Guide")
    api.set_public(tournament, guide)
    versions = [guide["id"], _replace(api, tournament, guide, b"%PDF-1.4 b")["id"], _replace(api, tournament, guide, b"%PDF-1.4 c")["id"]]
    api.http.delete(f"/api/staff/tournaments/{tournament}/documents/{guide['document_id']}", headers=api.admin)

    stored = db_session.scalars(
        select(TournamentDocumentVersion.id).where(TournamentDocumentVersion.document_id == guide["document_id"])
    ).all()
    assert sorted(stored) == sorted(versions)
    assert _titles(api) == []


def test_guests_cannot_use_additional_document_routes_even_when_public(api):
    """Public visibility is reached through the public API. The signed-in routes still need an account."""
    tournament = api.tournament()
    guide = api.additional(tournament, "Guide")
    api.set_public(tournament, guide)
    listing = f"/api/tournaments/{tournament}/documents"

    assert api.http.get(listing).status_code == 401
    assert api.http.get(f"{listing}/{guide['id']}/download-url").status_code == 401
    assert api.http.get(listing, headers=api.regular).status_code == 200
    assert api.http.get(f"{listing}/{guide['id']}/download-url", headers=api.regular).status_code == 200


def test_guest_policy_routes_show_only_current_public_versions(api):
    """Guests see public policies at their current version. Signed-in viewers keep full access."""
    tournament = api.tournament()
    catalog = f"/api/tournaments/{tournament}/policy-documents"
    rules = api.policy(tournament, "rules", b"%PDF-1.4 rules one")
    cancellation = api.policy(tournament, "cancellation_policy")

    assert api.http.get(catalog).json() == {}
    assert set(api.http.get(catalog, headers=api.regular).json()) == {"rules", "cancellation_policy"}
    assert api.http.get(f"{catalog}/rules/{rules['id']}/download-url").status_code == 404

    api.set_public(tournament, rules)
    visible = api.http.get(catalog).json()
    assert set(visible) == {"rules"}
    assert visible["rules"]["is_public"] is True
    assert api.http.get(f"{catalog}/rules/{rules['id']}/download-url").status_code == 200
    assert api.http.get(f"{catalog}/cancellation_policy/{cancellation['id']}/download-url").status_code == 404

    second = api.policy(tournament, "rules", b"%PDF-1.4 rules two")
    assert api.http.get(catalog).json()["rules"]["id"] == second["id"]
    assert api.http.get(f"{catalog}/rules/{rules['id']}/download-url").status_code == 404
    assert api.http.get(f"{catalog}/rules/{rules['id']}/download-url", headers=api.regular).status_code == 200
    assert api.stored_bytes(api.http.get(f"{catalog}/rules/{second['id']}/download-url")) == b"%PDF-1.4 rules two"

    api.set_public(tournament, rules, False)
    assert api.http.get(catalog).json() == {}
    assert api.http.get(f"{catalog}/rules/{second['id']}/download-url").status_code == 404


def test_only_staff_can_change_document_visibility(api):
    """Guests get 401 and signed-in non-admins get 403, with no change to the document."""
    tournament = api.tournament()
    guide = api.additional(tournament, "Guide")
    url = f"/api/staff/tournaments/{tournament}/documents/{guide['document_id']}"

    assert api.http.patch(url, json={"is_public": True}).status_code == 401
    assert api.http.patch(url, headers=api.regular, json={"is_public": True}).status_code == 403
    assert api.http.patch(url, headers=api.member, json={"is_public": True}).status_code == 403
    assert _titles(api) == []
    assert api.http.patch(url, headers=api.admin, json={"is_public": True}).status_code == 200
    assert _titles(api) == ["Guide"]


@pytest.mark.parametrize(
    "payload",
    [{}, {"title": None}, {"is_public": None}, {"is_public": "yes"}, {"title": "  "}, {"title": "x" * 201}, {"other": 1}, {"is_public": True, "other": 1}],
)
def test_document_update_rejects_invalid_bodies_without_changing_anything(api, payload):
    """The update needs a valid title or visibility, and rejected input leaves both unchanged."""
    tournament = api.tournament()
    guide = api.additional(tournament, "Guide")
    url = f"/api/staff/tournaments/{tournament}/documents/{guide['document_id']}"

    assert api.http.patch(url, headers=api.admin, json=payload).status_code == 422
    assert _titles(api) == []
    assert api.http.get(f"/api/tournaments/{tournament}/documents", headers=api.regular).json()[0]["title"] == "Guide"
    assert api.http.get(f"/api/tournaments/{tournament}/documents", headers=api.regular).json()[0]["is_public"] is False


def test_document_update_applies_title_and_visibility_together(api):
    """One request can change both fields, and either field alone leaves the other as stored."""
    tournament = api.tournament()
    guide = api.additional(tournament, "Guide")
    url = f"/api/staff/tournaments/{tournament}/documents/{guide['document_id']}"

    both = api.http.patch(url, headers=api.admin, json={"title": " Public guide ", "is_public": True})
    assert both.status_code == 200, both.text
    assert (both.json()["title"], both.json()["is_public"]) == ("Public guide", True)
    assert api.http.patch(url, headers=api.admin, json={"title": "Renamed"}).json()["is_public"] is True
    assert api.http.patch(url, headers=api.admin, json={"is_public": False}).json()["title"] == "Renamed"
    assert api.http.patch(f"/api/staff/tournaments/{tournament}/documents/999999999", headers=api.admin, json={"is_public": True}).status_code == 404
    other = api.tournament()
    assert api.http.patch(f"/api/staff/tournaments/{other}/documents/{guide['document_id']}", headers=api.admin, json={"is_public": True}).status_code == 404


def test_public_api_exposes_no_registration_documents(api, db_session):
    """Payment proofs and parental consent forms stay out of every public response."""
    tournament = api.tournament()
    guide = api.additional(tournament, "Guide")
    api.set_public(tournament, guide)
    from app.tournaments.models import Tournament

    registration = _registration(db_session, db_session.get(Tournament, tournament))
    proof = _document(db_session, registration)
    consent = _document(db_session, registration, "parental_consent_form")

    listing = api.http.get(PUBLIC)
    assert [item["document_id"] for item in listing.json()["items"]] == [guide["document_id"]]
    for private in (proof, consent):
        assert private.file.storage_key not in listing.text
    routes = {route.path for route in karlbruder_app.routes if route.path.startswith(PUBLIC)}
    assert routes == {PUBLIC, f"{PUBLIC}/{{document_id}}/download-url"}


def test_guest_tournament_reads_hide_private_policy_documents(api):
    """Guests learn nothing about a private policy file. Signed-in viewers still see it."""
    tournament = api.tournament()
    rules = api.policy(tournament, "rules")
    detail, listing = f"/api/tournaments/{tournament}", "/api/tournaments"

    for url in (detail, listing):
        assert "file.pdf" not in api.http.get(url).text
        assert "file.pdf" in api.http.get(url, headers=api.regular).text

    api.set_public(tournament, rules)
    for url in (detail, listing):
        assert "file.pdf" in api.http.get(url).text


def test_public_discovery_orders_documents_by_tournament_start_before_creation_order(api):
    """The list follows tournament start dates, not the order the tournaments were created."""
    later = api.tournament(starts_at="2027-03-01T12:00:00Z")
    earlier = api.tournament(starts_at="2027-01-17T12:00:00Z")
    api.set_public(later, api.additional(later, "Later event"))
    api.set_public(earlier, api.additional(earlier, "Earlier event"))

    assert later < earlier
    assert _titles(api) == ["Earlier event", "Later event"]


def test_removed_document_stays_hidden_even_if_it_is_still_marked_public(api, db_session):
    """Removal already clears the public flag. The query still checks it again as a second guard.

    The API cannot produce this state, so the test sets it directly in the database.
    """
    tournament = api.tournament()
    guide = api.additional(tournament, "Guide")
    api.set_public(tournament, guide)
    assert _titles(api) == ["Guide"]

    stored = db_session.get(TournamentDocument, guide["document_id"])
    stored.is_current = False
    db_session.flush()

    assert stored.is_public is True
    assert _titles(api) == []
    assert api.http.get(f"{PUBLIC}/{guide['document_id']}/download-url").status_code == 404
