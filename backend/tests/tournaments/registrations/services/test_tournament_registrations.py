"""REG-AC-001–010, 014–016: registration ownership, uniqueness, dates, and privacy."""

from datetime import UTC, date, datetime, timedelta
from types import SimpleNamespace
from uuid import uuid4

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi.testclient import TestClient
from sqlalchemy import func, select, update
from decimal import Decimal

import app.tournaments.configuration.services.tournament_local_dates as tournament_local_dates
from app.auth.supabase import tokens
from app.core.files import FileStorageError, get_file_storage
from app.core.files.models import StoredFile
from app.core.db import get_session
from app.karlmart.catalog.models import Price, Product
from app.tournaments.models import TournamentProduct
from app.main import karlbruder_app
from app.tournaments.models import (
    Tournament,
    TournamentRegistration,
    TournamentRegistrationDocument,
)
from config import settings


class StaticJwksClient:
    def __init__(self, key):
        self.key = key

    def get_signing_key_from_jwt(self, _token):
        return SimpleNamespace(key=self.key)


class RecordingFileStorage:
    def __init__(self) -> None:
        self.objects: dict[str, tuple[bytes, str]] = {}
        self.copy_should_fail = False
        self.object_to_put_before_copy: tuple[bytes, str] | None = None
        self.deleted_keys: list[str] = []

    def create_presigned_put_url(
        self, storage_key: str, *, content_type: str, expires_in: int
    ) -> str:
        return f"https://mock.example/upload/{storage_key}"

    def create_presigned_get_url(
        self, storage_key: str, *, expires_in: int, download_name=None
    ) -> str:
        return f"https://mock.example/download/{storage_key}"

    def head_object(self, storage_key: str) -> tuple[int, str | None]:
        if storage_key not in self.objects:
            raise FileStorageError("Object not found")
        body, content_type = self.objects[storage_key]
        return len(body), content_type

    def read_object_bytes(self, storage_key: str, *, start: int, end: int) -> bytes:
        body, _content_type = self.objects[storage_key]
        return body[start : end + 1]

    def copy_object(
        self, source_storage_key: str, destination_storage_key: str
    ) -> None:
        if self.copy_should_fail:
            raise FileStorageError("Failed to copy object")
        if self.object_to_put_before_copy is not None:
            self.objects[source_storage_key] = self.object_to_put_before_copy
        self.objects[destination_storage_key] = self.objects[source_storage_key]

    def delete_file(self, storage_key: str) -> None:
        self.deleted_keys.append(storage_key)
        self.objects.pop(storage_key, None)

    def store_file(self, storage_key: str, body, content_type: str) -> None:
        payload = body if isinstance(body, bytes) else body.read()
        self.objects[storage_key] = (payload, content_type)

    def read_file(self, storage_key: str) -> tuple[bytes, str]:
        return self.objects[storage_key]


def _post_registration(
    client,
    tournament_id,
    headers,
    registration=None,
    *,
    staged_parental_consent_form_key=None,
    staged_parental_consent_form_name=None,
):
    payload = dict(registration or _registration())
    session = next(karlbruder_app.dependency_overrides[get_session]())
    event_row = session.get(Tournament, tournament_id)
    if event_row is not None and "tournament_product_id" not in payload:
        offering = session.scalar(select(TournamentProduct).where(TournamentProduct.tournament_id == tournament_id))
        if offering is None:
            product = Product(name="Fixture entry", description="Tournament entry")
            session.add(product)
            session.flush()
            offering = TournamentProduct(tournament_id=tournament_id, product_id=product.id)
            session.add(offering)
            from app.tournaments.offerings.services.discipline_configuration import (
                replace_offering_disciplines,
            )
            replace_offering_disciplines(session, offering)
            session.add(Price(product_id=product.id, amount=Decimal("100.00")))
            session.flush()
        price = session.scalar(select(Price).where(Price.product_id == offering.product_id))
        payload["tournament_product_id"] = offering.id
        payload["price_id"] = price.id
    if staged_parental_consent_form_key is not None:
        payload["parental_consent_form_storage_key"] = staged_parental_consent_form_key
        payload["parental_consent_form_original_file_name"] = (
            staged_parental_consent_form_name or "term.pdf"
        )
    event = client.get(
        f"/api/tournaments/{tournament_id}", headers=headers or {}
    ).json()
    payload.setdefault("acceptance_language", "pt")
    payload.setdefault(
        "acceptance_token",
        event.get("acceptance_tokens", {}).get(
            payload["acceptance_language"], "a" * 64
        ),
    )
    request_kwargs = {"json": payload}
    if headers is not None:
        request_kwargs["headers"] = headers
    return client.post(
        f"/api/tournaments/{tournament_id}/registrations", **request_kwargs
    )


def _pdf_bytes(extra: bytes = b"") -> bytes:
    return b"%PDF-1.4\n" + extra


def _headers(key, *, user_id=None, email="fixture@example.test", role="regular_user"):
    now = datetime.now(UTC)
    token = jwt.encode(
        {
            "iss": settings.issuer,
            "aud": "authenticated",
            "exp": now + timedelta(minutes=5),
            "iat": now,
            "sub": str(user_id or uuid4()),
            "role": "authenticated",
            "email": email,
            "app_metadata": {"karlbruder_role": role},
        },
        key,
        algorithm="ES256",
        headers={"kid": "fixture-key"},
    )
    return {"Authorization": f"Bearer {token}"}


_slug_serial = 0


def _event(*, internal=False, **overrides):
    global _slug_serial
    _slug_serial += 1
    return {
        "name": "Fixture Tournament",
        "slug": f"fixture-{_slug_serial}",
        "bracket_settings": {"disciplines": [{"discipline": "longsword", "competitor_capacity": overrides.pop("competitor_capacity", None)}]},
        "starts_at": "2027-01-17T12:00:00Z",
        "is_internal": internal,
        "registration_opens_on": "2026-10-01",
        "registration_closes_on": "2026-10-31",
        **overrides,
    }


def _registration(*, email="fixture@example.test", document="AB-123", **overrides):
    return {
        "full_name": "Fixture Competitor",
        "birth_date": "2000-01-01",
        "identity_document_type": "passport",
        "identity_document_number": document,
        "email": email,
        "phone": "+55 11 0000-0000",
        "city": "Fixture City",
        "country": "Fixture Country",
        "hema_experience_description": "3 years",
        "previous_tournament_count": 0,
        "emergency_contact_name": "Fixture Contact",
        "emergency_contact_phone": "+55 11 0000-0001",
        "declares_truthful_information": True,
        "declares_has_required_equipment": True,
        "declares_physically_fit": True,
        "accepts_rules": True,
        "accepts_data_processing": True,
        "acknowledges_inherent_risks": True,
        "accepts_cancellation_policy": True,
        **overrides,
    }


@pytest.fixture
def setup(monkeypatch, db_session):
    key = ec.generate_private_key(ec.SECP256R1())
    monkeypatch.setattr(
        tokens, "get_jwks_client", lambda: StaticJwksClient(key.public_key())
    )
    monkeypatch.setattr(
        tournament_local_dates,
        "get_current_local_calendar_date",
        lambda now=None: date(2026, 10, 19),
    )
    storage = RecordingFileStorage()
    karlbruder_app.dependency_overrides[get_file_storage] = lambda: storage
    with TestClient(karlbruder_app) as client:
        yield client, key, db_session, storage
    karlbruder_app.dependency_overrides.pop(get_file_storage, None)


def _create_event(client, key, **changes):
    response = client.post(
        "/api/staff/tournaments", json=_event(**changes), headers=_headers(key, role="admin")
    )
    assert response.status_code == 201, response.text
    return response.json()["id"]


def test_self_registration_owner_lookup_admin_listing_and_private_projection(setup):
    """The owner can read their own registration, and staff-only fields stay off that view.

    Another athlete cannot read it. An admin can, including the safety note and the full list.
    """
    client, key, db_session, _storage = setup
    event_id = _create_event(client, key, competitor_capacity=0)
    owner_id = uuid4()
    owner = _headers(key, user_id=owner_id)
    created = _post_registration(client, event_id, owner)
    assert created.status_code == 201, created.text
    owner_view = created.json()
    number = owner_view["registration_number"]
    assert number.startswith(f"T{event_id}-000001-")
    assert owner_view["registration_status"] == "awaiting_payment"
    assert {"accepted_terms_version", "accepted_rules_version"}.isdisjoint(owner_view)
    assert owner_view["declares_truthful_information"] is True
    assert "authorizes_image_use" not in owner_view
    assert {
        "staff_safety_note",
        "accepted_from_ip",
        "user_id",
        "email_normalized",
    }.isdisjoint(owner_view)
    stored = db_session.scalar(select(TournamentRegistration))
    assert stored.user_id == owner_id
    assert stored.acceptances[-1].accepted_from_ip == "testclient"
    assert stored.acceptances[-1].accepted_at is not None
    assert stored.acceptances[-1].declares_truthful_information is True
    assert stored.staff_safety_note is None
    stored.staff_safety_note = "Staff-only fixture"
    db_session.commit()

    detail_path = f"/api/tournaments/{event_id}/registrations/{number}"
    assert client.get(detail_path, headers=owner).json() == owner_view
    other = _headers(key, email="other@example.test")
    assert client.get(detail_path, headers=other).status_code == 404
    assert client.get(detail_path).status_code == 401
    assert (
        client.get(detail_path, headers={"Authorization": "Bearer invalid"}).status_code
        == 401
    )
    assert (
        client.get(detail_path, headers={"Authorization": "Basic invalid"}).status_code
        == 401
    )
    owner_list = client.get(f"/api/tournaments/{event_id}/registrations", headers=owner)
    assert owner_list.status_code == 200
    assert owner_list.json() == [owner_view]
    assert {"staff_safety_note", "accepted_from_ip", "user_id"}.isdisjoint(
        owner_list.json()[0]
    )
    assert client.get(f"/api/tournaments/{event_id}/registrations").status_code == 401
    admin = _headers(key, role="admin")
    staff_view = client.get(detail_path, headers=admin).json()
    assert staff_view["staff_safety_note"] == "Staff-only fixture"
    assert staff_view["accepted_from_ip"] == "testclient"
    assert staff_view["declares_truthful_information"] is True
    assert staff_view["accepted_at"] == owner_view["accepted_at"]
    assert staff_view["user_id"] == str(owner_id)
    assert client.get(
        f"/api/tournaments/{event_id}/registrations", headers=admin
    ).json() == [staff_view]
    assert "staff_safety_note" not in client.get(detail_path, headers=owner).json()


