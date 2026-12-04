"""Enabled mail must have coherent configuration before network use."""

import pytest
from pydantic import ValidationError

from config.test import TestSettings as Settings


@pytest.mark.parametrize(
    "name", ["SMTP_HOST", "SMTP_USERNAME", "SMTP_PASSWORD", "APP_BASE_URL"]
)
def test_enabled_mail_rejects_missing_required_configuration(name):
    with pytest.raises(ValidationError):
        values = dict(
            SMTP_ENABLED=True,
            SMTP_STARTTLS_ENABLED=True,
            SMTP_HOST="smtp.example.test",
            SMTP_USERNAME="fixture",
            SMTP_PASSWORD="fixture",
            APP_BASE_URL="https://app.example.test",
        )
        values[name] = None
        Settings(_env_file=None, **values)


@pytest.mark.parametrize(
    "origin",
    [
        "https://user:secret@example.test",
        "https://example.test/path",
        "https://example.test?x=1",
        "https://example.test/#fragment",
    ],
)
def test_application_url_rejects_credentials_paths_and_queries(origin):
    with pytest.raises(ValidationError):
        Settings(_env_file=None, APP_BASE_URL=origin)


def test_enabled_starttls_rejects_the_implicit_tls_port():
    with pytest.raises(ValidationError, match="SMTP uses STARTTLS"):
        Settings(
            _env_file=None,
            SMTP_ENABLED=True,
            SMTP_STARTTLS_ENABLED=True,
            SMTP_HOST="smtp.example.test",
            SMTP_USERNAME="fixture",
            SMTP_PASSWORD="fixture",
            SMTP_PORT=465,
            APP_BASE_URL="https://app.example.test",
        )


@pytest.mark.parametrize("sender", ["", "invalid", "a@example.test, b@example.test", "Support <a@example.test>\nBcc: b@example.test"])
def test_sender_setting_rejects_invalid_or_multiple_addresses(sender):
    with pytest.raises(ValidationError):
        Settings(_env_file=None, SMTP_FROM=sender)



def test_local_mailpit_accepts_plaintext_without_credentials():
    settings = Settings(_env_file=None, SMTP_ENABLED=True, SMTP_HOST="mailpit", SMTP_PORT=1025,
                        SMTP_STARTTLS_ENABLED=False, SMTP_USERNAME=None, SMTP_PASSWORD=None)
    assert settings.SMTP_STARTTLS_ENABLED is False
    assert settings.SMTP_USERNAME is None and settings.SMTP_PASSWORD is None


@pytest.mark.parametrize("username,password", [("user", None), (None, "pass"), ("", ""), (" ", "pass"), ("user", " ")])
def test_local_mail_rejects_partial_or_blank_credentials(username, password):
    with pytest.raises(ValidationError):
        Settings(_env_file=None, SMTP_ENABLED=True, SMTP_HOST="mailpit", SMTP_STARTTLS_ENABLED=False,
                 SMTP_USERNAME=username, SMTP_PASSWORD=password)


def test_tls_mail_requires_credentials_in_local_settings():
    with pytest.raises(ValidationError, match="username and password"):
        Settings(_env_file=None, SMTP_ENABLED=True, SMTP_HOST="smtp.example.test",
                 SMTP_STARTTLS_ENABLED=True, SMTP_USERNAME=None, SMTP_PASSWORD=None)


@pytest.mark.parametrize("host,base", [(None, "http://localhost:5173"), (" ", "http://localhost:5173"), ("mailpit", None)])
def test_local_mail_requires_host_and_application_origin(host, base):
    with pytest.raises(ValidationError):
        Settings(_env_file=None, SMTP_ENABLED=True, SMTP_HOST=host, SMTP_STARTTLS_ENABLED=False,
                 SMTP_USERNAME=None, SMTP_PASSWORD=None, APP_BASE_URL=base)


def test_enabled_starttls_requires_credentials_in_base_settings():
    from config.settings.email import EmailSettings

    values = dict(_env_file=None, SMTP_ENABLED=True, SMTP_HOST="smtp.example.test",
                  APP_BASE_URL="https://app.example.test")
    with pytest.raises(ValidationError, match="username and password"):
        EmailSettings(**values)


@pytest.mark.parametrize("environment_class", ["local", "test"])
def test_local_and_test_settings_default_to_mailpit(monkeypatch, environment_class):
    from config.local import LocalSettings

    for name in ("SMTP_ENABLED", "SMTP_HOST", "SMTP_PORT", "SMTP_STARTTLS_ENABLED",
                 "SMTP_USERNAME", "SMTP_PASSWORD"):
        monkeypatch.delenv(name, raising=False)
    settings_class = LocalSettings if environment_class == "local" else Settings
    configured = settings_class(
        _env_file=None, AUTH_DB_USER="fixture", AUTH_DB_PASSWORD="fixture",
        AUTH_DB_HOST="fixture", AUTH_DB_NAME="fixture",
        SUPABASE_URL="https://fixture.supabase.co", SUPABASE_SERVICE_ROLE_KEY="fixture",
        SENTRY_DSN="https://fixture@example.invalid/1",
    )
    assert configured.SMTP_ENABLED is True
    assert configured.SMTP_HOST == "mailpit"
    assert configured.SMTP_PORT == 1025
    assert configured.SMTP_STARTTLS_ENABLED is False
    assert configured.SMTP_USERNAME is None and configured.SMTP_PASSWORD is None
