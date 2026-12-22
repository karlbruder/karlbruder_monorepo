# Tournament communications

**Created**: 2026-10-17
**Last updated**: 2026-12-21

## Goal

Participants need to know when they have a place, when a payment needs attention and when a refund is complete. Guild staff can also send announcements to selected registrants and check the outcome for each recipient.

## Rules

- **COM-001:** Report the saved outcome. Submitting a registration or proof never guarantees a place. Participants can check their status in the application independently of email.
- **COM-002:** Automatic notices use standard wording maintained with the application. Staff write their own announcements. Editing an announcement cannot change future automatic notices.
- **COM-003:** Keep payment proofs, private registration details and safety information out of messages and attachments. Links to private records require authorization.
- **COM-007:** Only the backend sends email and holds delivery credentials. When mail is disabled, do not report successful sending. See [ARCH-012](../architecture.md#rules) for environment settings.
- **COM-008:** Use the recipient’s current account email at sending time, even if the original registration shows another address. Automatic notices use Portuguese, the configured sender, the registration number and a link to the participant’s registration.

## Automatic notices

- **COM-004:** Attempt each required notice once after the decision is saved. If address lookup or sending fails, tell staff that the decision stands and the email failed. Staff may follow up manually. Repeating the same decision must not resend the notice.
- **COM-005:** Staff decide whether to contact someone before assigning a place under [CAP-005](capacity-and-waitlist.md#rules). Once staff confirm a waitlisted participant, automatically send the same confirmation as for direct entry. Opening a seat or contacting someone does not confirm participation.
- **COM-006:** On initial payment approval, email the participant the resulting status. For confirmation, identify the confirmed registration. For waitlist entry, explain that payment was approved, no seat is confirmed and no second payment is needed. Send refund confirmation only when staff record a completed refund in the application.
- **COM-009:** When staff reject initial or additional proof for an active registration, include the reason and how to resubmit. For additional proof, explain that participation status is unchanged. Reviewing proof after cancellation does not trigger a payment decision notice.

Registration receipts, payment instructions, missing guardian form warnings, cancellation and upgrade outcomes are available in the application. These events, proof uploads, additional payment approvals and routine corrections do not trigger email. Staff handle payment reminders and event changes manually. [Monomachia refund correspondence](events/monomachia-2027.md#withdrawal-and-refunds) remains a guild responsibility.

## Staff announcements

- **COM-010:** Only guild staff can compose, review and send announcements. Start with nobody selected. Staff may choose individuals, select all tournament registrants or remove recipients, regardless of registration or payment status. Include each account once, even after re-registration. Review the sender, recipients, subject, formatted message and files before confirming. Send a separate email to each account.
- **COM-011:** Shared staff history preserves the author, sender, reviewed content, included files and each recipient’s destination and outcome. Distinguish pending, accepted by the provider, failed and uncertain attempts. Provider acceptance does not prove inbox delivery.
- **COM-012:** Default to the staff member’s own address if it uses `@karlbruder.com`, otherwise use the configured sender. Staff may use their own address or another `@karlbruder.com` address that belongs to no other account. Check eligibility at review and confirmation. Allow correction of an invalid sender. Distinguish a missing address from a lookup outage. After an outage, retrying confirmation attempts only recipients whose send never started.
- **COM-013:** Allow inline JPEG and PNG images and PDF, JPEG and PNG attachments. Limit each announcement to 10 distinct files, 5 MiB each and 20 MiB combined. Images must be still and at most 20 megapixels. Reject invalid or incomplete uploads and explain how to correct the problem.
- **COM-014:** Support headings, links, lists, text styling and layouts. Deliver the reviewed formatting and a plain-text alternative. Exclude unsafe content and reject externally hosted images. Recipients can see included images without signing in. Only authorized staff can access files in the application.
- **COM-015:** Staff can delete unconfirmed uploads. Removing an inline image allows undo while drafting. Include only restored or retained files in review, sending and history. Unused uploads may be discarded after sending and abandoned drafts’ files may be removed after seven days. Preserve confirmed files.

## Acceptance criteria

- **COM-AC-001:** Submitting the registration shows its number and next step in the application without sending email or promising a seat.
- **COM-AC-002:** Initial approval that confirms registration triggers one confirmation attempt. A failed or repeated decision triggers none.
- **COM-AC-003:** Staff can change an announcement before sending. A later automatic confirmation retains its standard wording.
- **COM-AC-004:** If sending fails, staff see a warning and the participant can still see the saved outcome. There is no automatic retry.
- **COM-AC-005:** A notice contains no proof or safety note. Another participant cannot open the linked registration.
- **COM-AC-006:** Cancellation alone sends no email. Recording refund completion triggers one notice.
- **COM-AC-007:** Approval at full competitor capacity tells the athlete they are waitlisted. When a seat opens, no email is sent until staff confirm them. Confirmation then triggers one confirmation attempt without another payment.
- **COM-AC-008:** The browser receives no mail credentials. With delivery disabled, a required email is never reported as sent.
- **COM-AC-009:** After an account email change, the next automatic notice goes to the new address in Portuguese from the configured sender.
- **COM-AC-010:** Rejection explains the reason and how to resubmit. Rejection of additional proof leaves the current status intact.
- **COM-AC-011:** Select all includes cancelled registrants and counts repeat accounts once. An ineligible sender blocks sending. Leaving review without confirming sends nothing.
- **COM-AC-012:** One recipient’s failed send does not prevent attempts to others. Repeating confirmation never duplicates an attempt, including one with an uncertain outcome.
- **COM-AC-013:** A lookup outage offers a retry. A missing individual email appears as unavailable without hiding other recipients.
- **COM-AC-014:** Each recipient receives a separate message with the reviewed content and included files. Staff can reopen that content in history. Removed files are absent from both.
- **COM-AC-015:** Invalid files and external images cannot be sent. Non-staff users cannot upload announcement files or read staff history.