def test_list_registrations_returns_own_rows_for_participants_and_all_rows_for_admin(
    setup,
):
    """Each participant lists only their registrations. Admins list everyone. Guests get 401."""
    client, key, db_session, _storage = setup
    event_id = _create_event(client, key)
    internal_tournament_id = _create_event(client, key, internal=True)
    owner_a_id = uuid4()
    owner_b_id = uuid4()
    owner_a = _headers(key, user_id=owner_a_id, email="a@example.test")
    owner_b = _headers(key, user_id=owner_b_id, email="b@example.test")
    registration_b = _registration(email="b@example.test", document="CD-456")
    created_a = _post_registration(
        client,
        event_id,
        owner_a,
        _registration(email="a@example.test"),
    )
    created_b = _post_registration(client, event_id, owner_b, registration_b)
    assert created_a.status_code == created_b.status_code == 201
    view_a = created_a.json()
    view_b = created_b.json()
    list_path = f"/api/tournaments/{event_id}/registrations"
    assert client.get(list_path, headers=owner_a).json() == [view_a]
    assert client.get(list_path, headers=owner_b).json() == [view_b]
    other_event = _create_event(client, key)
    assert (
        client.get(
            f"/api/tournaments/{other_event}/registrations", headers=owner_a
        ).json()
        == []
    )
    stored = db_session.scalar(
        select(TournamentRegistration).where(
            TournamentRegistration.registration_number == view_a["registration_number"]
        )
    )
    stored.registration_status = "cancelled"
    db_session.commit()
    cancelled_list = client.get(list_path, headers=owner_a).json()
    assert len(cancelled_list) == 1
    assert cancelled_list[0]["registration_status"] == "cancelled"
    assert {"staff_safety_note", "accepted_from_ip", "user_id"}.isdisjoint(
        cancelled_list[0]
    )
    admin = _headers(key, role="admin")
    admin_rows = client.get(list_path, headers=admin).json()
    assert len(admin_rows) == 2
    assert {row["registration_number"] for row in admin_rows} == {
        view_a["registration_number"],
        view_b["registration_number"],
    }
    assert all(row.get("user_id") for row in admin_rows)
    regular = _headers(key)
    assert (
        client.get(
            f"/api/tournaments/{internal_tournament_id}/registrations", headers=regular
        ).status_code
        == 404
    )


def test_priv_002_truthfulness_requires_explicit_json_true_without_creating_row(setup):
    client, key, db_session, _storage = setup
    event_id = _create_event(client, key)
    owner = _headers(key)
    missing = _registration()
    missing.pop("declares_truthful_information")
    for payload in (
        missing,
        _registration(declares_truthful_information=False),
        _registration(declares_truthful_information=1),
        _registration(declares_truthful_information="true"),
        _registration(declares_truthful_information=None),
    ):
        response = _post_registration(client, event_id, owner, payload)
        assert response.status_code == 422, response.text
    assert (
        db_session.scalar(select(func.count()).select_from(TournamentRegistration)) == 0
    )


def test_authentication_owner_claims_and_required_input(setup):
    """A registration needs a real bearer token and the account email.

    The client cannot set the owner, status, inscription number, or staff fields. One valid registration is stored.
    """
    client, key, db_session, _storage = setup
    event_id = _create_event(client, key)
    assert _post_registration(client, event_id, None).status_code == 401
    assert (
        _post_registration(
            client, event_id, {"Authorization": "Bearer bad"}
        ).status_code
        == 401
    )
    assert (
        _post_registration(client, event_id, {"Authorization": "Basic bad"}).status_code
        == 401
    )
    owner = _headers(key)
    for changes in (
        {"user_id": str(uuid4())},
        {"registration_status": "confirmed"},
        {"registration_number": "chosen"},
        {"accepted_at": "2026-01-01T00:00:00Z"},
        {"staff_safety_note": "client-supplied"},
        {"full_name": "   "},
        {"identity_document_number": "...--"},
        {"hema_experience_description": None},
        {"previous_tournament_count": -1},
        {"declares_physically_fit": False},
        {"declares_physically_fit": 1},
        {"authorizes_image_use": None},
        {"authorizes_image_use": "false"},
    ):
        response = _post_registration(client, event_id, owner, _registration(**changes))
        assert response.status_code == 422, (changes, response.text)
    assert (
        _post_registration(
            client, event_id, owner, _registration(email="someone-else@example.test")
        ).status_code
        == 422
    )
    assert (
        _post_registration(
            client,
            event_id,
            owner,
            _registration(
                email="F.I.X.T.U.R.E@example.test",
                hema_experience_description=None,
                hema_started_year=2020,
                club="",
                instructor_name="",
                state_or_province="",
                category_or_eligibility_note="",
            ),
        ).status_code
        == 201
    )
    assert (
        db_session.scalar(select(func.count()).select_from(TournamentRegistration)) == 1
    )


def test_registration_window_and_staff_closure(setup, monkeypatch):
    """Registration is accepted only on the inclusive registration dates.

    Staff closure or missing dates reject it. An unknown tournament is not found.
    """
    client, key, db_session, _storage = setup
    event_id = _create_event(client, key)
    owner = _headers(key)
    for today, expected in ((date(2026, 9, 30), 409), (date(2026, 10, 1), 201)):
        monkeypatch.setattr(
            tournament_local_dates,
            "get_current_local_calendar_date",
            lambda now=None, day=today: day,
        )
        assert _post_registration(client, event_id, owner).status_code == expected
    db_session.execute(
        update(TournamentRegistration).values(registration_status="cancelled")
    )
    db_session.commit()
    for today, expected in ((date(2026, 10, 31), 201), (date(2026, 11, 1), 409)):
        monkeypatch.setattr(
            tournament_local_dates,
            "get_current_local_calendar_date",
            lambda now=None, day=today: day,
        )
        assert (
            _post_registration(
                client, event_id, owner, _registration(document=f"DOC-{today}")
            ).status_code
            == expected
        )
        if expected == 201:
            db_session.execute(
                update(TournamentRegistration).values(registration_status="cancelled")
            )
            db_session.commit()
    monkeypatch.setattr(
        tournament_local_dates,
        "get_current_local_calendar_date",
        lambda now=None: date(2026, 10, 19),
    )
    for changes in (
        {"is_registration_closed": True},
        {"registration_opens_on": None},
        {"registration_closes_on": None},
    ):
        event = _create_event(client, key, **changes)
        assert _post_registration(client, event, owner).status_code == 409
    assert _post_registration(
        client, 99999, owner, _registration(tournament_product_id=1, price_id=1)
    ).status_code == 404


def test_internal_participation_and_tournament_scope(setup):
    """A regular user cannot see or join an internal event. A guild member can.

    An inscription number from one tournament is not found on another.
    """
    client, key, _, _storage = setup
    public_tournament_id = _create_event(client, key)
    internal_tournament_id = _create_event(client, key, internal=True)
    regular = _headers(key)
    member = _headers(key, role="guild_member")
    assert _post_registration(client, internal_tournament_id, regular).status_code == 404
    created = _post_registration(client, internal_tournament_id, member)
    assert created.status_code == 201
    number = created.json()["registration_number"]
    assert (
        client.get(
            f"/api/tournaments/{internal_tournament_id}/registrations/{number}", headers=regular
        ).status_code
        == 404
    )
    assert (
        client.get(
            f"/api/tournaments/{public_tournament_id}/registrations/{number}", headers=member
        ).status_code
        == 404
    )
    assert _post_registration(client, public_tournament_id, member).status_code == 201


def test_normalized_duplicates_repeated_create_and_cancelled_replacement(setup):
    """One active registration per person, email, and document, once case and punctuation are ignored.

    Repeating that create conflicts. A cancelled registration can be replaced, and the new number is different.
    """
    client, key, db_session, _storage = setup
    event_id = _create_event(client, key)
    first_user_id = uuid4()
    first = _headers(key, user_id=first_user_id, email="First.User@example.test")
    first_payload = _registration(email="FIRSTUSER@example.test", document="AB-123")
    assert _post_registration(client, event_id, first, first_payload).status_code == 201
    assert _post_registration(client, event_id, first, first_payload).status_code == 409
    assert (
        _post_registration(
            client,
            event_id,
            _headers(key, user_id=first_user_id, email="other@example.test"),
            _registration(email="other@example.test", document="OTHER"),
        ).status_code
        == 409
    )
    assert (
        _post_registration(
            client,
            event_id,
            _headers(key, email="first.user@example.test"),
            _registration(email="first.user@example.test", document="OTHER"),
        ).status_code
        == 409
    )
    assert (
        _post_registration(
            client,
            event_id,
            _headers(key, email="second@example.test"),
            _registration(email="second@example.test", document="a.b 1-2-3"),
        ).status_code
        == 409
    )
    registration = db_session.scalar(select(TournamentRegistration))
    old_number = registration.registration_number
    registration.registration_status = "cancelled"
    db_session.commit()
    replacement = _post_registration(client, event_id, first, first_payload)
    assert replacement.status_code == 201
    assert replacement.json()["registration_number"] != old_number
    assert (
        db_session.scalar(select(func.count()).select_from(TournamentRegistration)) == 2
    )


def _minor_registration(**overrides):
    return _registration(birth_date="2010-06-01", **overrides)


def test_internal_registration_does_not_require_guardian_form(setup):
    from app.tournaments.registrations.services.tournament_registrations import require_registration_eligibility

    client, key, session, _storage = setup
    event_id = _create_event(client, key, internal=True)
    owner = _headers(key, role="guild_member", email="internal-minor@example.test")
    response = _post_registration(client, event_id, owner, _minor_registration(email="internal-minor@example.test"))
    assert response.status_code == 201, response.text
    assert response.json()["parental_consent_required"] is False
    registration = session.scalar(select(TournamentRegistration).where(
        TournamentRegistration.registration_number == response.json()["registration_number"]
    ))
    require_registration_eligibility(session, session.get(Tournament, event_id), registration)


