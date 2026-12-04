"""Tests for the S3 file storage client."""

from io import BytesIO
from unittest.mock import MagicMock, patch
from urllib.parse import urlparse

import pytest
from botocore.exceptions import ClientError

from app.core.files import FileStorage, FileStorageError, get_file_storage
from app.core.files.storage import build_s3_client
from config.test import TestSettings as BackendTestSettings


def test_store_file_puts_the_object_in_the_configured_bucket():
    s3_client = MagicMock()
    storage = FileStorage(
        bucket_name="kb-local-bucket",
        endpoint_url="http://ministack:4566",
        s3_client=s3_client,
    )

    storage.store_file(
        storage_key="tournaments/1/registrations/2/parental_consent_form/uuid",
        body=b"pdf-bytes",
        content_type="application/pdf",
    )

    s3_client.put_object.assert_called_once_with(
        Bucket="kb-local-bucket",
        Key="tournaments/1/registrations/2/parental_consent_form/uuid",
        Body=b"pdf-bytes",
        ContentType="application/pdf",
    )


def test_read_file_returns_body_and_content_type():
    body_stream = BytesIO(b"stored-bytes")
    s3_client = MagicMock()
    s3_client.get_object.return_value = {
        "Body": body_stream,
        "ContentType": "image/png",
    }
    storage = FileStorage(
        bucket_name="kb-local-bucket",
        endpoint_url=None,
        s3_client=s3_client,
    )

    body, content_type = storage.read_file("proof-key")

    assert body == b"stored-bytes"
    assert content_type == "image/png"


def test_delete_file_removes_the_object():
    s3_client = MagicMock()
    storage = FileStorage(
        bucket_name="kb-local-bucket",
        endpoint_url=None,
        s3_client=s3_client,
    )

    storage.delete_file("proof-key")

    s3_client.delete_object.assert_called_once_with(
        Bucket="kb-local-bucket",
        Key="proof-key",
    )


def test_storage_methods_wrap_boto_errors_as_file_storage_error():
    s3_client = MagicMock()
    s3_client.put_object.side_effect = ClientError(
        {"Error": {"Code": "InternalError", "Message": "failed"}},
        "PutObject",
    )
    storage = FileStorage(
        bucket_name="kb-local-bucket",
        endpoint_url=None,
        s3_client=s3_client,
    )

    with pytest.raises(FileStorageError, match="Failed to store file"):
        storage.store_file("key", b"data", "text/plain")


def test_file_storage_creates_presigned_put_and_get_urls():
    s3_client = MagicMock()
    s3_client.generate_presigned_url.side_effect = ["put-url", "get-url"]
    storage = FileStorage(
        bucket_name="kb-local-bucket",
        endpoint_url=None,
        s3_client=s3_client,
    )

    put_url = storage.create_presigned_put_url(
        "staging/key",
        content_type="application/pdf",
        expires_in=900,
    )
    get_url = storage.create_presigned_get_url("final/key", expires_in=600)

    assert put_url == "put-url"
    assert get_url == "get-url"
    assert s3_client.generate_presigned_url.call_count == 2


@patch("app.core.files.storage.build_s3_client")
def test_file_storage_delegates_client_creation_to_build_s3_client(build_s3_client):
    build_s3_client.return_value = MagicMock()
    FileStorage(
        bucket_name="kb-local-bucket",
        endpoint_url="http://ministack:4566",
    )

    build_s3_client.assert_called_once_with(endpoint_url="http://ministack:4566")


@patch("app.core.files.storage.boto3.client")
def test_build_s3_client_uses_path_style_addressing_for_a_local_endpoint(boto3_client):
    build_s3_client(endpoint_url="http://ministack:4566")

    _, kwargs = boto3_client.call_args
    assert kwargs["endpoint_url"] == "http://ministack:4566"
    assert kwargs["config"].s3["addressing_style"] == "path"


def test_cloud_presigned_urls_use_the_bucket_regional_hostname(monkeypatch):
    """Sign both browser operations for the regional host to avoid redirects."""
    monkeypatch.setattr("app.core.files.storage.IS_LOCAL_ENV", False)
    monkeypatch.setattr("app.core.files.storage.AWS_REGION", "us-east-2")
    monkeypatch.setenv("AWS_ACCESS_KEY_ID", "test")
    monkeypatch.setenv("AWS_SECRET_ACCESS_KEY", "test")
    storage = FileStorage(bucket_name="kb-dev-test-bucket", endpoint_url=None)

    upload_url = storage.create_presigned_put_url(
        "staging/key", content_type="application/octet-stream", expires_in=60
    )
    download_url = storage.create_presigned_get_url("final/key", expires_in=60)

    assert urlparse(upload_url).hostname == "kb-dev-test-bucket.s3.us-east-2.amazonaws.com"
    assert urlparse(download_url).hostname == "kb-dev-test-bucket.s3.us-east-2.amazonaws.com"


