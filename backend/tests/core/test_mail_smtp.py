"""COM-007/008: authenticated TLS delivery with bounded calls and safe failures."""

import smtplib
from unittest.mock import patch

import pytest

from app.core.mail import MailDeliveryError, MailFile, MailUnavailableError, SmtpMailSender, validate_mail_size


def _sender(enabled=True):
    return SmtpMailSender(
        enabled, "smtp.example.test", 587, "fixture-user", "fixture-password", 3
    )


def test_size_validation_checks_encoded_mime(monkeypatch):
    monkeypatch.setattr("app.core.mail.MAX_MIME_BYTES", 1000)
    with pytest.raises(ValueError, match="size limit"):
        validate_mail_size(from_address="staff@example.test", subject="Notice", body="body", html_body=None,
                           files=(MailFile("a.pdf", "application/pdf", b"a" * 800),))


def test_sender_uses_starttls_auth_timeout_and_plain_text_without_attachments():
    with patch("app.core.mail.smtplib.SMTP") as transport:
        smtp = transport.return_value.__enter__.return_value
        smtp.send_message.return_value = {}
        _sender().send(from_address="Suporte Karlbrüder <no-reply@karlbruder.com.br>", 
            recipient="current@example.test",
            subject="Inscrição T1",
            body="Lista de espera",
        )
        transport.assert_called_once_with("smtp.example.test", 587, timeout=3)
        smtp.starttls.assert_called_once()
        smtp.login.assert_called_once_with("fixture-user", "fixture-password")
        assert [call[0] for call in smtp.method_calls] == [
            "starttls",
            "login",
            "send_message",
        ]
        message = smtp.send_message.call_args.args[0]
        assert str(message["From"]) == "Suporte Karlbrüder <no-reply@karlbruder.com.br>"
        assert message["To"] == "current@example.test"
        assert message.get_content_type() == "text/plain"
        assert list(message.iter_attachments()) == []
        assert "Lista de espera" in message.get_content()


def test_formatted_mail_includes_plain_text_and_html_alternatives():
    with patch("app.core.mail.smtplib.SMTP") as transport:
        smtp = transport.return_value.__enter__.return_value
        smtp.send_message.return_value = {}
        _sender().send(
            from_address="staff@example.test",
            recipient="athlete@example.test",
            subject="Aviso",
            body="Olá atleta",
            html_body="<p>Olá <strong>atleta</strong></p>",
        )
        message = smtp.send_message.call_args.args[0]
        assert message.get_content_type() == "multipart/alternative"
        plain, formatted = list(message.iter_parts())
        assert plain.get_content_type() == "text/plain"
        assert plain.get_content().strip() == "Olá atleta"
        assert formatted.get_content_type() == "text/html"
        assert formatted.get_content().strip() == "<p>Olá <strong>atleta</strong></p>"


@pytest.mark.parametrize(
    "failure",
    [
        TimeoutError(),
        smtplib.SMTPAuthenticationError(535, b"secret"),
        smtplib.SMTPException("private"),
    ],
)
def test_transport_failures_become_sanitized_delivery_errors(failure):
    with patch("app.core.mail.smtplib.SMTP", side_effect=failure):
        with pytest.raises(MailDeliveryError, match="Application mail delivery failed"):
            _sender().send(from_address="Suporte Karlbrüder <no-reply@karlbruder.com.br>", 
                recipient="current@example.test", subject="Subject", body="Body"
            )


def test_disabled_delivery_does_not_open_transport():
    with patch("app.core.mail.smtplib.SMTP") as transport:
        with pytest.raises(MailUnavailableError):
            _sender(False).send(from_address="Suporte Karlbrüder <no-reply@karlbruder.com.br>", 
                recipient="current@example.test", subject="Subject", body="Body"
            )
        transport.assert_not_called()


@pytest.mark.parametrize(
    "recipient",
    ["missing", "bad\nBcc: hidden@example.test", "Name <person@example.test>"],
)
def test_invalid_recipient_never_opens_transport(recipient):
    with patch("app.core.mail.smtplib.SMTP") as transport:
        with pytest.raises(MailDeliveryError):
            _sender().send(from_address="Suporte Karlbrüder <no-reply@karlbruder.com.br>", recipient=recipient, subject="Subject", body="Body")
        transport.assert_not_called()