def test_parental_consent_form_on_create_and_read(setup):
    """Minors need a staged S3 object. Adults must not send a storage key. Reads return presigned URLs."""
    client, key, db_session, storage = setup
    event_id = _create_event(client, key)
    owner = _headers(key)
    pdf_bytes = _pdf_bytes()

    adult_created = _post_registration(client, event_id, owner)
    assert adult_created.status_code == 201
    assert (
        db_session.scalar(
            select(func.count()).select_from(TournamentRegistrationDocument)
        )
        == 0
    )

    upload_url_response = client.post(
        f"/api/tournaments/{event_id}/registrations/parental-consent-form/upload-url",
        headers=owner,
    )
    staged_key = upload_url_response.json()["storage_key"]
    assert (
        _post_registration(
            client,
            event_id,
            owner,
            _registration(),
            staged_parental_consent_form_key=staged_key,
        ).status_code
        == 422
    )

    minor_owner = _headers(key, user_id=uuid4(), email="minor@example.test")
    assert (
        _post_registration(
            client,
            event_id,
            minor_owner,
            _minor_registration(email="minor@example.test", document="MINOR-1"),
        ).status_code
        == 422
    )
    assert (
        db_session.scalar(select(func.count()).select_from(TournamentRegistration)) == 1
    )

    minor_upload = client.post(
        f"/api/tournaments/{event_id}/registrations/parental-consent-form/upload-url",
        headers=minor_owner,
    )
    assert minor_upload.status_code == 200
    staged_key = minor_upload.json()["storage_key"]
    storage.objects[staged_key] = (pdf_bytes, "application/pdf")

    minor_created = _post_registration(
        client,
        event_id,
        minor_owner,
        _minor_registration(email="minor@example.test", document="MINOR-1"),
        staged_parental_consent_form_key=staged_key,
        staged_parental_consent_form_name="term.pdf",
    )
    assert minor_created.status_code == 201, minor_created.text
    number = minor_created.json()["registration_number"]
    assert staged_key not in storage.objects
    assert (
        db_session.scalar(
            select(func.count()).select_from(TournamentRegistrationDocument)
        )
        == 1
    )
    final_key = db_session.scalar(
        select(TournamentRegistrationDocument)
    ).file.storage_key
    assert "parental_consent_form" in final_key
    assert "/registrations/" in final_key

    bad_user_id = uuid4()
    bad_user = _headers(key, user_id=bad_user_id, email="bad-type@example.test")
    bad_upload = client.post(
        f"/api/tournaments/{event_id}/registrations/parental-consent-form/upload-url",
        headers=bad_user,
    )
    bad_key = bad_upload.json()["storage_key"]
    storage.objects[bad_key] = (b"<html>not pdf</html>", "application/pdf")
    assert (
        _post_registration(
            client,
            event_id,
            bad_user,
            _minor_registration(email="bad-type@example.test", document="MINOR-2"),
            staged_parental_consent_form_key=bad_key,
        ).status_code
        == 415
    )

    from app.tournaments.services.document_uploads import MAX_REGISTRATION_DOCUMENT_BYTES

    big_user = _headers(key, user_id=uuid4(), email="big@example.test")
    huge_upload = client.post(
        f"/api/tournaments/{event_id}/registrations/parental-consent-form/upload-url",
        headers=big_user,
    )
    huge_key = huge_upload.json()["storage_key"]
    storage.objects[huge_key] = (
        _pdf_bytes(b"x" * (MAX_REGISTRATION_DOCUMENT_BYTES + 1)),
        "application/pdf",
    )
    assert (
        _post_registration(
            client,
            event_id,
            big_user,
            _minor_registration(email="big@example.test", document="MINOR-3"),
            staged_parental_consent_form_key=huge_key,
        ).status_code
        == 413
    )

    fail_user = _headers(key, user_id=uuid4(), email="fail@example.test")
    fail_upload = client.post(
        f"/api/tournaments/{event_id}/registrations/parental-consent-form/upload-url",
        headers=fail_user,
    )
    fail_key = fail_upload.json()["storage_key"]
    storage.objects[fail_key] = (pdf_bytes, "application/pdf")
    storage.copy_should_fail = True
    assert (
        _post_registration(
            client,
            event_id,
            fail_user,
            _minor_registration(email="fail@example.test", document="MINOR-4"),
            staged_parental_consent_form_key=fail_key,
        ).status_code
        == 503
    )
    assert (
        db_session.scalar(select(func.count()).select_from(TournamentRegistration)) == 2
    )
    storage.copy_should_fail = False

    term_path = (
        f"/api/tournaments/{event_id}/registrations/{number}/parental-consent-form"
    )
    owner_read = client.get(term_path, headers=minor_owner)
    assert owner_read.status_code == 200
    owner_payload = owner_read.json()
    assert owner_payload["download_url"].startswith("https://mock.example/download/")
    assert owner_payload["content_type"] == "application/pdf"
    assert owner_payload["expires_in_seconds"] > 0

    admin = _headers(key, role="admin")
    assert client.get(term_path, headers=admin).status_code == 200
    other = _headers(key, email="other@example.test")
    assert client.get(term_path, headers=other).status_code == 404
    assert client.get(term_path).status_code == 401


def test_owner_reads_payment_instructions_and_pix_stays_private(setup):
    """Only the owner reads Pix and fee instructions. Admins and other athletes get 404."""
    client, key, db_session, _storage = setup
    fixture_pix = "EXAMPLE-FIXTURE-NOT-A-REAL-PIX-DESTINATION"
    event_id = _create_event(
        client,
        key,
        pix_key=fixture_pix,
        payment_due_at="2027-02-01T23:59:59+00:00",
    )
    owner_id = uuid4()
    owner = _headers(key, user_id=owner_id)
    created = _post_registration(client, event_id, owner)
    assert created.status_code == 201, created.text
    number = created.json()["registration_number"]

    payment_path = f"/api/tournaments/{event_id}/registrations/{number}/payment"
    owner_payment = client.get(payment_path, headers=owner)
    assert owner_payment.status_code == 200, owner_payment.text
    payload = owner_payment.json()
    assert payload["registration_number"] == number
    assert "registration_status" not in payload
    registration = client.get(payment_path.removesuffix("/payment"), headers=owner).json()
    assert registration["registration_status"] == "awaiting_payment"
    assert registration["parental_consent_required"] is False
    assert "parental_consent_required" not in payload
    assert payload["registration_fee_amount"] == "100.00"
    assert payload["payment_due_at"] is not None
    assert payload["payment_options"]["pix"]["pix_key"] == fixture_pix
    assert payload["latest_payment_proof"] is None

    other = _headers(key, email="other@example.test")
    assert client.get(payment_path, headers=other).status_code == 404
    admin = _headers(key, role="admin")
    assert client.get(payment_path, headers=admin).status_code == 404
    assert client.get(payment_path).status_code == 401


def test_payment_instructions_return_null_pix_and_latest_proof_metadata(setup):
    client, key, db_session, _storage = setup
    event_id = _create_event(client, key)
    owner = _headers(key)
    created = _post_registration(client, event_id, owner)
    number = created.json()["registration_number"]
    tournament_registration = db_session.scalar(
        select(TournamentRegistration).where(
            TournamentRegistration.registration_number == number
        )
    )

    db_session.add(
        TournamentRegistrationDocument(
            registration_id=tournament_registration.id,
            document_type="payment_proof",
            file=StoredFile(
                storage_key=f"tournaments/{event_id}/registrations/{tournament_registration.id}/payment_proof/proof-1",
                original_file_name="proof-old.pdf",
                content_type="application/pdf",
                size_bytes=128,
            ),
        )
    )
    db_session.add(
        TournamentRegistrationDocument(
            registration_id=tournament_registration.id,
            document_type="payment_proof",
            file=StoredFile(
                storage_key=f"tournaments/{event_id}/registrations/{tournament_registration.id}/payment_proof/proof-2",
                original_file_name="proof-latest.pdf",
                content_type="application/pdf",
                size_bytes=256,
            ),
        )
    )
    db_session.commit()

    payment = client.get(
        f"/api/tournaments/{event_id}/registrations/{number}/payment",
        headers=owner,
    )
    assert payment.status_code == 200
    body = payment.json()
    assert body["payment_options"]["pix"]["pix_key"] is None
    latest = body["latest_payment_proof"]
    assert latest is not None
    assert latest["original_file_name"] == "proof-latest.pdf"
    assert latest["content_type"] == "application/pdf"
    assert latest["size_bytes"] == 256
    assert latest["submitted_at"] is not None


def test_payment_proof_presigned_submit_replace_and_read(setup):
    """Owner submits proof via staging, moves to awaiting_payment_confirmation, replaces proof, and reads latest only."""
    client, key, db_session, storage = setup
    event_id = _create_event(client, key, competitor_capacity=1)
    owner_id = uuid4()
    owner = _headers(key, user_id=owner_id, email="payer@example.test")
    created = _post_registration(
        client,
        event_id,
        owner,
        _registration(email="payer@example.test", document="PAY-1"),
    )
    assert created.status_code == 201, created.text
    number = created.json()["registration_number"]
    tournament_before = db_session.scalar(
        select(Tournament).where(Tournament.id == event_id)
    )
    serial_before = tournament_before.next_registration_number
    capacity_before = tournament_before.disciplines[0].competitor_capacity

    proof_base = f"/api/tournaments/{event_id}/registrations/{number}/payment-proof"
    other = _headers(key, email="other@example.test")
    assert client.post(f"{proof_base}/upload-url", headers=other).status_code == 404

    upload_one = client.post(
        f"{proof_base}/upload-url", headers=owner,
        json={"original_file_name": "proof-one.pdf"},
    )
    assert upload_one.status_code == 200, upload_one.text
    staged_one = upload_one.json()["storage_key"]
    assert staged_one.endswith(".pdf")
    storage.objects[staged_one] = (_pdf_bytes(), "application/pdf")

    submit_one = client.post(
        f"{proof_base}",
        headers=owner,
        json={"storage_key": staged_one, "original_file_name": "proof-one.pdf"},
    )
    assert submit_one.status_code == 200, submit_one.text
    assert submit_one.json()["registration_status"] == "awaiting_payment_confirmation"
    assert staged_one not in storage.objects
    proof_rows = db_session.scalars(
        select(TournamentRegistrationDocument).where(
            TournamentRegistrationDocument.document_type == "payment_proof"
        )
    ).all()
    assert len(proof_rows) == 1
    assert "/payment_proof/" in proof_rows[0].file.storage_key
    assert proof_rows[0].file.storage_key.endswith(".pdf")

    read_one = client.get(f"{proof_base}", headers=owner)
    assert read_one.status_code == 200
    assert read_one.json()["download_url"].startswith("https://mock.example/download/")

    upload_two = client.post(f"{proof_base}/upload-url", headers=owner)
    staged_two = upload_two.json()["storage_key"]
    storage.objects[staged_two] = (_pdf_bytes(b"-2"), "application/pdf")
    submit_two = client.post(
        f"{proof_base}",
        headers=owner,
        json={"storage_key": staged_two, "original_file_name": "proof-two.pdf"},
    )
    assert submit_two.status_code == 200
    assert submit_two.json()["registration_status"] == "awaiting_payment_confirmation"
    proof_rows = db_session.scalars(
        select(TournamentRegistrationDocument)
        .where(TournamentRegistrationDocument.document_type == "payment_proof")
        .order_by(TournamentRegistrationDocument.id)
    ).all()
    assert len(proof_rows) == 2
    from app.tournaments.models import (
        PaymentProofReview,
        PaymentProofPayment,
    )

    from app.karlmart.payments.models import Payment, Refund

    for model in (
        PaymentProofReview,
        PaymentProofPayment,
        Payment,
        Refund,
    ):
        assert db_session.scalar(select(func.count()).select_from(model)) == 0

    payment = client.get(
        f"/api/tournaments/{event_id}/registrations/{number}/payment",
        headers=owner,
    ).json()
    assert payment["latest_payment_proof"]["original_file_name"] == "proof-two.pdf"

    download_latest = client.get(f"{proof_base}", headers=owner).json()
    assert proof_rows[1].file.storage_key in download_latest["download_url"]

    tournament_after = db_session.scalar(
        select(Tournament).where(Tournament.id == event_id)
    )
    assert tournament_after.next_registration_number == serial_before
    assert tournament_after.disciplines[0].competitor_capacity == capacity_before
    assert client.get(f"{proof_base}", headers=other).status_code == 404


