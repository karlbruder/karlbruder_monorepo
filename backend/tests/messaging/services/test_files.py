"""Announcement media stays private and is sent only as reviewed."""

from io import BytesIO
from datetime import UTC, datetime, timedelta
from uuid import uuid4

import pytest
from PIL import Image
from sqlalchemy import select

from app.core.files import FileStorageError
from app.main import karlbruder_app
from app.messaging.services.files import MAX_FILE_BYTES, provide_file_storage_factory
from app.messaging.models import Message, MessageFile
from tests.messaging.services.test_dispatch import Accounts, Sender
from tests.tournaments.registrations.services.test_tournament_registrations import _headers, setup as registration_setup

BASE = "/api/staff/messaging"
_PDF_BODY = b"""%PDF-1.4
1 0 obj
<< /Type /Catalog /Pages 2 0 R >>
endobj
2 0 obj
<< /Type /Pages /Kids [3 0 R] /Count 1 >>
endobj
3 0 obj
<< /Type /Page /Parent 2 0 R /MediaBox [0 0 72 72] >>
endobj
"""
_PDF_OFFSETS = [0, *(_PDF_BODY.index(f"{i} 0 obj".encode()) for i in range(1, 4))]
PDF = (
    _PDF_BODY + b"xref\n0 4\n0000000000 65535 f \n"
    + b"".join(f"{offset:010d} 00000 n \n".encode() for offset in _PDF_OFFSETS[1:])
    + f"trailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n{len(_PDF_BODY)}\n%%EOF\n".encode()
)


@pytest.fixture
def media_setup(monkeypatch, db_session):
    resources = registration_setup.__wrapped__(monkeypatch, db_session)
    client, key, session, storage = next(resources)
    sender = Sender()
    monkeypatch.setattr(karlbruder_app.state, "account_email_reader", Accounts())
    monkeypatch.setattr(karlbruder_app.state, "mail_sender", sender)
    karlbruder_app.dependency_overrides[provide_file_storage_factory] = lambda: lambda: storage
    try:
        yield client, key, session, storage, sender
    finally:
        karlbruder_app.dependency_overrides.pop(provide_file_storage_factory, None)
        next(resources, None)


def _png():
    buffer = BytesIO()
    with Image.new("RGB", (1, 1), color="blue") as image:
        image.save(buffer, "PNG")
    return buffer.getvalue()


def _upload(client, headers, kind, name, body, mime):
    response = client.post(f"{BASE}/files", headers=headers, json={
        "name": name, "content_type": mime, "kind": kind, "size_bytes": len(body),
    })
    if response.status_code != 201:
        return response
    upload = response.json()
    storage = karlbruder_app.dependency_overrides[provide_file_storage_factory]()()
    storage.objects[upload["upload_url"].split("/upload/", 1)[1]] = (body, mime)
    return client.post(f"{BASE}/files/{upload['id']}/complete", headers=headers)


def _preview(client, headers, html="<p>Hello</p>", attachment_ids=(), recipients=()):
    ids = recipients or [uuid4()]
    return client.post(f"{BASE}/preview", headers=headers, json={
        "subject": "Aviso",
        "html": html,
        "attachment_ids": list(attachment_ids),
        "recipients": [{"user_id": str(user_id), "name": "Athlete"} for user_id in ids],
    })


