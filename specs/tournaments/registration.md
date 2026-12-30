# Tournament registration

**Created**: 2026-10-17
**Last updated**: 2026-12-30

## Goal

Participants need to register for an event, correct their details and check whether they have a place. Guild staff need a stable reference for each registration, including after withdrawal.

## Rules

- **REG-001:** A signed-in user can register only themselves for a tournament they may access under the [product rules](../product.md). This also applies to admins.
- **REG-002:** Require complete, valid information, the applicable declarations and any required guardian form. The backend enforces eligibility at entry, the registration window and duplicate checks.
- **REG-003:** Give each registration a unique, readable number. Corrections and upgrades preserve it. The number grants no access.
- **REG-004:** Within one tournament, reject a second non-cancelled registration matching the account, registration email or identity document number. Apply the same checks to corrections and simultaneous submissions.
- **REG-005:** Registration requires both an opening and a closing date. It includes both days in UTC−03:00.
- **REG-006:** A new registration awaits payment. Submitting proof starts manual review. A missing Pix key does not block registration or proof submission. Neither step reserves a seat. Apply [capacity and waitlist rules](capacity-and-waitlist.md#rules) when staff approve payment.
- **REG-007:** Show the number, purchased option and description, summary, status and next step. One registration covers all selected disciplines under the offering’s selection limit. Charge the published package price once. Select the sole available discipline automatically for a competitive offering. Participants can refresh their status without waiting for email.
- **REG-008:** Personal history includes only the signed-in account’s registrations, including cancellations, even for admins. Open the current registration by default or offer registration if eligible. A direct link opens only the specified owned record after sign-in. For a missing, malformed or unauthorized reference, show that it is unavailable without opening a different record or form. Staff access all registrations through administration. Older registration links preserve the selected tournament and registration. Without a valid tournament, they open the tournament list.
- **REG-009:** Owners can correct personal, sporting and emergency contact details on non-cancelled registrations, even after closing. Staff can also correct cancelled records. Preserve ownership, registration number, purchased terms, declarations and payment history. Only the application manages timestamps. Keep [staff safety notes private](consent-and-privacy.md#rules).
- **REG-010:** Support phones and desktops. Label fields clearly and identify what needs correcting when validation fails. Registration form sections can be collapsed without losing values. Open sections containing validation errors on submission and highlight the affected fields. Clear each displayed error when its field is corrected, including related experience fields.
- **REG-011:** Use the participant’s existing account. At creation the registration email must match the account email under REG-012. Afterwards the owner or staff can edit the registration contact email independently. Neither address change transfers ownership. [Notifications](communications.md#rules) always use the current account email.
- **REG-012:** Compare emails and document numbers ignoring case, whitespace, periods and hyphens. Display the submitted contact address with its punctuation intact.
- **REG-013:** Owners can withdraw by confirming cancellation even when application refunds are disabled. Staff can cancel any registration. Cancellation releases all occupied seats immediately. [Refunds](payments-and-confirmation.md#rules) remain separate.
- **REG-014:** Apply ordinary duplicate checks to a repeated submission, including after a lost response.
- **REG-015:** Minor competitors in public tournaments upload a signed guardian form at registration or before upgrading into competition. Internal tournaments do not require age checks or guardian forms. If a public tournament date change makes a form necessary, show the missing document separately from payment instructions and allow upload before participation. [PRIV-010](consent-and-privacy.md#rules) governs event-day checks.
- **REG-016:** A cancelled registration is read-only for its owner. A replacement receives a new number even if a refund is pending. The application offers no reopening control. Only admins may manually reopen a record outside the application, subject to uniqueness and available capacity.
- **REG-017:** Staff may close new registrations independently of dates. Registration can remain open when disciplines are full. Warn applicants about waitlists for selected disciplines under [CAP-008](capacity-and-waitlist.md#rules).
- **REG-018:** Provide Portuguese and English labels, declarations, errors and outcomes. Keep the selected language through sign-in and refresh. Switching language preserves entered values. Staff-entered descriptions, tags and official documents remain in their supplied language.
- **REG-019:** Choose one available offering at its current price. Preserve the purchased name, description and price across catalog changes. If the option or price becomes unavailable before submission, refresh the choices and require a new selection. Preserve entered information and the selected guardian file. Offer retry if refresh fails.
- **REG-020:** Applicants may request any number of distinct category tags from this tournament, including none. Show names and eligibility descriptions to signed-in applicants only when tags exist. Owners can change tags on non-cancelled records separately from personal details while registration is open. Staff can correct tags at any time. Staff verify eligibility manually. Selection alone does not establish eligibility or require a separate approval workflow.
- **REG-024:** Staff resolve any eligibility issue caused by a correction. Saving corrected details alone does not change status, allocate or release a seat, reverse payment or cancel participation.

### Upgrades

- **REG-021:** Only confirmed registrations can be upgraded. Participants may request a paid upgrade. Staff apply it after checking eligibility and verifying that receipts plus prior discounts, including any [guild subsidy](payments-and-confirmation.md#rules), cover the target price. A request, proof or payment alone never changes the product.
- **REG-022:** Compare the retained current price with the active target price. A competitor may move to a more expensive competitor offering. A holder of an exempt offering may move to a competitor offering at the same or a higher price under [CAP-012](capacity-and-waitlist.md#rules). Neither staff nor participants can downgrade.
- **REG-023:** Staff may grant a complimentary upgrade after reviewing the target price and verified receipts. Refresh the review if either changes. Deduct verified receipts and prior discounts before granting a discount for the remaining amount. Never count discounts as money received. Preserve the registration number, previous tiers, prices, payments, discounts and staff decisions. Owners and staff can review the current offering and upgrade history. See [PAY-014](payments-and-confirmation.md#rules) and [decision 0012](../decisions/0012-registration-upgrades-and-no-downgrades.md).

The current offering stays in effect until staff apply the upgrade. Show pending requests, outstanding amounts and change history alongside payment information.

## Registration information

| Group | Required | Optional |
| --- | --- | --- |
| Identity and contact | Full name, birth date, CPF or passport number and type, email, phone, city and country | Social name, state or province |
| Sporting experience | HEMA practice duration or starting year or both, and prior tournament count (zero for a first event) | Club, instructor, HEMA Ratings reference, handedness, category or eligibility notes |
| Safety | Emergency contact name and phone, [required declarations](consent-and-privacy.md#rules) | Staff-only safety note when needed |

## Tournament documents and declarations

Show available documents by title and format between tags and declarations. Identify missing rules or cancellation policy in the document section when visible. Link each available policy beside its declaration. Provide the privacy notice beside its acknowledgment and in the footer.

Document links have separate keyboard focus and announce that they open a new tab. Opening a document leaves form values and choices intact. Offer retry after a failed download. Let the owner open their submitted guardian form from registration status.

An attachment alone creates no declaration. Apply the event’s required conditions and [PRIV-003 and PRIV-009](consent-and-privacy.md#rules) for acceptance evidence and changes before submission. Keep recorded declarations read-only during corrections and provide organizer contact and privacy information.

## Lifecycle boundary

| Status | What the participant sees |
| --- | --- |
| Awaiting payment | Agreed price and payment instructions. A rejected initial proof shows the reason and how to resubmit. |
| Awaiting payment confirmation | Staff review may take one to two business days. No seat is reserved. |
| Confirmed | An exempt offering is confirmed without a seat. For competitive offerings, show confirmation for each discipline with a seat. |
| Waitlisted | Payment is approved. No seat is assigned in this discipline and no second payment is required. |
| Cancelled | No payment prompt or proof upload. Any refund progress appears separately. |

Show payment approval once and seat status for each selected discipline. A participant can be confirmed in one and waitlisted in another. Show the verified total, including zero, when available and the agreed price otherwise. Additional proof review does not replace an existing payment confirmation. After resubmission replace the previous rejection notice with the current review status. Owners and staff retain access to [proof history](payments-and-confirmation.md#rules).

## Acceptance criteria

- **REG-AC-001:** While registration is open, a valid submission receives a number and awaits payment without reserving a seat, even at capacity.
- **REG-AC-002:** A guest must sign in before registering. A failed sign-in creates no record.
- **REG-AC-003:** If two submissions for the same tournament share an account, email or document number, at most one succeeds, even concurrently. A cancelled record alone does not block submission.
- **REG-AC-004:** Submission outside the window or after staff closure creates no registration.
- **REG-AC-005:** A non-admin participant can retrieve their own registration but cannot retrieve another user's record by registration number alone. Guild staff retain their global admin access.
- **REG-AC-006:** Public responses omit safety notes, identity document numbers, payment proofs, and private contact details.
- **REG-AC-007:** Missing required details or declarations, including the separate truthful-information declaration, block submission. A first-time entrant can enter zero prior tournaments and leave optional fields blank.
- **REG-AC-008:** An unmatched email blocks creation. After submission, changing the registration contact email leaves sign-in and notification delivery unchanged. A conflicting contact email is rejected.
- **REG-AC-009:** Email/document values differing only in case, whitespace, dots, or dashes are treated as the same value for the relevant comparison and uniqueness checks.
- **REG-AC-010:** If the first submission succeeded but the response was lost, retrying reports a duplicate without creating another registration.
- **REG-AC-011:** An approved competitor payment confirms each available selection and waitlists each full selection. An approved exempt offering never enters the competitor waitlist.
- **REG-AC-012:** Cancellation does not report a completed refund. Only recording completion triggers a refund confirmation attempt.
- **REG-AC-013:** With application refunds either enabled or disabled, a confirmed athlete can withdraw. The registration shows as cancelled and the seat becomes available immediately. A waitlisted athlete who withdraws leaves the list without changing occupied capacity.
- **REG-AC-014:** After cancellation a valid new registration receives a different number. The original link opens the cancelled record and its own refund history.
- **REG-AC-015:** Both opening and closing days count in UTC−03:00. Registration requires both dates.
- **REG-AC-016:** Changing the account email preserves ownership and registration history. The next notification goes to the new account address.
- **REG-AC-017:** A participant can correct their permitted registration fields but cannot edit ownership, registration number, timestamps, or staff-controlled status, or retrieve staff-only safety notes. Edits cannot bypass duplicate constraints.
- **REG-AC-018:** A staff-selected waitlisted registration can become `confirmed` without a second payment approval, subject to eligibility and available capacity. An available seat alone does not change its status. Confirmation triggers [the same notice as direct confirmation](communications.md#automatic-notices).
- **REG-AC-019:** An English registration link retains English through sign-in and refresh. Switching languages preserves entered data and offers the same fields, disclosures, validation and outcomes.
- **REG-AC-020:** An admin opening personal registration sees only their own current record or the applicable registration options. A link to another person’s registration cannot open that record in the personal view.
- **REG-AC-021:** With R$ 50 received and a prior R$ 50 discount, a participant needs R$ 100 more for a R$ 200 tier. Verifying that payment leaves the original tier in place until staff apply the upgrade. The registration number stays the same.
- **REG-AC-022:** A complimentary upgrade preserves verified receipts and shows the discount separately. Changing catalog prices later leaves that history intact. Neither participant nor staff can switch to a cheaper tier.
- **REG-AC-023:** After registration closes, an owner can correct a phone number but cannot change tags. Staff can correct both, even on a cancelled record.
- **REG-AC-024:** Correcting a confirmed competitor’s birth date leaves the number, confirmation, seat and payment history unchanged. If a guardian form is now required, the participant can supply it. Staff resolve eligibility manually.
- **REG-AC-025:** A participant can request several categories. Duplicate selections and another tournament’s tags are rejected. Staff can remove an ineligible selection without changing participation.

## Related specifications

[Identity](../identity/authentication-and-access.md), [catalog](catalog.md), [administration](administration.md), [registration summary](registration-summary.md).