def test_payment_proof_rejects_bad_upload_and_wrong_status(setup):
    client, key, db_session, storage = setup
    event_id = _create_event(client, key)
    owner = _headers(key)
    created = _post_registration(client, event_id, owner)
    number = created.json()["registration_number"]
    proof_base = f"/api/tournaments/{event_id}/registrations/{number}/payment-proof"

    upload = client.post(f"{proof_base}/upload-url", headers=owner)
    staged_key = upload.json()["storage_key"]
    assert (
        client.post(
            f"{proof_base}",
            headers=owner,
            json={"storage_key": staged_key, "original_file_name": "proof.pdf"},
        ).status_code
        == 422
    )

    storage.objects[staged_key] = (b"not-a-pdf", "application/pdf")
    assert (
        client.post(
            f"{proof_base}",
            headers=owner,
            json={"storage_key": staged_key, "original_file_name": "proof.pdf"},
        ).status_code
        == 415
    )
    assert (
        db_session.scalar(select(TournamentRegistration)).registration_status
        == "awaiting_payment"
    )

    storage.objects[staged_key] = (_pdf_bytes(), "application/pdf")
    storage.copy_should_fail = True
    assert (
        client.post(
            f"{proof_base}",
            headers=owner,
            json={"storage_key": staged_key, "original_file_name": "proof.pdf"},
        ).status_code
        == 503
    )
    storage.copy_should_fail = False
    assert (
        db_session.scalar(
            select(func.count()).select_from(TournamentRegistrationDocument)
        )
        == 0
    )

    tournament_registration = db_session.scalar(select(TournamentRegistration))
    tournament_registration.registration_status = "cancelled"
    db_session.commit()
    assert client.post(f"{proof_base}/upload-url", headers=owner).status_code == 409


def _rejected_promoted_keys(storage) -> list[str]:
    return [
        storage_key
        for storage_key in storage.deleted_keys
        if "/registrations/" in storage_key
    ]


def test_minor_registration_rejects_a_staging_object_replaced_before_copy(setup):
    """Replacing the staged parental consent form before copy returns 413 and creates no registration."""
    client, key, db_session, storage = setup
    event_id = _create_event(client, key)
    owner = _headers(key, email="minor-race@example.test")
    upload = client.post(
        f"/api/tournaments/{event_id}/registrations/parental-consent-form/upload-url",
        headers=owner,
    )
    assert upload.status_code == 200
    staged_key = upload.json()["storage_key"]
    storage.objects[staged_key] = (_pdf_bytes(), "application/octet-stream")
    from app.tournaments.services.document_uploads import MAX_REGISTRATION_DOCUMENT_BYTES

    storage.object_to_put_before_copy = (
        b"MZ" + b"x" * MAX_REGISTRATION_DOCUMENT_BYTES,
        "application/octet-stream",
    )
    rejected = _post_registration(
        client,
        event_id,
        owner,
        _minor_registration(email="minor-race@example.test", document="MINOR-RACE"),
        staged_parental_consent_form_key=staged_key,
    )
    assert rejected.status_code == 413
    assert (
        db_session.scalar(select(func.count()).select_from(TournamentRegistration)) == 0
    )
    assert (
        db_session.scalar(
            select(func.count()).select_from(TournamentRegistrationDocument)
        )
        == 0
    )
    promoted_keys = _rejected_promoted_keys(storage)
    assert promoted_keys
    assert all(storage_key not in storage.objects for storage_key in promoted_keys)


def test_payment_proof_rejects_a_staging_object_replaced_before_copy(setup):
    """Replacing the staged proof before copy returns 413 and leaves the registration awaiting payment."""
    client, key, db_session, storage = setup
    event_id = _create_event(client, key)
    owner = _headers(key)
    created = _post_registration(client, event_id, owner)
    assert created.status_code == 201
    number = created.json()["registration_number"]
    proof_base = f"/api/tournaments/{event_id}/registrations/{number}/payment-proof"
    upload = client.post(f"{proof_base}/upload-url", headers=owner)
    staged_key = upload.json()["storage_key"]
    storage.objects[staged_key] = (_pdf_bytes(), "application/octet-stream")
    from app.tournaments.services.document_uploads import MAX_REGISTRATION_DOCUMENT_BYTES

    storage.object_to_put_before_copy = (
        b"MZ" + b"x" * MAX_REGISTRATION_DOCUMENT_BYTES,
        "application/octet-stream",
    )
    rejected = client.post(
        proof_base,
        headers=owner,
        json={"storage_key": staged_key, "original_file_name": "proof.pdf"},
    )
    assert rejected.status_code == 413
    assert (
        db_session.scalar(select(TournamentRegistration)).registration_status
        == "awaiting_payment"
    )
    assert (
        db_session.scalar(
            select(func.count()).select_from(TournamentRegistrationDocument)
        )
        == 0
    )
    promoted_keys = _rejected_promoted_keys(storage)
    assert promoted_keys
    assert all(storage_key not in storage.objects for storage_key in promoted_keys)


def test_promoted_parental_consent_form_records_the_copied_bytes(setup):
    """The file row stores the copied object size when staging changes after the first inspection."""
    client, key, db_session, storage = setup
    event_id = _create_event(client, key)
    owner = _headers(key, email="minor-copy@example.test")
    upload = client.post(
        f"/api/tournaments/{event_id}/registrations/parental-consent-form/upload-url",
        headers=owner,
    )
    staged_key = upload.json()["storage_key"]
    storage.objects[staged_key] = (_pdf_bytes(), "application/octet-stream")
    copied_bytes = _pdf_bytes(b"copied-bytes")
    storage.object_to_put_before_copy = (copied_bytes, "application/octet-stream")
    created = _post_registration(
        client,
        event_id,
        owner,
        _minor_registration(email="minor-copy@example.test", document="MINOR-COPY"),
        staged_parental_consent_form_key=staged_key,
    )
    assert created.status_code == 201, created.text
    file_row = db_session.scalar(select(TournamentRegistrationDocument))
    assert file_row.file.content_type == "application/pdf"
    assert file_row.file.size_bytes == len(copied_bytes)
    assert storage.objects[file_row.file.storage_key][0] == copied_bytes


def test_promoted_payment_proof_records_the_copied_bytes(setup):
    """The proof row stores the copied object size when staging changes after the first inspection."""
    client, key, db_session, storage = setup
    event_id = _create_event(client, key)
    owner = _headers(key)
    created = _post_registration(client, event_id, owner)
    assert created.status_code == 201
    number = created.json()["registration_number"]
    proof_base = f"/api/tournaments/{event_id}/registrations/{number}/payment-proof"
    upload = client.post(f"{proof_base}/upload-url", headers=owner)
    staged_key = upload.json()["storage_key"]
    storage.objects[staged_key] = (_pdf_bytes(), "application/octet-stream")
    copied_bytes = _pdf_bytes(b"copied-proof")
    storage.object_to_put_before_copy = (copied_bytes, "application/octet-stream")
    submitted = client.post(
        proof_base,
        headers=owner,
        json={"storage_key": staged_key, "original_file_name": "proof.pdf"},
    )
    assert submitted.status_code == 200, submitted.text
    file_row = db_session.scalar(select(TournamentRegistrationDocument))
    assert file_row.file.content_type == "application/pdf"
    assert file_row.file.size_bytes == len(copied_bytes)
    assert storage.objects[file_row.file.storage_key][0] == copied_bytes


def test_registration_contract_rejects_old_payload_fields_and_exposes_only_new_paths(
    setup,
):
    client, key, _db_session, _storage = setup
    event_id = _create_event(client, key)
    owner = _headers(key)
    assert (
        client.post(
            f"/api/tournaments/{event_id}/signups", json=_registration(), headers=owner
        ).status_code
        == 404
    )
    assert (
        _post_registration(
            client, event_id, owner, _registration(document_id="obsolete")
        ).status_code
        == 422
    )
    created = _post_registration(client, event_id, owner)
    assert created.status_code == 201
    assert created.json()["registration_status"] == "awaiting_payment"
    assert "inscription_number" not in created.json()
    paths = client.get("/api/openapi.json").json()["paths"]
    assert (
        "/api/tournaments/{tournament_id}/registrations/{registration_number}/parental-consent-form"
        in paths
    )
    assert not any("/signups" in path or "/parental-term" in path for path in paths)


def test_registration_openapi_preserves_contract_names_and_staff_only_fields(setup):
    client, _, _, _ = setup
    schemas = client.get("/api/openapi.json").json()["components"]["schemas"]

    assert {
        "RegistrationCreate",
        "RegistrationUpdate",
        "RegistrationRead",
        "StaffRegistrationRead",
        "ParentalConsentFormUploadUrlRead",
        "ParentalConsentFormDownloadUrlRead",
        "ParentalConsentFormSubmitCreate",
    } <= schemas.keys()
    private_fields = {"staff_safety_note", "accepted_from_ip", "user_id"}
    assert private_fields.isdisjoint(schemas["RegistrationRead"]["properties"])
    assert private_fields <= schemas["StaffRegistrationRead"]["properties"].keys()


