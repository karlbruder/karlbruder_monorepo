"""Portuguese notices for committed payment-review outcomes."""

import logging
from dataclasses import dataclass
from typing import Literal
from urllib.parse import urlencode
from uuid import UUID

from app.auth.exceptions import AccountEmailReadError
from app.auth.services.account_email import AccountEmailReader
from app.core.mail import MailSender, MailDeliveryError, MailUnavailableError
from app.tournaments.services.notifications import (
    DeliveryResult,
    get_notification_delivery_result_for_error,
)
from app.tournaments.templates.email_notifications import render_tournament_email

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class PaymentReviewNotice:
    review_id: int
    user_id: UUID
    tournament_id: int
    registration_number: str
    outcome: Literal["confirmed", "waitlist", "rejected", "additional_rejected"]
    rejection_reason: str | None = None


def send_payment_review_notice(
    notice: PaymentReviewNotice,
    *,
    accounts: AccountEmailReader,
    sender: MailSender,
    application_base_url: str | None,
    from_address: str,
) -> DeliveryResult:
    """Attempt once after commit and log the result and any failure."""
    details: dict[str, object] = {"review_id": notice.review_id, "notification_type": notice.outcome}
    if application_base_url is None:
        logger.error("payment_review_notification", extra={**details, "delivery_result": "unavailable"})
        return "unavailable"

    try:
        query = urlencode({"registration_number": notice.registration_number})
        link = f"{application_base_url.rstrip('/')}/tournaments/{notice.tournament_id}/registration?{query}"
        if notice.outcome in ("rejected", "additional_rejected") and (
            not notice.rejection_reason or not notice.rejection_reason.strip()
        ):
            raise ValueError("Rejected evidence requires a reason")
        subject, body = render_tournament_email(
            notice.outcome, registration_number=notice.registration_number,
            link=link, rejection_reason=notice.rejection_reason,
        )
        recipient = accounts.read_email(notice.user_id)
        sender.send(from_address=from_address, recipient=recipient, subject=subject, body=body)
    except (AccountEmailReadError, MailUnavailableError, MailDeliveryError) as error:
        result = get_notification_delivery_result_for_error(error)
        if isinstance(error, MailDeliveryError):
            details.update(mail_stage=error.stage, smtp_code=error.smtp_code)
        logger.exception("payment_review_notification", extra={**details, "delivery_result": result})
        return result
    except Exception:
        logger.exception("payment_review_notification", extra={**details, "delivery_result": "unexpected_error"})
        raise
    else:
        logger.info("payment_review_notification", extra={**details, "delivery_result": "sent"})
        return "sent"
