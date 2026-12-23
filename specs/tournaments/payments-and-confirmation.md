# Tournament payments and confirmation

**Created**: 2026-10-17
**Last updated**: 2026-12-23

## Goal

Participants need to know how to pay, whether staff verified their transfer and whether they have a place. Staff need to reconcile actual receipts with submitted evidence without losing earlier decisions.

## Rules

### Pix and proof submission

- **PAY-001:** Participants pay the guild outside the application by Pix in BRL. Only the owner opens the registration payment page. Show the agreed price and current tournament payment instructions, including the Pix key and any deadline. Staff use tournament settings, registration details and payment review to answer questions. If the key is missing, say so. Participants can still register and submit proof using instructions received elsewhere.
- **PAY-002:** Only the registration owner can upload proof. Allow replacement before initial approval and additional proofs after approval, including while waitlisted. Cancelled registrations accept no new uploads.
- **PAY-003:** Uploading proof starts manual review. It neither moves money nor reserves a seat. Show that review may take one to two business days.
- **PAY-007:** Restrict proof access to the owner and guild staff. Keep proofs and private registration details out of email and public links.
- **PAY-010:** Accept PDF, JPEG and PNG files up to 10 MiB each. Validate type and size on the backend. Keep the submitted filename extension on download.
- **PAY-011:** Owners and staff can retrieve every submitted proof and its review outcome, including after replacement or cancellation. Before the first approval, only the newest proof is eligible for review. Superseded proofs remain in history. After the first approval, review each additional proof independently.

### Staff decisions