def test_concurrent_registration_allocates_distinct_numbers_without_seats(setup):
    """REG-004 and CAP-002: competing creates serialize the counter, even at zero capacity."""
    from concurrent.futures import ThreadPoolExecutor
    from threading import Barrier

    from sqlalchemy.orm import Session

    from app.core import db

    engine = db.sync_engine
    assert engine is not None
    from app.auth.models import User
    from app.tournaments.registrations.schemas import RegistrationCreate
    from app.tournaments.registrations.services.registration_numbers import (
        is_valid_tournament_registration_number,
    )
    from app.tournaments.registrations.services.tournament_registrations import (
        create_tournament_registration,
    )

    barrier = Barrier(2)
    with Session(engine) as session:
        event = Tournament(
            name="Concurrent fixture",
            slug=f"concurrent-{uuid4().hex}",
            starts_at=datetime(2027, 1, 17, 12, tzinfo=UTC),
            is_internal=False,
            registration_opens_on=date(2026, 10, 1),
            registration_closes_on=date(2026, 10, 31),
        )
        session.add(event)
        session.flush()
        from app.tournaments.configuration.services.bracket_settings import replace_bracket_settings
        from app.tournaments.offerings.services.discipline_configuration import replace_offering_disciplines
        replace_bracket_settings(session,event,{"disciplines":[{"discipline":"longsword","competitor_capacity":0}]})
        product = Product(name="Concurrent entry", description="Tournament entry")
        session.add(product)
        session.flush()
        offering = TournamentProduct(tournament_id=event.id, product_id=product.id)
        price = Price(product_id=product.id, amount=Decimal("100.00"))
        session.add_all([offering, price])
        session.flush()
        replace_offering_disciplines(session,offering)
        offering_id, price_id = offering.id, price.id
        session.commit()
        event_id = event.id
        from app.tournaments.registrations.services.registration_acceptances import (
            build_registration_acceptance_content,
            calculate_registration_acceptance_digest,
        )

        token = calculate_registration_acceptance_digest(build_registration_acceptance_content(event, "pt"))

    def create(index):
        email = f"concurrent{index}@example.test"
        user = User(id=uuid4(), email=email)
        payload = RegistrationCreate(
            **_registration(email=email, document=f"CONCURRENT-{index}"),
            acceptance_language="pt",
            acceptance_token=token,
            tournament_product_id=offering_id,
            price_id=price_id,
        )
        with Session(engine) as session:
            barrier.wait(timeout=10)
            row = create_tournament_registration(
                session, event_id, user, payload, "127.0.0.1"
            )
            return row.registration_number, row.registration_status

    try:
        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(create, range(2)))
        numbers = [number for number, _status in results]
        assert len(set(numbers)) == 2
        assert all(
            is_valid_tournament_registration_number(number) for number in numbers
        )
        assert {number.split("-")[1] for number in numbers} == {"000001", "000002"}
        assert [state for _number, state in results] == [
            "awaiting_payment",
            "awaiting_payment",
        ]
        with Session(engine) as session:
            assert session.get(Tournament, event_id).next_registration_number == 3
    finally:
        from tests.tournaments.configuration.services.test_tournament_administration_concurrency import _cleanup
        _cleanup(engine, event_id)


def test_minor_file_metadata_and_document_roll_back_on_database_failure(
    setup, monkeypatch
):
    from sqlalchemy.exc import SQLAlchemyError

    client, key, db_session, storage = setup
    event_id = _create_event(client, key)
    owner = _headers(key)
    upload = client.post(
        f"/api/tournaments/{event_id}/registrations/parental-consent-form/upload-url",
        headers=owner,
    ).json()
    storage.objects[upload["storage_key"]] = (_pdf_bytes(), "application/pdf")

    def fail_after_flushing():
        db_session.flush()
        raise SQLAlchemyError("Fixture database failure")

    monkeypatch.setattr(db_session, "commit", fail_after_flushing)
    with pytest.raises(SQLAlchemyError, match="Fixture database failure"):
        _post_registration(
            client,
            event_id,
            owner,
            _registration(birth_date="2010-06-01"),
            staged_parental_consent_form_key=upload["storage_key"],
        )
    assert db_session.scalar(select(func.count()).select_from(StoredFile)) == 0
    assert (
        db_session.scalar(
            select(func.count()).select_from(TournamentRegistrationDocument)
        )
        == 0
    )
    assert (
        db_session.scalar(select(func.count()).select_from(TournamentRegistration)) == 0
    )
    from app.tournaments.models import RegistrationAcceptance

    assert (
        db_session.scalar(select(func.count()).select_from(RegistrationAcceptance)) == 0
    )
    assert storage.objects == {}


def test_proof_file_metadata_document_and_status_roll_back_on_database_failure(
    setup, monkeypatch
):
    from sqlalchemy.exc import SQLAlchemyError

    client, key, db_session, storage = setup
    event_id = _create_event(client, key)
    owner = _headers(key)
    created = _post_registration(client, event_id, owner).json()
    proof_path = f"/api/tournaments/{event_id}/registrations/{created['registration_number']}/payment-proof"
    upload = client.post(f"{proof_path}/upload-url", headers=owner).json()
    storage.objects[upload["storage_key"]] = (_pdf_bytes(), "application/pdf")

    def fail_after_flushing():
        db_session.flush()
        raise SQLAlchemyError("Fixture database failure")

    monkeypatch.setattr(db_session, "commit", fail_after_flushing)
    with pytest.raises(SQLAlchemyError, match="Fixture database failure"):
        client.post(
            proof_path,
            headers=owner,
            json={
                "storage_key": upload["storage_key"],
                "original_file_name": "proof.pdf",
            },
        )
    assert db_session.scalar(select(func.count()).select_from(StoredFile)) == 0
    assert (
        db_session.scalar(
            select(func.count()).select_from(TournamentRegistrationDocument)
        )
        == 0
    )
    assert (
        db_session.scalar(select(TournamentRegistration)).registration_status
        == "awaiting_payment"
    )
    assert storage.objects == {}






def test_stale_acceptance_rejects_creation_without_allocating_a_number(setup):
    from app.tournaments.models import RegistrationAcceptance

    client, key, session, _storage = setup
    event_id = _create_event(client, key, equipment_requirements="Gloves")
    owner = _headers(key)
    token = client.get(f"/api/tournaments/{event_id}", headers=owner).json()[
        "acceptance_tokens"
    ]["pt"]
    event = session.get(Tournament, event_id)
    event.equipment_requirements = "Gloves and mask"
    session.commit()
    response = _post_registration(
        client, event_id, owner, _registration(acceptance_token=token)
    )
    assert response.status_code == 409
    assert (
        response.json()["detail"]
        == "Registration terms changed; refresh before accepting"
    )
    assert session.scalar(select(func.count()).select_from(TournamentRegistration)) == 0
    assert session.scalar(select(func.count()).select_from(RegistrationAcceptance)) == 0
    assert session.get(Tournament, event_id).next_registration_number == 1








@pytest.mark.parametrize("refund_status", ["awaiting_refund", "completed"])
def test_paid_cancellation_allows_replacement_while_refund_remains_independent(
    setup, refund_status
):
    """REG-004 and PAY-009: stored refund facts never reactivate cancelled participation."""
    from decimal import Decimal
    from app.tournaments.models import (
        PaymentProofReview,
        PaymentProofPayment,
    )

    client, key, session, _storage = setup
    event_id = _create_event(client, key)
    owner = _headers(key)
    first = _post_registration(client, event_id, owner).json()
    original = session.scalar(select(TournamentRegistration))

    document = TournamentRegistrationDocument(
        registration_id=original.id,
        document_type="payment_proof",
        file=StoredFile(
            storage_key=f"fixture/{uuid4()}",
            original_file_name="proof.pdf",
            content_type="application/pdf",
            size_bytes=128,
        ),
    )
    session.add(document)
    session.flush()
    now = datetime.now(UTC)
    review = PaymentProofReview(
        document_id=document.id,
        decision="approved",
        reviewed_by_user_id=uuid4(),
        reviewed_at=now,
    )
    session.add(review)
    session.flush()
    from app.karlmart.payments.services.records import add_payment_record, add_refund_record

    receipt = add_payment_record(
        session,
        order_id=original.order_item.order_id,
        amount_received=Decimal("125.50"),
        verified_by_user_id=uuid4(),
        verified_at=now,
    )
    payment = PaymentProofPayment(
        proof_review_id=review.id, payment_id=receipt.id
    )
    session.add(payment)
    session.flush()
    original.registration_status = "cancelled"
    shared_refund = add_refund_record(
        session,
        payment_id=receipt.id,
        amount_owed=receipt.amount_received,
        obligated_at=now,
        due_on=now.date() + timedelta(days=14),
    )
    if refund_status == "completed":
        shared_refund.refund_status = "completed"
        shared_refund.completed_at = now
        shared_refund.completed_by_user_id = uuid4()
    session.commit()
    replacement = _post_registration(client, event_id, owner)
    assert replacement.status_code == 201, replacement.text
    assert replacement.json()["registration_number"] != first["registration_number"]
    assert replacement.json()["registration_status"] == "awaiting_payment"
    assert (
        session.get(TournamentRegistration, original.id).registration_status
        == "cancelled"
    )
    assert (
        session.get(type(shared_refund), shared_refund.id).refund_status == refund_status
    )
    assert shared_refund.amount_owed == Decimal("125.50")


def _staff_update_payload(client, event_id, key, **changes):
    from app.tournaments.configuration.schemas.tournaments import TournamentCreate

    response = client.get(
        f"/api/staff/tournaments/{event_id}", headers=_headers(key, role="admin")
    )
    assert response.status_code == 200, response.text
    current = response.json()
    if "competitor_capacity" in changes:
        current["bracket_settings"]["disciplines"][0]["competitor_capacity"] = changes.pop("competitor_capacity")
    return {
        **{name: current[name] for name in TournamentCreate.model_fields},
        **changes,
    }


