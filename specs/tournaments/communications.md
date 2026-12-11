# Tournament communications

**Created**: 2026-10-17
**Last updated**: 2026-12-11

| Field | Value |
| --- | --- |
| Status | Draft |
| Scope | Required workflow notifications and later messaging extensions |
| Applications | frontend, backend |
| Sources | Monomachia source requirements, sections 4 and 7; product-owner [registration answers](registration.md) |

## Goal

Keep participants informed about registration, payment, confirmation, and waitlist actions without requiring code changes to edit message copy.

## Required communication types

The source calls for form-received acknowledgment, payment instructions, pending-payment reminders, definitive confirmation, waitlist entry, waitlist call-up, documentation-pending notices, cancellation, and general organization messages. The owner's answers require email on confirmation through payment approval, waitlist entry, completed refund, and rejected payment evidence. Each notice is required when its triggering workflow is delivered. Notifications for material event-fact changes are deferred under CAT-008. Automatic reminder scheduling remains deferred.

The acceptance criteria for acknowledgments and editable templates apply when those later messaging capabilities are delivered. They do not expand PROD-011's first-release notification scope. Staff may contact waitlisted participants as part of their operational judgment; this does not introduce an automated invitation workflow.

## Rules

- **COM-001:** Messages must reflect persisted registration and payment outcomes. Receipt of a form or proof must not be described as a confirmed seat.
- **COM-002:** Guild staff (admins) can edit email copy without changing application source under their global admin access. Template variables and versioning require an agreed design.
- **COM-003:** Email does not contain attached payment proofs or sensitive registration/safety details. Links to private records require application authorization.
- **COM-004:** Email delivery failure must not silently change the underlying registration or payment decision. Participants can still consult their status in the application.
- **COM-005:** Waitlist contact follows staff judgment under CAP-005. Messages do not select a participant, reserve a seat, or impose a system-defined invitation expiry. Do not automate waitlist ordering or promotion. Automatic payment-reminder scheduling remains deferred under COM-Q3.
- **COM-006:** Send refund confirmation only after guild staff records the completed refund, not when the user first cancels. Cancellation without payment does not trigger refund confirmation. When staff approves payment, email the user that their registration is confirmed if a seat is assigned. If the tournament is full, email the user that they are waitlisted and have no confirmed seat.
- **COM-007:** Production application email uses AWS SES SMTP. SMTP credentials and connection settings are backend configuration. Local and test settings enable SMTP capture through Mailpit by default. Mail is disabled when SMTP is not enabled.
- **COM-008:** Send application email in Portuguese. For workflow notices, the sender is backend configuration (`SMTP_FROM`). Use the user's current account email at delivery time, not a stale registration email or stripped comparison value. Ownership remains the Supabase UUID after an email change.
- **COM-009:** Rejected payment evidence notifies the participant with the rejection message and a resubmission path. Tournament-fact change notifications are deferred under CAT-008. Ordinary staff corrections to registration fields do not require notifications. Required workflow notices still apply.
- **COM-010:** Guild staff can compose an announcement with a subject and supported rich text. A tournament supplies recipients to the composer. The announcement and media records do not store tournament or registration identifiers. No recipient is selected initially. Staff can select all tournament registrants regardless of status or payment, select individuals, and remove selections. The sender defaults to the signed-in staff member's email when it uses `@karlbruder.com`. Otherwise it defaults to the configured `SMTP_FROM` address. Staff may choose an alternative `@karlbruder.com` address that is not registered to another account. Check this rule at review and again before sending. Staff review the sender, recipients, formatted content, inline images, and attachments before confirming. Each recipient receives a separate email at their current account address.
- **COM-011:** Preserve the author, sanitized HTML, plain-text alternative, referenced media metadata, and recipient records for each confirmed announcement. Record the destination and outcome for each recipient. A provider accepting a message does not confirm delivery. Repeating a confirmation must not send the message twice.
- **COM-012:** If current account addresses cannot be retrieved, show staff an error and allow retry. Retrying the same confirmation attempts recipients whose delivery has not started. It does not resend accepted or uncertain attempts. Do not present a service outage as missing email addresses. If the configured default sender is ineligible, show an error and allow staff to enter an eligible sender.
- **COM-013:** Staff can insert and remove inline JPEG or PNG images and attach or remove PDF, JPEG, or PNG files. A message may include up to 10 distinct files, limited to 5 MiB per file and 20 MiB of file content in total. Images must be still and contain at most 20 megapixels. Validate uploads and enforce the limits on the server. An invalid or failed upload is not sent. Removal before confirmation excludes that file from the confirmed message.
- **COM-014:** Use the React Email editor for formatted announcements, including headings, links, lists, text styling and email layouts. Treat its output as untrusted. The server accepts safe email markup and approved uploaded images. External images are rejected before review. Store uploaded bytes privately and authorize upload and download on the server. Confirmed announcement history preserves the content and file information available at send time. Deliver an HTML part, a plain-text alternative, referenced inline images, and the selected attachments. Do not change the delivery format of existing workflow notices.
- **COM-015:** Staff can delete their unconfirmed uploads. An inline image removed from an open draft remains available for editor undo. It is excluded from review and delivery unless restored. After a successful send, unused inline uploads are deleted where possible. Confirmed message files remain available to staff in message history. Unconfirmed uploads older than seven days are eligible for cleanup when another upload is made.