def test_only_reviewed_files_are_sent_saved_and_available_in_shared_history(media_setup):
    client, key, session, _, sender = media_setup
    admin = _headers(key, user_id=uuid4(), role="admin")
    other_admin = _headers(key, user_id=uuid4(), role="admin")
    png = _png()
    image = _upload(client, admin, "inline", "imagem.png", png, "image/png")
    assert image.status_code == 200, image.text
    image = image.json()
    attachment = _upload(client, admin, "attachment", "Regras.pdf", PDF, "application/pdf")
    assert attachment.status_code == 200, attachment.text
    attachment = attachment.json()
    removed_image = _upload(client, admin, "inline", "retirada.png", png, "image/png")
    assert removed_image.status_code == 200, removed_image.text
    removed_file = _upload(client, admin, "attachment", "Retirado.pdf", PDF, "application/pdf")
    assert removed_file.status_code == 200, removed_file.text
    file_url = f"{BASE}/files/{image['id']}"
    assert client.get(file_url, headers=other_admin).status_code == 404
    assert client.get(file_url, headers=_headers(key)).status_code == 403
    assert client.get(file_url).status_code == 401
    image_read = client.get(file_url, headers=admin)
    assert image_read.content == png
    assert image_read.headers["Cache-Control"] == "private, no-store"
    assert image_read.headers["Content-Disposition"].startswith("inline;")
    assert image_read.headers["X-Content-Type-Options"] == "nosniff"

    ids = [uuid4(), uuid4()]
    preview = _preview(
        client, admin,
        f'<p><strong>Olá</strong> <span style="font-size: 18px">atleta</span></p>'
        f'<img alt="Marca" src="cid:{image["cid"]}">',
        [attachment["id"]],
        recipients=ids,
    )
    assert preview.status_code == 200, preview.text
    review = preview.json()
    assert review["files"] == [image, attachment]
    assert "<strong>Olá</strong>" in review["html"]
    assert 'style="font-size: 18px"' in review["html"]
    assert review["text"] == "Olá atleta\n [Marca]"
    assert session.scalar(select(Message)) is None
    assert sender.calls == []

    confirmed = client.post(f"{BASE}/messages", headers=admin, json={"token": review["token"]})
    assert confirmed.status_code == 200, confirmed.text
    result = confirmed.json()
    assert result["files"] == [image, attachment]
    assert [call["recipient"] for call in sender.calls] == [f"{id_}@example.test" for id_ in ids]
    for call in sender.calls:
        assert call["html_body"] == review["html"]
        assert call["body"] == review["text"]
        inline, attached = call["files"]
        assert (inline.body, inline.cid, inline.name) == (png, image["cid"], "imagem.png")
        assert (attached.body, attached.cid, attached.name) == (PDF, None, "Regras.pdf")
    replay = client.post(f"{BASE}/messages", headers=admin, json={"token": review["token"]})
    assert replay.status_code == 200
    assert replay.json() == result
    assert len(sender.calls) == 2

    shared = client.get(f"{BASE}/messages/{result['id']}", headers=other_admin)
    assert shared.json() == result
    assert client.get(file_url, headers=other_admin).content == png
    download = client.get(f"{BASE}/files/{attachment['id']}", headers=other_admin)
    assert download.headers["Content-Disposition"].startswith("attachment;")
    assert download.content == PDF
    assert client.get(f"{BASE}/files/{removed_file.json()['id']}", headers=other_admin).status_code == 404
    assert client.get(f"{BASE}/files/{removed_image.json()['id']}", headers=other_admin).status_code == 404
    assert all(session.get(MessageFile, id_).message_id is None
               for id_ in (removed_file.json()["id"], removed_image.json()["id"]))


def test_unavailable_or_wrong_kind_uploads_cannot_enter_review(media_setup):
    client, key, _, _, _ = media_setup
    admin = _headers(key, user_id=uuid4(), role="admin")
    other_admin = _headers(key, user_id=uuid4(), role="admin")
    image = _upload(client, admin, "inline", "marca.png", _png(), "image/png").json()
    path = f'<img src="cid:{image["cid"]}">'
    assert _preview(client, other_admin, path).status_code == 422
    assert _preview(client, admin, attachment_ids=[image["id"]]).status_code == 422
    assert _preview(client, admin, '<p>Notice</p><img src="https://example.test/image.png">').status_code == 422
    assert _preview(client, admin, '<p>Notice</p><img alt="untracked">').status_code == 422
    assert _preview(client, admin, "<p data-sample='ignored'>Notice</p>").json()["html"] == "<p>Notice</p>"