def test_staff_configuration_crud_and_direct_access_boundaries(setup):
    client, key, _session, _storage = setup
    first = _create_event(client, key, pix_key="fixture-pix")
    second = _create_event(client, key, internal=True)
    admin = _headers(key, role="admin")
    listing = client.get("/api/staff/tournaments", headers=admin).json()
    assert {event["id"] for event in listing["items"]} == {first, second}
    assert (
        next(event for event in listing["items"] if event["id"] == first)["pix_key"]
        == "fixture-pix"
    )
    public = client.get(f"/api/tournaments/{first}").json()
    assert "pix_key" not in public
    payload = _staff_update_payload(client, first, key, name="Changed", pix_key=None)
    for headers, expected in (({}, 401), (_headers(key), 403)):
        for method, path, kwargs in (
            ("get", "/api/staff/tournaments", {}),
            ("get", f"/api/staff/tournaments/{first}", {}),
            ("patch", f"/api/staff/tournaments/{first}", {"json": payload}),
            ("delete", f"/api/staff/tournaments/{first}", {}),
        ):
            assert (
                getattr(client, method)(path, headers=headers, **kwargs).status_code
                == expected
            )
    updated = client.patch(f"/api/staff/tournaments/{first}", headers=admin, json=payload)
    assert updated.status_code == 200, updated.text
    assert updated.json()["name"] == "Changed"
    assert updated.json()["pix_key"] is None
    assert (
        client.delete(f"/api/staff/tournaments/{first}", headers=admin).status_code
        == 204
    )
    assert (
        client.get(f"/api/staff/tournaments/{first}", headers=admin).status_code == 404
    )
    assert (
        client.delete(f"/api/staff/tournaments/{first}", headers=admin).status_code
        == 404
    )


def test_staff_can_delete_configured_tournament_without_registrations(setup):
    client, key, session, _ = setup
    event_id = _create_event(client, key)
    product = Product(name="Entry", description="Tournament entry")
    session.add(product)
    session.flush()
    product_id = product.id
    session.add(TournamentProduct(tournament_id=event_id, product_id=product_id))
    session.commit()
    assert client.delete(f"/api/staff/tournaments/{event_id}", headers=_headers(key, role="admin")).status_code == 204
    assert session.scalar(select(TournamentProduct).where(TournamentProduct.tournament_id == event_id)) is None
    assert session.get(Product, product_id) is not None


def test_staff_capacity_and_deletion_preserve_closed_registered_tournament(setup):
    client, key, session, _storage = setup
    event_id = _create_event(client, key)
    assert _post_registration(client, event_id, _headers(key)).status_code == 201
    registration = session.scalar(select(TournamentRegistration))
    from app.tournaments.registrations.services.discipline_entries import allocate_discipline_entry_seats
    allocate_discipline_entry_seats(session, registration)
    session.commit()
    admin = _headers(key, role="admin")
    rejected = _staff_update_payload(client, event_id, key, competitor_capacity=0)
    assert (
        client.patch(
            f"/api/staff/tournaments/{event_id}", json=rejected, headers=admin
        ).status_code
        == 409
    )
    accepted = _staff_update_payload(
        client, event_id, key, competitor_capacity=1, is_registration_closed=True
    )
    assert (
        client.patch(
            f"/api/staff/tournaments/{event_id}", json=accepted, headers=admin
        ).status_code
        == 200
    )
    assert (
        client.delete(f"/api/staff/tournaments/{event_id}", headers=admin).status_code
        == 409
    )
    session.expire_all()
    assert session.get(Tournament, event_id).disciplines[0].competitor_capacity == 1
    assert (
        session.scalar(select(TournamentRegistration)).registration_status
        == "confirmed"
    )








def test_cancelled_registration_still_prevents_tournament_deletion(setup):
    client, key, session, _storage = setup
    event_id = _create_event(client, key, is_registration_closed=False)
    assert _post_registration(client, event_id, _headers(key)).status_code == 201
    session.scalar(select(TournamentRegistration)).registration_status = "cancelled"
    session.get(Tournament, event_id).is_registration_closed = True
    session.commit()
    response = client.delete(
        f"/api/staff/tournaments/{event_id}", headers=_headers(key, role="admin")
    )
    assert response.status_code == 409
    assert session.get(Tournament, event_id) is not None
    assert (
        session.scalar(select(TournamentRegistration)).registration_status
        == "cancelled"
    )


def test_update_rejects_duplicate_slug_and_invalid_dates_without_changes(setup):
    client, key, session, _storage = setup
    first = _create_event(client, key)
    second = _create_event(client, key)
    admin = _headers(key, role="admin")
    other_slug = session.get(Tournament, second).slug
    payload = _staff_update_payload(client, first, key, slug=other_slug)
    assert (
        client.patch(
            f"/api/staff/tournaments/{first}", headers=admin, json=payload
        ).status_code
        == 409
    )
    payload = _staff_update_payload(client, first, key, ends_at="2020-01-01T00:00:00Z")
    assert (
        client.patch(
            f"/api/staff/tournaments/{first}", headers=admin, json=payload
        ).status_code
        == 422
    )
    session.expire_all()
    assert session.get(Tournament, first).ends_at is None
    assert session.get(Tournament, first).slug != other_slug


def test_later_staff_save_replaces_an_earlier_edit(setup):
    client, key, _session, _storage = setup
    event_id = _create_event(client, key, pix_key="first-key")
    admin = _headers(key, role="admin")
    first = _staff_update_payload(client, event_id, key, name="First edit")
    second = _staff_update_payload(
        client, event_id, key, name="Second edit", pix_key="second-key"
    )
    assert (
        client.patch(
            f"/api/staff/tournaments/{event_id}", headers=admin, json=first
        ).status_code
        == 200
    )
    assert (
        client.patch(
            f"/api/staff/tournaments/{event_id}", headers=admin, json=second
        ).status_code
        == 200
    )
    result = client.get(f"/api/staff/tournaments/{event_id}", headers=admin).json()
    assert result["name"] == "Second edit"
    assert result["pix_key"] == "second-key"


def test_rescheduled_minor_can_attach_missing_consent_to_confirmed_registration(setup):
    client, key, session, storage = setup
    event_id = _create_event(client, key, starts_at="2027-01-17T12:00:00Z")
    owner = _headers(key)
    created = _post_registration(client, event_id, owner, _registration(birth_date="2009-01-16"))
    assert created.status_code == 201
    number = created.json()["registration_number"]
    registration = session.scalar(select(TournamentRegistration).where(
        TournamentRegistration.registration_number == number
    ))
    from tests.tournaments.payments.services.test_payment_proof_reviews_decisions import _clients, _decide

    proof_key = "fixture/reschedule-proof.pdf"
    storage.objects[proof_key] = (_pdf_bytes(), "application/pdf")

    proof = TournamentRegistrationDocument(
        registration_id=registration.id,
        document_type="payment_proof",
        file=StoredFile(storage_key=proof_key, original_file_name="proof.pdf", content_type="application/pdf", size_bytes=len(_pdf_bytes())),
    )
    registration.registration_status = "awaiting_payment_confirmation"
    session.add(proof)
    session.flush()
    _clients()
    assert _decide(setup, registration, proof).json()["registration_status"] == "confirmed"
    response = client.patch(
        f"/api/staff/tournaments/{event_id}", headers=_headers(key, role="admin"),
        json=_staff_update_payload(client, event_id, key, starts_at="2027-01-15T12:00:00Z"),
    )
    assert response.status_code == 200
    base = f"/api/tournaments/{event_id}/registrations/{number}"
    registrations_path = f"/api/staff/tournaments/{event_id}/registrations"
    admin = _headers(key, role="admin")
    assert client.get(registrations_path, headers=admin).json()[0]["parental_consent_required"] is True
    assert client.get(base, headers=owner).json()["parental_consent_required"] is True
    assert client.get(base, headers=owner).json()["parental_consent_form_available"] is False
    assert client.get(f"/api/tournaments/{event_id}/registrations", headers=owner).json()[0]["parental_consent_required"] is True
    assert "parental_consent_required" not in client.get(f"{base}/payment", headers=owner).json()
    upload = client.post(
        f"/api/tournaments/{event_id}/registrations/parental-consent-form/upload-url", headers=owner
    ).json()
    storage.objects[upload["storage_key"]] = (_pdf_bytes(), "application/pdf")
    payload = {"storage_key": upload["storage_key"], "original_file_name": "term.pdf"}
    assert client.post(f"{base}/parental-consent-form", headers=_headers(key, user_id=uuid4()), json=payload).status_code == 404
    assert client.post(f"{base}/parental-consent-form", json=payload).status_code == 401
    storage.copy_should_fail = True
    assert client.post(f"{base}/parental-consent-form", headers=owner, json=payload).status_code == 503
    assert client.get(base, headers=owner).json()["parental_consent_required"] is True
    storage.copy_should_fail = False
    saved = client.post(f"{base}/parental-consent-form", headers=owner, json=payload)
    assert saved.status_code == 200, saved.text
    assert saved.json()["registration_status"] == "confirmed"
    assert client.get(registrations_path, headers=admin).json()[0]["parental_consent_required"] is False
    assert client.get(base, headers=owner).json()["parental_consent_required"] is False
    assert client.get(base, headers=owner).json()["parental_consent_form_available"] is True
    document = session.scalar(select(TournamentRegistrationDocument).where(
        TournamentRegistrationDocument.registration_id == registration.id,
        TournamentRegistrationDocument.document_type == "parental_consent_form",
    ))
    storage.objects[document.file.storage_key] = (_pdf_bytes(), "application/octet-stream")
    downloaded = client.get(f"{base}/parental-consent-form", headers=owner)
    assert downloaded.status_code == 200
    assert downloaded.json()["content_type"] == "application/pdf"
    assert client.post(f"{base}/parental-consent-form", headers=owner, json=payload).status_code == 409


def test_existing_registration_consent_rejects_wrong_owner_storage_and_invalid_file(setup):
    client, key, session, storage = setup
    event_id = _create_event(client, key, starts_at="2027-01-17T12:00:00Z")
    owner = _headers(key)
    created = _post_registration(client, event_id, owner, _registration(birth_date="2009-01-16"))
    number = created.json()["registration_number"]
    base = f"/api/tournaments/{event_id}/registrations/{number}"
    upload = client.post(f"/api/tournaments/{event_id}/registrations/parental-consent-form/upload-url", headers=owner).json()
    payload = {"storage_key": upload["storage_key"], "original_file_name": "term.pdf"}
    assert client.post(f"{base}/parental-consent-form", headers=owner, json=payload).status_code == 409
    assert client.patch(f"/api/staff/tournaments/{event_id}", headers=_headers(key, role="admin"), json=_staff_update_payload(client, event_id, key, starts_at="2027-01-15T12:00:00Z")).status_code == 200
    assert client.post(f"{base}/parental-consent-form", headers=owner, json={**payload, "storage_key": "wrong-prefix"}).status_code == 422
    storage.objects[upload["storage_key"]] = (b"bad file", "application/pdf")
    assert client.post(f"{base}/parental-consent-form", headers=owner, json=payload).status_code == 415
    assert session.scalar(select(func.count()).select_from(TournamentRegistrationDocument)) == 0