def test_presigned_url_uses_the_browser_endpoint_while_object_calls_stay_on_the_server(
    monkeypatch,
):
    monkeypatch.setenv("AWS_ACCESS_KEY_ID", "test")
    monkeypatch.setenv("AWS_SECRET_ACCESS_KEY", "test")
    storage = FileStorage(
        bucket_name="kb-local-bucket",
        endpoint_url="http://ministack:4566",
        browser_endpoint_url="http://localhost:4566",
    )

    put_url = storage.create_presigned_put_url(
        "staging/key",
        content_type="application/pdf",
        expires_in=60,
    )
    get_url = storage.create_presigned_get_url("final/key", expires_in=60)

    assert urlparse(put_url).hostname in {"localhost", "127.0.0.1"}
    assert urlparse(get_url).hostname in {"localhost", "127.0.0.1"}
    assert storage._s3_client.meta.endpoint_url == "http://ministack:4566"
    assert "ministack" not in put_url
    assert "ministack" not in get_url


def test_presigned_urls_use_the_server_client_when_no_browser_endpoint_is_set():
    s3_client = MagicMock()
    s3_client.generate_presigned_url.return_value = (
        "https://s3.amazonaws.com/kb-prod-bucket/key"
    )
    storage = FileStorage(
        bucket_name="kb-prod-bucket",
        endpoint_url=None,
        s3_client=s3_client,
    )

    storage.create_presigned_put_url(
        "staging/key",
        content_type="application/pdf",
        expires_in=60,
    )

    s3_client.generate_presigned_url.assert_called_once()


def test_get_file_storage_passes_settings_to_the_client_builder(monkeypatch):
    monkeypatch.setattr(
        "app.core.files.storage.settings",
        BackendTestSettings(
            S3_BUCKET_NAME="kb-local-bucket",
            S3_ENDPOINT_URL="http://ministack:4566",
        ),
    )

    with patch("app.core.files.storage.build_s3_client") as build_s3_client:
        build_s3_client.return_value = MagicMock()
        get_file_storage()

    build_s3_client.assert_called_once_with(endpoint_url="http://ministack:4566")


@patch("app.core.files.storage.build_s3_client")
def test_get_file_storage_signs_browser_urls_with_the_browser_endpoint(
    build_s3_client, monkeypatch
):
    monkeypatch.setattr(
        "app.core.files.storage.settings",
        BackendTestSettings(
            S3_BUCKET_NAME="kb-local-bucket",
            S3_ENDPOINT_URL="http://ministack:4566",
            S3_BROWSER_ENDPOINT_URL="http://localhost:4566",
        ),
    )
    build_s3_client.return_value = MagicMock()
    build_s3_client.return_value.get_bucket_location.return_value = {"LocationConstraint": "us-east-2"}

    get_file_storage()

    assert [call.kwargs for call in build_s3_client.call_args_list] == [
        {"endpoint_url": "http://ministack:4566"},
        {"endpoint_url": "http://localhost:4566", "region_name": "us-east-2"},
    ]


def test_archived_html_download_uses_an_attachment_disposition():
    s3_client = MagicMock()
    storage = FileStorage(bucket_name="fixture", endpoint_url=None, s3_client=s3_client)
    storage.create_presigned_get_url(
        "archive-key", expires_in=900, download_name="rules.txt"
    )
    assert (
        s3_client.generate_presigned_url.call_args.kwargs["Params"][
            "ResponseContentDisposition"
        ]
        == 'attachment; filename="rules.txt"'
    )


@patch("app.core.files.storage.build_s3_client")
def test_local_browser_signing_uses_the_persisted_bucket_region(build_client, monkeypatch):
    """Avoid redirects when the emulator created its bucket in another region."""
    monkeypatch.setattr("app.core.files.storage.IS_LOCAL_ENV", True)
    monkeypatch.setattr("app.core.files.storage.settings.S3_ENDPOINT_URL", "http://ministack:4566")
    monkeypatch.setattr("app.core.files.storage.settings.S3_BROWSER_ENDPOINT_URL", "http://localhost:4566")
    internal, browser = MagicMock(), MagicMock()
    internal.get_bucket_location.return_value = {"LocationConstraint": None}
    build_client.side_effect = [internal, browser]
    storage = get_file_storage()
    storage.create_presigned_put_url("proof.pdf", content_type="application/pdf", expires_in=60)
    assert build_client.call_args_list[-1].kwargs == {
        "endpoint_url": "http://localhost:4566", "region_name": "us-east-1",
    }
    browser.generate_presigned_url.assert_called_once()