def test_upload_requires_admin_and_valid_supported_bytes(media_setup):
    client, key, session, storage, _ = media_setup
    png = _png()
    for headers, expected in [(None, 401), (_headers(key), 403)]:
        assert _upload(client, headers, "inline", "image.png", png, "image/png").status_code == expected
    admin = _headers(key, role="admin")
    for kind, name, body, mime, expected in [
        ("inline", "file.pdf", PDF, "application/pdf", 415),
        ("attachment", "file.pdf", b"%PDF-1.5\n", "application/pdf", 415),
        ("inline", "image.png", png[:16], "image/png", 415),
        ("inline", "image.png", png, "image/jpeg", 415),
        ("inline", "image.png", b"", "image/png", 422),
        ("attachment", "file.pdf", b"a" * (MAX_FILE_BYTES + 1), "application/pdf", 422),
        ("attachment", "file.pdf", b"a" * (MAX_FILE_BYTES + 65 * 1024), "application/pdf", 422),
    ]:
        result = _upload(client, admin, kind, name, body, mime)
        assert result.status_code == expected, result.text
        assert "detail" in result.json()
    assert all(row.sha256 is None for row in session.scalars(select(MessageFile)))


def test_storage_outage_does_not_record_or_send_unreadable_media(media_setup, monkeypatch):
    client, key, session, storage, sender = media_setup
    admin = _headers(key, user_id=uuid4(), role="admin")
    upload = _upload(client, admin, "attachment", "Regras.pdf", PDF, "application/pdf")
    assert upload.status_code == 200, upload.text
    review = _preview(client, admin, attachment_ids=[upload.json()["id"]])
    assert review.status_code == 200, review.text

    def unavailable(*args, **kwargs):
        raise FileStorageError("Storage unavailable")

    with monkeypatch.context() as patch:
        patch.setattr(storage, "read_object_bytes", unavailable)
        confirm = client.post(f"{BASE}/messages", headers=admin, json={"token": review.json()["token"]})
        assert confirm.status_code == 503
        assert not sender.calls
        assert session.scalar(select(Message)) is None

    confirm = client.post(f"{BASE}/messages", headers=admin, json={"token": review.json()["token"]})
    assert confirm.status_code == 200, confirm.text
    assert len(sender.calls) == 1


def test_draft_deletion_checks_ownership_and_never_removes_confirmed_files(media_setup):
    client, key, session, storage, _ = media_setup
    admin = _headers(key, user_id=uuid4(), role="admin")
    other = _headers(key, user_id=uuid4(), role="admin")
    draft = _upload(client, admin, "attachment", "draft.pdf", PDF, "application/pdf").json()
    path = f"{BASE}/files/{draft['id']}"
    assert client.delete(path, headers=other).status_code == 404
    assert client.delete(path, headers=_headers(key)).status_code == 403
    assert client.delete(path, headers=admin).status_code == 204
    assert session.get(MessageFile, draft["id"]) is None
    assert not storage.objects

    confirmed = _upload(client, admin, "attachment", "sent.pdf", PDF, "application/pdf").json()
    review = _preview(client, admin, attachment_ids=[confirmed["id"]]).json()
    assert client.post(f"{BASE}/messages", headers=admin, json={"token": review["token"]}).status_code == 200
    assert client.delete(f"{BASE}/files/{confirmed['id']}", headers=admin).status_code == 404
    assert client.get(f"{BASE}/files/{confirmed['id']}", headers=admin).content == PDF


def test_later_upload_cleans_expired_drafts_but_keeps_recent_files(media_setup):
    client, key, session, storage, _ = media_setup
    admin = _headers(key, user_id=uuid4(), role="admin")
    old = _upload(client, admin, "attachment", "old.pdf", PDF, "application/pdf").json()
    session.get(MessageFile, old["id"]).created_at = datetime.now(UTC) - timedelta(days=8)
    session.commit()
    recent = _upload(client, admin, "attachment", "recent.pdf", PDF, "application/pdf").json()
    session.expire_all()
    assert session.get(MessageFile, old["id"]) is None
    assert session.get(MessageFile, recent["id"]) is not None
    assert len(storage.objects) == 1