def test_tournament_tags_enforce_scope_ownership_and_deletion(setup):
    client, key, _, _ = setup
    admin = _headers(key, role="admin")
    owner = _headers(key)
    other = _headers(key, email="other@example.test")
    tournament_id = _create_event(client, key)
    other_tournament_id = _create_event(client, key)

    def create_tag(event_id, name):
        response = client.post(
            f"/api/staff/tournaments/{event_id}/tags",
            headers=admin,
            json={"name": name, "eligibility_description": "Eligibility criteria"},
        )
        assert response.status_code == 201, response.text
        return response.json()["id"]

    tag_id = create_tag(tournament_id, "Tag one")
    foreign_tag_id = create_tag(other_tournament_id, "Other tag")
    response = _post_registration(
        client, tournament_id, owner, _registration(tag_ids=[tag_id])
    )
    assert response.status_code == 201, response.text
    number = response.json()["registration_number"]
    registrations_path = f"/api/staff/tournaments/{tournament_id}/registrations"
    assert client.get(registrations_path).status_code == 401
    assert client.get(registrations_path, headers=owner).status_code == 403
    athletes = client.get(registrations_path, headers=admin)
    assert athletes.status_code == 200
    assert athletes.json() == [{
        "consumes_capacity": True,
        "product_name": "Fixture entry",
        "payment_status": "awaiting_payment",
        "registration_number": number,
        "full_name": response.json()["full_name"],
        "social_name": None,
        "registration_status": response.json()["registration_status"],
        "parental_consent_required": False,
        "tags": [{"id": tag_id, "tournament_id": tournament_id,
                  "name": "Tag one", "eligibility_description": "Eligibility criteria"}],
    }]
    assert client.get(
        f"/api/staff/tournaments/{other_tournament_id}/registrations", headers=admin
    ).json() == []
    path = f"/api/tournaments/{tournament_id}/registrations/{number}/tags"
    assert [tag["id"] for tag in client.get(path, headers=owner).json()] == [tag_id]
    assert client.get(path, headers=other).status_code == 404
    assert client.patch(path, headers=other, json={"tag_ids": []}).status_code == 404
    for invalid_ids in ([tag_id, tag_id], [foreign_tag_id]):
        assert client.patch(path, headers=owner, json={"tag_ids": invalid_ids}).status_code == 422
        assert [tag["id"] for tag in client.get(path, headers=owner).json()] == [tag_id]
    tag_path = f"/api/staff/tournaments/{tournament_id}/tags/{tag_id}"
    assert client.delete(tag_path, headers=owner).status_code == 403
    assert client.delete(tag_path, headers=admin).status_code == 409
    staff_path = f"/api/staff/tournaments/{tournament_id}/registrations/{number}/tags"
    assert client.patch(staff_path, headers=admin, json={"tag_ids": []}).status_code == 200
    assert client.delete(tag_path, headers=admin).status_code == 204


def test_tag_editing_closes_after_inclusive_deadline_and_staff_can_still_edit(
    setup, monkeypatch
):
    client, key, session, _ = setup
    admin = _headers(key, role="admin")
    owner = _headers(key)
    tournament_id = _create_event(client, key)
    response = client.post(
        f"/api/staff/tournaments/{tournament_id}/tags",
        headers=admin,
        json={"name": "Tag", "eligibility_description": "Criteria"},
    )
    tag_id = response.json()["id"]
    response = _post_registration(client, tournament_id, owner)
    number = response.json()["registration_number"]
    path = f"/api/tournaments/{tournament_id}/registrations/{number}/tags"
    staff_path = f"/api/staff/tournaments/{tournament_id}/registrations/{number}/tags"
    monkeypatch.setattr(tournament_local_dates, "get_current_local_calendar_date", lambda: date(2026, 10, 31))
    assert client.patch(path, headers=owner, json={"tag_ids": [tag_id]}).status_code == 200
    monkeypatch.setattr(tournament_local_dates, "get_current_local_calendar_date", lambda: date(2026, 11, 1))
    assert client.patch(path, headers=owner, json={"tag_ids": []}).status_code == 409
    assert client.patch(staff_path, headers=admin, json={"tag_ids": []}).status_code == 200
    monkeypatch.setattr(tournament_local_dates, "get_current_local_calendar_date", lambda: date(2026, 10, 19))
    tournament = session.get(Tournament, tournament_id)
    tournament.is_registration_closed = True
    session.flush()
    assert client.patch(path, headers=owner, json={"tag_ids": [tag_id]}).status_code == 409
    assert client.patch(staff_path, headers=admin, json={"tag_ids": [tag_id]}).status_code == 200


def test_owner_corrects_registration_without_changing_evidence_or_identity(setup, monkeypatch):
    from app.tournaments.registrations.schemas import RegistrationUpdate

    client, key, session, _ = setup
    event_id = _create_event(client, key)
    owner = _headers(key)
    other = _headers(key, email="other@example.test")
    created = _post_registration(client, event_id, owner)
    assert created.status_code == 201
    number = created.json()["registration_number"]
    path = f"/api/tournaments/{event_id}/registrations/{number}"
    details = {key: value for key, value in created.json().items() if key in RegistrationUpdate.model_fields}
    details["full_name"] = "Corrected name"
    details["birth_date"] = "2010-01-01"
    monkeypatch.setattr(tournament_local_dates, "get_current_local_calendar_date", lambda: date(2026, 12, 1))
    assert client.patch(path, headers=other, json=details).status_code == 404
    assert client.patch(path, headers=owner, json={**details, "registration_status": "confirmed"}).status_code == 422
    updated = client.patch(path, headers=owner, json=details)
    assert updated.status_code == 200, updated.text
    assert updated.json()["full_name"] == "Corrected name"
    assert updated.json()["parental_consent_required"] is True
    registrations_path = f"/api/staff/tournaments/{event_id}/registrations"
    assert client.get(registrations_path, headers=_headers(key, role="admin")).json()[0]["parental_consent_required"] is True
    assert updated.json()["registration_status"] == created.json()["registration_status"]
    assert updated.json()["accepted_at"] == created.json()["accepted_at"]
    stored = session.scalar(select(TournamentRegistration).where(TournamentRegistration.registration_number == number))
    assert len(stored.acceptances) == 1
    stored.registration_status = "cancelled"
    session.flush()
    assert client.get(registrations_path, headers=_headers(key, role="admin")).json()[0]["parental_consent_required"] is False
    assert client.patch(path, headers=owner, json=details).status_code == 409
    details["full_name"] = "Staff correction"
    staff = client.patch(path, headers=_headers(key, role="admin"), json=details)
    assert staff.status_code == 200
    assert staff.json()["full_name"] == "Staff correction"
    assert "staff_safety_note" not in staff.json()


def test_registration_correction_rejects_duplicate_document_and_preserves_previous_values(setup):
    from app.tournaments.registrations.schemas import RegistrationUpdate

    client, key, _, _ = setup
    event_id = _create_event(client, key)
    first = _headers(key)
    second = _headers(key, email="second@example.test")
    assert _post_registration(client, event_id, first).status_code == 201
    created = _post_registration(client, event_id, second, _registration(email="second@example.test", document="OTHER"))
    assert created.status_code == 201
    details = {key: value for key, value in created.json().items() if key in RegistrationUpdate.model_fields}
    details["identity_document_number"] = "ab.123"
    path = f"/api/tournaments/{event_id}/registrations/{created.json()['registration_number']}"
    assert client.patch(path, headers=second, json=details).status_code == 409
    assert client.get(path, headers=second).json()["identity_document_number"] == "OTHER"


def test_registration_patch_keeps_omitted_fields_and_clears_explicit_nulls(setup):
    client, key, _, _ = setup
    event_id = _create_event(client, key)
    owner = _headers(key)
    created = _post_registration(client, event_id, owner, _registration(club="School", social_name="Nick")).json()
    path = f"/api/tournaments/{event_id}/registrations/{created['registration_number']}"

    changed = client.patch(path, headers=owner, json={"city": "  New City  "})

    assert changed.status_code == 200, changed.text
    assert changed.json()["city"] == "New City"
    assert changed.json()["club"] == "School"
    assert changed.json()["social_name"] == "Nick"
    cleared = client.patch(path, headers=owner, json={"club": None})
    assert cleared.json()["club"] is None
    assert cleared.json()["city"] == "New City"

    for changes, location in (
        ({"full_name": None}, ["body", "full_name"]),
        ({"previous_tournament_count": None}, ["body", "previous_tournament_count"]),
        # Practice duration and start year are only invalid when both end up empty.
        ({"hema_experience_description": None}, None),
    ):
        rejected = client.patch(path, headers=owner, json=changes)
        assert rejected.status_code == 422, rejected.text
        detail = rejected.json()["detail"]
        if location is None:
            assert detail == "HEMA practice duration or start year is required"
        else:
            assert detail[0]["loc"] == location
    assert client.patch(path, headers=owner, json={"hema_started_year": 2020, "hema_experience_description": None}).status_code == 200
    assert client.get(path, headers=owner).json()["full_name"] == "Fixture Competitor"