def test_refused_recipient_is_a_failed_delivery():
    with patch("app.core.mail.smtplib.SMTP") as transport:
        transport.return_value.__enter__.return_value.send_message.return_value = {
            "current@example.test": (550, b"refused")
        }
        with pytest.raises(MailDeliveryError):
            _sender().send(from_address="Suporte Karlbrüder <no-reply@karlbruder.com.br>", 
                recipient="current@example.test", subject="Subject", body="Body"
            )


@pytest.mark.parametrize("stage", ["starttls", "login", "send_message"])
def test_smtp_stage_failures_are_isolated_and_connection_is_closed(stage):
    with patch("app.core.mail.smtplib.SMTP") as transport:
        smtp = transport.return_value.__enter__.return_value
        getattr(smtp, stage).side_effect = smtplib.SMTPException("private transport detail")
        with pytest.raises(MailDeliveryError):
            _sender().send(from_address="Suporte Karlbrüder <no-reply@karlbruder.com.br>", recipient="current@example.test", subject="Subject", body="Body")
        transport.return_value.__exit__.assert_called_once()
        if stage == "starttls":
            smtp.login.assert_not_called()
        if stage != "send_message":
            smtp.send_message.assert_not_called()


def test_sender_uses_the_explicit_from_address():
    with patch("app.core.mail.smtplib.SMTP") as transport:
        smtp = transport.return_value.__enter__.return_value
        smtp.send_message.return_value = {}
        _sender().send(from_address="Event Support <event@example.test>", recipient="current@example.test", subject="Subject", body="Body")
        assert str(smtp.send_message.call_args.args[0]["From"]) == "Event Support <event@example.test>"


def test_authentication_failure_preserves_cause_and_smtp_diagnostics():
    with patch("app.core.mail.smtplib.SMTP") as transport:
        smtp = transport.return_value.__enter__.return_value
        smtp.login.side_effect = smtplib.SMTPAuthenticationError(535, b"private credentials")
        with pytest.raises(MailDeliveryError) as caught:
            _sender().send(from_address="support@example.test", recipient="current@example.test", subject="Subject", body="Body")
    assert caught.value.stage == "authenticate"
    assert caught.value.smtp_code == 535
    assert "private" not in str(caught.value)
    assert str(caught.value.__cause__) == "(535, b'private credentials')"


def test_local_plaintext_delivery_skips_tls_and_authentication():
    sender = SmtpMailSender(True, "mailpit", 1025, None, None, 5, starttls_enabled=False)
    with patch("app.core.mail.smtplib.SMTP") as transport:
        smtp = transport.return_value.__enter__.return_value
        smtp.send_message.return_value = {}
        sender.send(from_address="Suporte <sender@example.test>", recipient="current@example.test",
                    subject="Inscrição", body="Ilegível: https://example.test/?number=A%2B1")
        smtp.starttls.assert_not_called()
        smtp.login.assert_not_called()
        smtp.send_message.assert_called_once()
        assert "Ilegível" in smtp.send_message.call_args.args[0].get_content()
        transport.return_value.__exit__.assert_called_once()



def test_media_mail_keeps_plain_alternative_and_embeds_matching_content_id():
    with patch("app.core.mail.smtplib.SMTP") as transport:
        smtp = transport.return_value.__enter__.return_value
        smtp.send_message.return_value = {}
        _sender().send(
            from_address="staff@example.test",
            recipient="athlete@example.test",
            subject="Aviso",
            body="Olá atleta [Marca]",
            html_body='<p>Olá atleta <img src="cid:fixture@karlbruder.com"></p>',
            files=(
                MailFile("marca.png", "image/png", b"fixture image bytes", "fixture@karlbruder.com"),
                MailFile("regras.pdf", "application/pdf", b"fixture pdf bytes"),
            ),
        )
        message = smtp.send_message.call_args.args[0]
        assert message.get_content_type() == "multipart/mixed"
        alternative, attachment = list(message.iter_parts())
        assert alternative.get_content_type() == "multipart/alternative"
        plain, related = list(alternative.iter_parts())
        assert plain.get_content().strip() == "Olá atleta [Marca]"
        assert related.get_content_type() == "multipart/related"
        html, image = list(related.iter_parts())
        assert f'cid:{image["Content-ID"][1:-1]}' in html.get_content()
        assert image.get_content_type() == "image/png"
        assert image.get_content_disposition() == "inline"
        assert image.get_payload(decode=True) == b"fixture image bytes"
        assert attachment.get_filename() == "regras.pdf"
        assert attachment.get_content_type() == "application/pdf"
        assert attachment.get_content_disposition() == "attachment"
        assert attachment.get_payload(decode=True) == b"fixture pdf bytes"