def test_completion_freezes_uploaded_bytes_and_rejects_later_storage_changes(media_setup):
    client, key, session, storage, sender = media_setup
    admin = _headers(key, user_id=uuid4(), role="admin")
    other = _headers(key, user_id=uuid4(), role="admin")
    png = _png()
    prepared = client.post(f"{BASE}/files", headers=admin, json={
        "name": "mark.png", "content_type": "image/png", "kind": "inline", "size_bytes": len(png),
    }).json()
    file_id = prepared["id"]
    path = f"{BASE}/files/{file_id}"
    assert client.get(path, headers=admin).status_code == 404
    assert client.post(f"{path}/complete", headers=other).status_code == 404
    assert client.post(f"{path}/complete", headers=admin).status_code == 503
    assert _preview(client, admin, f'<img src="cid:messaging-{file_id}@karlbruder.com">').status_code == 422
    staged_key = prepared["upload_url"].split("/upload/", 1)[1]
    storage.objects[staged_key] = (png, "image/png")
    completed = client.post(f"{path}/complete", headers=admin)
    assert completed.status_code == 200
    storage.objects[staged_key] = (b"x" * len(png), "image/png")
    assert client.post(f"{path}/complete", headers=admin).json() == completed.json()
    assert client.get(path, headers=admin).content == png
    review = _preview(client, admin, f'<img alt="Logo" src="cid:{completed.json()["cid"]}">').json()
    row = session.get(MessageFile, file_id)
    storage.objects[row.file.storage_key] = (b"x" * len(png), "image/png")
    assert client.post(f"{BASE}/messages", headers=admin, json={"token": review["token"]}).status_code == 503
    assert not sender.calls
    assert session.scalar(select(Message)) is None


def test_confirmation_rejects_changed_reviewed_file_metadata(media_setup):
    client, key, session, _, sender = media_setup
    admin = _headers(key, user_id=uuid4(), role="admin")
    file = _upload(client, admin, "attachment", "file.pdf", PDF, "application/pdf").json()
    review = _preview(client, admin, attachment_ids=[file["id"]]).json()
    session.get(MessageFile, file["id"]).file.original_file_name = "changed.pdf"
    session.commit()
    response = client.post(f"{BASE}/messages", headers=admin, json={"token": review["token"]})
    assert response.status_code == 409
    assert not sender.calls


def test_review_accepts_twenty_mib_and_rejects_larger_aggregate(media_setup):
    client, key, session, _, _ = media_setup
    admin = _headers(key, user_id=uuid4(), role="admin")
    files = [_upload(client, admin, "attachment", f"{i}.pdf", PDF, "application/pdf").json() for i in range(5)]
    for file in files[:4]:
        session.get(MessageFile, file["id"]).file.size_bytes = 5 * 1024 * 1024
    session.commit()
    assert _preview(client, admin, attachment_ids=[file["id"] for file in files[:4]]).status_code == 200
    assert _preview(client, admin, attachment_ids=[file["id"] for file in files]).status_code == 422


def test_mime_limit_failure_does_not_create_or_send_message(media_setup, monkeypatch):
    client, key, session, _, sender = media_setup
    admin = _headers(key, user_id=uuid4(), role="admin")
    file = _upload(client, admin, "attachment", "file.pdf", PDF, "application/pdf").json()
    review = _preview(client, admin, attachment_ids=[file["id"]]).json()
    monkeypatch.setattr("app.core.mail.MAX_MIME_BYTES", 100)
    response = client.post(f"{BASE}/messages", headers=admin, json={"token": review["token"]})
    assert response.status_code == 409
    assert session.scalar(select(Message)) is None
    assert not sender.calls


def test_review_keeps_email_layout_and_rejects_executable_styles(media_setup):
    client, key, _, _, _ = media_setup
    admin = _headers(key, user_id=uuid4(), role="admin")
    response = _preview(client, admin, '<table width="600" cellpadding="0"><tr><td style="padding: 12px; color: rgb(20, 30, 40); background-image: url(https://evil.test/x)"><p style="font-family: Arial, sans-serif; font-size: 18px">Schedule</p></td></tr></table>')
    assert response.status_code == 200
    html = response.json()["html"]
    assert 'width="600"' in html
    assert "padding: 12px" in html and "font-family: arial, sans-serif" in html
    assert "background-image" not in html and "evil.test" not in html