def test_personal_registration_list_is_owner_scoped_across_tournaments_even_for_admin(setup):
    client, key, session, _ = setup
    owner_id, other_id = uuid4(), uuid4()
    owner = _headers(key, user_id=owner_id)
    admin_owner = _headers(key, user_id=owner_id, role="admin")
    other = _headers(key, user_id=other_id, email="other@example.test")
    first, second = _create_event(client, key), _create_event(client, key)
    first_registration = _post_registration(client, first, owner)
    second_registration = _post_registration(client, second, owner)
    assert first_registration.status_code == second_registration.status_code == 201
    other_registration = _post_registration(client, first, other, _registration(email="other@example.test", document="other"))
    assert other_registration.status_code == 201
    row = session.scalar(select(TournamentRegistration).where(TournamentRegistration.registration_number == first_registration.json()["registration_number"]))
    row.registration_status = "cancelled"
    session.flush()
    assert client.get("/api/tournaments/registrations").status_code == 401
    response = client.get("/api/tournaments/registrations", headers=owner)
    assert response.status_code == 200
    results = response.json()
    assert client.get("/api/tournaments/registrations", headers=admin_owner).json() == results
    assert {item["registration_number"] for item in results} == {first_registration.json()["registration_number"], second_registration.json()["registration_number"]}
    assert {item["registration_status"] for item in results} == {"cancelled", "awaiting_payment"}
    assert all(set(item) == {"tournament_id", "tournament_name", "registration_number", "registration_status"} for item in results)
    assert len(client.get("/api/tournaments/registrations", headers=other).json()) == 1
    assert client.get("/api/tournaments/registrations", headers=_headers(key)).json() == []


def test_registration_read_services_enforce_ownership_and_staff_projection(setup):
    from app.auth.models import User
    from app.tournaments.exceptions import RegistrationResourceNotFoundError
    from app.tournaments.registrations.services.tournament_registrations import (
        list_tournament_registrations,
        read_tournament_registration,
    )

    client, key, session, _ = setup
    event_id = _create_event(client, key)
    owner_id = uuid4()
    response = _post_registration(client, event_id, _headers(key, user_id=owner_id))
    number = response.json()["registration_number"]
    owner = User(id=owner_id)
    stranger = User(id=uuid4())
    admin = User(id=uuid4(), app_metadata={"karlbruder_role": "admin"})

    assert [row.registration_number for row in list_tournament_registrations(session, event_id, owner)] == [number]
    assert list_tournament_registrations(session, event_id, stranger) == []
    with pytest.raises(RegistrationResourceNotFoundError):
        read_tournament_registration(session, event_id, number, stranger)
    assert read_tournament_registration(session, event_id, number, admin).user_id == owner_id


def _publish_policy(setup, event_id, purpose, name):
    client, key, _session, storage = setup
    admin = _headers(key, role="admin")
    base = f"/api/staff/tournaments/{event_id}/policy-documents/{purpose}"
    issued = client.post(f"{base}/upload-url", headers=admin)
    assert issued.status_code == 200, issued.text
    staged_key = issued.json()["storage_key"]
    storage.objects[staged_key] = (_pdf_bytes(name.encode()), "application/pdf")
    published = client.post(
        base, headers=admin,
        json={"storage_key": staged_key, "original_file_name": name},
    )
    assert published.status_code == 201, published.text
    return published.json()["id"]


@pytest.mark.parametrize("purpose", ["rules", "cancellation_policy"])
@pytest.mark.parametrize("include_other_policy", [False, True])
def test_registration_records_displayed_policies_and_rejects_replacement(
    setup, purpose, include_other_policy
):
    """REG-AC-007: acceptances retain the displayed versions and their files."""
    from app.tournaments.models import RegistrationAcceptance
    from app.tournaments.registrations.services.registration_acceptances import CHOICE_FIELDS

    client, key, session, storage = setup
    event_id = _create_event(client, key)
    owner_id = uuid4()
    owner = _headers(key, user_id=owner_id)
    other = "cancellation_policy" if purpose == "rules" else "rules"

    def read_event():
        result = client.get(f"/api/tournaments/{event_id}", headers=owner)
        assert result.status_code == 200, result.text
        return result.json()

    first_id = _publish_policy(setup, event_id, purpose, "first.pdf")
    other_id = _publish_policy(setup, event_id, other, "other.pdf") if include_other_policy else None
    first = read_event()
    policies = first["acceptance_content"]["en"]["policies"]
    assert policies[purpose]["document"]["version_id"] == first_id
    other_document = {"version_id": other_id, "original_file_name": "other.pdf", "content_type": "application/pdf", "title": "Rules" if other == "rules" else "Cancellation policy"}
    assert policies[other]["document"] == (other_document if include_other_policy else None)

    second_id = _publish_policy(setup, event_id, purpose, "second.pdf")
    stale = _post_registration(client, event_id, owner, _registration(
        acceptance_language="en", acceptance_token=first["acceptance_tokens"]["en"],
    ))
    assert stale.status_code == 409
    assert stale.json()["detail"] == "Registration terms changed; refresh before accepting"
    assert session.scalar(select(func.count()).select_from(TournamentRegistration)) == 0
    assert session.scalar(select(func.count()).select_from(RegistrationAcceptance)) == 0

    refreshed = read_event()
    assert refreshed["acceptance_content"]["en"]["policies"][purpose]["document"] == {
        "version_id": second_id, "original_file_name": "second.pdf", "content_type": "application/pdf",
        "title": "Rules" if purpose == "rules" else "Cancellation policy",
    }
    created = _post_registration(client, event_id, owner, _registration(
        acceptance_language="en", acceptance_token=refreshed["acceptance_tokens"]["en"],
    ))
    assert created.status_code == 201, created.text
    acceptance = session.scalar(select(RegistrationAcceptance))
    assert acceptance.accepted_by_user_id == owner_id
    assert acceptance.language == "en"
    assert acceptance.accepted_from_ip == "testclient"
    assert acceptance.accepted_at is not None
    assert all(getattr(acceptance, name) is True for name in CHOICE_FIELDS)

    _publish_policy(setup, event_id, purpose, "third.pdf")
    session.refresh(acceptance)
    number = created.json()["registration_number"]
    saved = client.get(f"/api/tournaments/{event_id}/registrations/{number}", headers=owner)
    assert saved.status_code == 200, saved.text
    for policy, version_id in ((purpose, second_id), (other, other_id)):
        assert saved.json()[f"{policy}_version_id"] == version_id
        assert getattr(acceptance, f"{policy}_version_id") == version_id

    downloaded = client.get(
        f"/api/tournaments/{event_id}/policy-documents/{purpose}/{second_id}/download-url",
        headers=owner,
    )
    assert downloaded.status_code == 200, downloaded.text
    storage_key = downloaded.json()["download_url"].removeprefix("https://mock.example/download/")
    assert storage.objects[storage_key][0] == _pdf_bytes(b"second.pdf")


def test_engine_migration_preserves_club_when_renaming_registration_field(setup):
    """A registration keeps its affiliation across the master and engine schemas."""
    from alembic import command
    from alembic.config import Config
    from sqlalchemy import text

    client, key, session, _ = setup
    event = _create_event(client, key)
    response = _post_registration(client, event, _headers(key), _registration(club="Fixture Club"))
    assert response.status_code == 201, response.text

    connection = session.connection()
    config = Config()
    config.set_main_option("script_location", "alembic")
    config.attributes["connection"] = connection

    command.downgrade(config, "7413b618a82b")
    assert connection.scalar(text(
        "SELECT school_or_team_name FROM public.tournament_registrations"
    )) == "Fixture Club"
    connection.execute(text(
        "UPDATE public.tournament_registrations SET school_or_team_name = 'Updated Club'"
    ))
    command.upgrade(config, "head")
    assert connection.scalar(text("SELECT club FROM public.tournament_registrations")) == "Updated Club"


def test_policy_migration_preserves_earlier_acceptances_and_uploads(setup):
    """PRIV-003/009: remove obsolete columns and keep earlier evidence and files."""
    from alembic import command
    from alembic.config import Config
    from sqlalchemy import inspect, text

    client, key, session, storage = setup
    legacy_event = _create_event(client, key)
    without_documents = _post_registration(client, legacy_event, _headers(key))
    assert without_documents.status_code == 201, without_documents.text
    assert without_documents.json()["rules_version_id"] is None
    assert without_documents.json()["cancellation_policy_version_id"] is None

    event = _create_event(client, key)
    rules = _publish_policy(setup, event, "rules", "rules.pdf")
    policy = _publish_policy(setup, event, "cancellation_policy", "policy.pdf")
    current_rules = _publish_policy(setup, event, "rules", "rules-current.pdf")

    connection = session.connection()
    config = Config()
    config.set_main_option("script_location", "alembic")
    config.attributes["connection"] = connection
    command.downgrade(config, "b487cdbc2f81")

    connection.execute(text("""
        UPDATE public.tournaments
        SET rules_text = 'Old rules', rules_url = 'https://example.test/rules',
            cancellation_policy_text = 'Old policy',
            cancellation_policy_url = 'https://example.test/policy'
        WHERE id = :id
    """), {"id": legacy_event})

    acceptance_sql = text("SELECT * FROM public.registration_acceptances")
    acceptance = dict(connection.execute(acceptance_sql).mappings().one())
    assert "rules_version_id" not in acceptance
    assert "cancellation_policy_version_id" not in acceptance

    tables = ("tournament_documents", "tournament_document_versions", "archived_files", "stored_files")
    before = {
        table: connection.execute(text(f"SELECT * FROM public.{table} ORDER BY id")).all()
        for table in tables
    }
    command.upgrade(config, "head")
    assert dict(connection.execute(acceptance_sql).mappings().one()) == {
        **acceptance, "rules_version_id": None, "cancellation_policy_version_id": None,
    }
    columns = {
        column["name"]
        for column in inspect(connection).get_columns("tournaments", schema="public")
    }
    assert columns.isdisjoint({
        "rules_text", "rules_url", "cancellation_policy_text", "cancellation_policy_url",
    })
    for table, rows in before.items():
        after = connection.execute(text(f"SELECT * FROM public.{table} ORDER BY id")).all()
        if table == "tournament_documents":
            assert [tuple(row) for row in after] == [(*row, True, False) for row in rows]
        else:
            assert after == rows

    owner = _headers(key)
    # Existing master tournaments receive their discipline through manual setup.
    from app.tournaments.configuration.services.bracket_settings import replace_bracket_settings
    replace_bracket_settings(session,session.get(Tournament,event),{"disciplines":[{"discipline":"longsword"}]})
    with_documents = _post_registration(client, event, owner)
    assert with_documents.status_code == 201, with_documents.text
    assert with_documents.json()["rules_version_id"] == current_rules
    assert with_documents.json()["cancellation_policy_version_id"] == policy

    download = client.get(
        f"/api/tournaments/{event}/policy-documents/rules/{rules}/download-url",
        headers=owner,
    )
    assert download.status_code == 200, download.text
    archive_key = download.json()["download_url"].removeprefix("https://mock.example/download/")
    assert storage.objects[archive_key][0] == _pdf_bytes(b"rules.pdf")