- **PAY-004:** Staff decide on the exact proof they reviewed. Preserve the reviewer, time and decision. Reject repeated decisions and decisions on superseded evidence. Rejection requires a reason. Show the reason and allow resubmission on active registrations. Rejection alone never cancels participation.
- **PAY-005:** For initial approval, staff verify receipt and applicable participation requirements. Save the decision, actual amount and registration outcome together. Determine seat or waitlist status independently in each selected discipline. Exempt offerings need no seat. Follow [CAP-007 and CAP-011](capacity-and-waitlist.md#rules) and [automatic notices](communications.md#automatic-notices).
- **PAY-015:** Staff decide whether to accept an amount that differs from the agreed price. Record exactly what staff verify, including zero, to at most two decimal places. Reject negative amounts. A discrepancy alone never creates a payment, grants a discount, changes the price or forces rejection.
- **PAY-014:** Each additional approval adds the verified amount once to the registration’s receipts. Upload, approval or rejection leaves the current offering, participation and seat unchanged. Payments belong to the registration independently of upgrade requests. Staff may grant a subsidy under PAY-018 or a complimentary upgrade under [REG-023](registration.md#upgrades).
- **PAY-016:** Show verified payment and total receipts separately from additional proof reviews. A pending or rejected additional proof leaves the original payment confirmed. Staff can see which proof needs attention. Owners and staff can see granted discounts separately from receipts. Omit the discount section when no discount was granted.
- **PAY-018:** When staff approve an initial payment below the agreed price, show the price, amount received and difference. Ask whether the guild will cover the difference. Only explicit confirmation grants a discount for the shortfall. Staff can approve the actual amount without a discount. Preserve the original price, verified receipt, discount amount, deciding admin and decision time. A subsidy never changes the product or counts as money received.

### Deadlines, cancellations and refunds

- **PAY-006:** Show any configured deadline. Passing it leaves review available and triggers no automatic decision, cancellation or refund.
- **PAY-013:** Staff may accept late Pix transfers under ordinary eligibility and capacity rules or decline participation by [cancelling the registration](registration.md#rules). Rejecting proof alone does not decline participation. Increasing capacity requires an explicit staff decision within event limits.
- **PAY-009:** Application refunds default to off. The setting at cancellation governs all verified receipts, including those verified later. When enabled, create one pending refund per verified payment linked to approved proof. Staff reconcile unlinked receipts before recording an obligation. When disabled, create no application refund. Existing obligations survive setting changes. See [ADR 0011](../decisions/0011-tournament-refund-eligibility.md).
- **PAY-012:** For application refunds, return the full amount received within ten weekdays after cancellation in UTC−03:00. Start counting the following day and count weekdays even on holidays. Staff transfer funds outside the application and record the actual completion time. Preserve who recorded it. Show owners each deadline and outcome separately from participation.
- **PAY-017:** Staff may decide proofs pending at cancellation. Approval records the receipt and applies PAY-009 from the cancellation date. Neither approval nor rejection restores participation or assigns a seat. Authorized operators handle financial corrections outside the application and reconcile affected receipts, refunds and money already returned.

## Acceptance criteria

- **PAY-AC-001:** With no configured Pix key, the participant sees that it is unavailable and can still register and submit proof.
- **PAY-AC-002:** An invalid upload shows a useful error and leaves any previously accepted proof intact.
- **PAY-AC-003:** Uploading proof at capacity leaves occupied seats unchanged. The participant sees that review is pending.
- **PAY-AC-004:** An unrelated participant cannot retrieve, upload or replace proof for another registration.
- **PAY-AC-005:** If a participant replaces initial proof while staff are reviewing it, a decision on the old proof fails. Only the replacement can be decided. The saved decision identifies the reviewer and time.
- **PAY-AC-006:** After the displayed deadline passes, staff can still review the proof and choose whether to accept a late transfer.
- **PAY-AC-007:** Approval at full capacity waitlists a competitor and triggers a waitlist email attempt. An eligible exempt registration is confirmed.
- **PAY-AC-008:** Cancellation alone sends no refund confirmation. Recording completion triggers a confirmation attempt.
- **PAY-AC-009:** With application refunds disabled, neither cancellation nor later verification of pending proof creates a refund in the owner view or staff queue.
- **PAY-AC-010:** An allowed file exactly 10 MiB in size is accepted. A larger file or unsupported format is rejected.
- **PAY-AC-011:** Owners and staff can reopen earlier and additional proofs after cancellation. The owner cannot upload another proof.
- **PAY-AC-012:** Initial rejection shows the reason and how to resubmit. Submission replaces the current rejection notice with the new review state and retains the earlier decision in history.
- **PAY-AC-013:** With refunds enabled, a receipt verified after cancellation is refundable in full. Its deadline is measured from cancellation. The registration stays cancelled.
- **PAY-AC-014:** Declining a late transfer through cancellation uses the same refund setting as an on-time transfer. Staff cannot overbook by accepting a late payment.
- **PAY-AC-015:** For a registration priced at R$ 100, approving R$ 80 without a subsidy preserves the R$ 100 price and records R$ 80 received with no discount. Approving zero or more than R$ 100 also preserves the exact verified amount.
- **PAY-AC-016:** A waitlisted participant can submit additional proof. Staff see the original payment confirmed alongside the pending or rejected proof. Approval adds the receipt once without promoting the participant or changing their tier.
- **PAY-AC-017:** If two additional proofs are awaiting review, staff can decide either one first. A repeated approval cannot increase receipts twice.
- **PAY-AC-018:** For a R$ 100 registration and R$ 80 received, staff see a proposed R$ 20 subsidy. Confirming it once shows R$ 20 in discounts and R$ 80 received. Repeating the decision cannot duplicate either amount. At or above the agreed price, no subsidy is offered.

## Future payment gateway

- **PAY-008:** Any future gateway integration belongs in the backend. Provider payment status and participation confirmation remain separate. Membership dues have their own rules.

## Deferred questions

- **PAY-Q6:** Which provider and payment methods should the future gateway integration support?

## Related specifications

[Staff review](administration.md#staff-payment-review-screens), [registration summary](registration-summary.md), [privacy and retention](consent-and-privacy.md#rules), [payments and domain ownership](../decisions/0009-shared-payments-and-domain-associations.md).