## Persisted outcome references

Message workflows use `registration_number` as the participant reference.
PaymentProofReview records evidence decisions. PaymentProofPayment links the
actual verified Payment. Refund references the payment and retains its completion
evidence separately from cancelled participation. Notify from the committed
workflow outcome, rather than treating the presence of a proof or record as a
new trigger. Payment-review decisions now invoke the notification helper after
commit for rejection, confirmed approval, or waitlist. Recording a completed refund attempts an email to the account's current
address after commit. The message links to the specific cancelled registration.
Delivery failure leaves the completed refund recorded and is shown to staff.

## Acceptance criteria

- **COM-AC-001:** A form-received message includes an appropriate registration reference and does not claim a confirmed seat.
- **COM-AC-002:** Payment approval that confirms a registration attempts a confirmation email after commit. The email is sent only for a persisted confirmed registration.
- **COM-AC-003:** An authorized template edit changes subsequent message copy without a code deployment.
- **COM-AC-004:** A notification delivery failure leaves registration status accurate and visible in the application.
- **COM-AC-005:** No template output attaches proof files or exposes private safety information.
- **COM-AC-006:** Recording a completed refund leads to refund confirmation by email; cancellation alone does not send a message claiming the refund is complete.
- **COM-AC-007:** Staff approval of payment when no seat is available records waitlist status and sends the user an email explaining that outcome.
- **COM-AC-008:** Production notification delivery uses the configured AWS SES SMTP connection and exposes no SMTP credentials to browser code.
- **COM-AC-009:** After an account email change, subsequent registration messages use the current account email, in Portuguese, with the configured sender identity.
- **COM-AC-010:** Rejecting payment evidence sends its reason and resubmission guidance. Notices for changed tournament facts remain future work under CAT-008.
- **COM-AC-011:** Staff can select any tournament registrants, review an announcement and send it from their signed-in address or an allowed alternative. An alternative outside `@karlbruder.com` or registered to another user is rejected. Canceling review sends nothing.
- **COM-AC-012:** Staff can inspect shared message history and each recipient's sending outcome. A failed recipient does not prevent attempts to other recipients or alter registration or payment state.
- **COM-AC-013:** If account address lookup is unavailable, recipient loading or message review reports an error. An individual account with no usable email is shown as unavailable.
- **COM-AC-014:** Staff can review formatted content with an inline image and attachment. Each selected recipient gets a separate message with the reviewed HTML, plain text, and retained media. A removed image or attachment is absent from delivery and confirmed history. Staff can reopen the confirmed message to view its content and access retained files.
- **COM-AC-015:** Invalid, unsupported, oversized, or failed uploads cannot be sent and give staff an actionable error. Non-staff users cannot upload or access protected announcement files. Unsupported editor content is not preserved or delivered.

## Open questions

None for sender, language, recipient selection, required triggers, or waitlist handling. Message wording is staff-maintained template content under COM-002. Waitlist selection and any contact before confirmation are [staff decisions](capacity-and-waitlist.md#rules), without a system-enforced invitation-expiry policy.

## Deferred questions

- **COM-Q3:** What payment-reminder schedule should guild staff use?

## Implementation decisions

The payment-review helper makes one bounded delivery attempt after the calling
workflow commits and releases its database locks. It returns a typed delivery
result and logs the review ID, notification type, and result. Failures are logged at
error level with the exception traceback when available. Provider responses can include
recipient addresses, so restrict access to these logs. Lookup or mail delivery failure does not change the decision. Duplicate decisions must not replay delivery.
There is no automatic retry or durable outbox. A crash between commit and send can
lose the notice. The decision command calls the helper after commit.
Confirmation, waitlist, and rejection messages contain the registration number and an authenticated
application link. They are addressed to the tournament registrant, using their current account
address and Portuguese copy. The workflow passes the configured sender explicitly
to the mail adapter. The deciding admin is not a recipient.
Production SMTP uses authenticated STARTTLS with certificate verification and finite operation
timeouts. Configuration and Auth lookup bounds are documented in the
[backend guide](../../backend/README.md#application-mail-configuration). Local capture uses the Mailpit SMTP inbox when enabled.

The composer uses React Email Editor. The server sanitizes the rendered HTML and
recognizes inline images by their uploaded content identifiers. SMTP delivers the
image and its matching identifier in the same email, so recipients do not need
access to the private file store. Other files are sent as MIME attachments.
Keep announcement uploads separate from the registration proof store. COM-003
still applies to the content staff choose to share.

## Related specifications

[Registration](registration.md), [payments](payments-and-confirmation.md), [capacity](capacity-and-waitlist.md), [administration](administration.md), [privacy](consent-and-privacy.md).
