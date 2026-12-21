# Tournament registration

**Created**: 2026-10-17
**Last updated**: 2026-12-21

| Field | Value |
| --- | --- |
| Status | Draft |
| Scope | Initial tournament platform |
| Applications | frontend, backend |
| Sources | Product-owner overview and registration answers; [#20](https://github.com/karlbruder/karlbruder_monorepo/issues/20), [#21](https://github.com/karlbruder/karlbruder_monorepo/issues/21); Monomachia source requirements, sections 2, 4, and 11 |

## Goal

Allow an authenticated user to register for a tournament, retain a registration number, and follow their registration through review and confirmation.

## Rules

Seat allocation and full-event waitlisting below apply only to capacity-consuming offerings under [CAP-011](capacity-and-waitlist.md#rules). A capacity-exempt offering can be confirmed after the ordinary payment and eligibility checks even when competitor capacity is full.

- **REG-001:** Users register only themselves through the frontend route `/tournaments/:tournamentId/registration`, which submits a POST request to `/api/tournaments/{tournament_id}/registrations`. The backend derives ownership from verified identity rather than trusting a caller-supplied owner identifier. Public/internal tournament access follows the [product rules](../product.md).
- **REG-002:** The backend validates required fields, required declarations including a separate truthful-information choice, the registration window, duplicate rules, and the applicable capacity policy.
- **REG-003:** Each accepted registration receives a unique, human-friendly `registration_number` for participant/staff reference, not an access credential. The developer may choose its exact format and sequence semantics. A tournament slug, year, and sequential number, such as `MONO2027001`, is an acceptable example rather than a mandatory format.
- **REG-004:** Within a tournament, a non-cancelled registration blocks another registration for the same user UUID, normalized email, or normalized identity document. Duplicates return HTTP 409, including concurrent submissions. Cancelled registrations do not block a new registration, including while their refund is awaiting processing. Participation cancellation and refund progress must remain distinguishable so a refund does not reactivate a registration.
- **REG-005:** Registration is available from the configured opening day through the configured closing day, inclusive, in fixed UTC−03:00. The window is expressed as calendar days, not configurable times within those days. Creation outside the date range returns HTTP 400, following issue #20.
- **REG-006:** Creation produces `awaiting_payment`. Proof submission stores the file for manual guild-staff review; it does not approve payment or reserve a seat. Neither `awaiting_payment` nor `awaiting_payment_confirmation` consumes capacity. When staff approves payment, the registration becomes `confirmed` and occupies a seat if one is available, or becomes `waitlist` and the user is notified by email if the tournament is full. A waitlisted registration has no seat. Staff may later select and confirm a waitlisted participant under CAP-005, without approving payment again; this also assigns capacity transactionally.
- **REG-007:** Successful submission shows the registration number, registration summary, current status, and applicable next step. A waitlisted participant has already had payment approved but has no confirmed seat. Status messages must reflect that distinction.
- **REG-008:** Participants can retrieve and correct their own registrations under PRIV-005 and follow their status. The cross-tournament personal list returns only the authenticated account’s registrations, including cancelled records, even for admins. The tournament registration list returns every registration to admins. Other authenticated callers receive only their own registrations in the owner-safe projection, including cancelled rows. The default personal registration page shows only the signed-in account's own non-cancelled registration. An explicit notification link can show the named owned registration, including a cancelled record, without reopening it. An admin still receives the full list, and that page ignores every other row. Other authorized platform users may see only the limited participant-directory projection under PRIV-006, without an opt-out choice. A registration number is not authorization to retrieve a private record.
- **REG-009:** Safety notes are staff-only. Participants may retrieve and correct other permitted registration fields, excluding staff/system-managed fields listed in PRIV-005. Public and participant-facing projections omit `staff_safety_note`; edits preserve validation, uniqueness, ownership, and acceptance evidence.
- **REG-010:** The form works on phones and desktops, with readable labels and validation errors. Saving and resuming an incomplete form is a possible extension, not an established initial requirement.
- **REG-011:** Users sign up to the application before registering for a tournament. Registration ownership uses their existing Supabase `auth.users.id` UUID, obtained from the verified token subject. No separate user identity is created for tournament registration. On creation, the registration email must match the authenticated account email using REG-012. Changing the account email does not invalidate or transfer an existing registration.
- **REG-012:** Normalize email and identity-document values for comparison and uniqueness by lowercasing and removing whitespace, dots (`.`), and dashes (`-`). Retain the original registration email for display and history; the stripped comparison value is not a deliverable email address. Notifications use the current account email under COM-008. The same normalization is applied to the account email for the creation-time match.
- **REG-013:** Athletes can cancel in the application only when the tournament allows refunds under its published policy. Staff can cancel participation for any tournament. Cancellation immediately releases any occupied seat. A verified payment creates an `awaiting_refund` obligation only for a refundable tournament. Once staff records the completed refund, the user receives a refund-confirmation email. Cancellation itself does not transfer money or claim a completed refund.
- **REG-014:** Repeated submissions use the ordinary create rules. If no blocking non-cancelled registration exists, the request attempts creation. Otherwise the duplicate rule applies. No special retry or replay-success behavior is required, including when the client lost the first response.
- **REG-015:** A minor registers themselves and uploads a scanned signed parental consent form through the platform at creation time. The client obtains a presigned upload URL from the backend, sends the file directly to private object storage, then completes JSON registration with the returned storage key. If a later event date change makes an existing participant a minor without a form, their registration remains unchanged. The owner can upload the missing form through the platform before participation. The registration response and view identify the missing form independently of payment instructions. Participation also requires parental accompaniment during the event, where both the minor and parent present identity documents for staff verification under the [consent and privacy rules](consent-and-privacy.md#rules).
- **REG-016:** Cancelled registrations can be reopened only by admins manually through the Supabase UI. The application does not offer participant or admin reopening controls. A manual reopening must preserve non-cancelled uniqueness and any applicable seat limit; it must not coexist with a conflicting replacement registration.
- **REG-017:** Staff may close new registrations independently of the date window. Full capacity alone does not close registrations; warn applicants about the waitlist while creation remains open. Unconfigured capacity means unlimited, and the waitlist has no size limit.
- **REG-018:** The Monomachia private registration route supports Portuguese and English interface copy, including validation, request errors, and the registration result. A language choice on the public Monomachia page carries to the application through the registration URL and survives sign-in; switching languages does not discard entered fields or change API values. Official event terms and regulation remain in their configured source language until approved translations exist.

- **REG-019:** An athlete selects one available registration product for the tournament. Registration creates an order and an order item for that selection. The order item retains the product name, description, and agreed price. The backend verifies that the selected product belongs to the tournament and that its submitted price is still the active current price. If the option or price becomes unavailable while the form is open, the form reloads the options and requires a new selection. It preserves entered information and a selected consent file. If reloading fails, the athlete can retry without reloading the page.

- **REG-020:** A tournament can define any number of tags, each with a name and eligibility description. An athlete may select zero or more of its tags during registration. Selections belong to the registration, not the global profile. The owner can change them on the registration edit page through the closing day in fixed UTC−03:00. Staff closure of new registrations also closes athlete tag editing. The backend enforces ownership, the deadline, tournament scope, and uniqueness. Tags are visible only inside the authenticated application.

Staff enter tag names and eligibility descriptions in the language chosen for
the event. The interface shows staff-entered tournament content as entered,
including descriptions and policies. It does not translate that content when
the user changes the interface language. When a tournament has no tags, the
athlete-facing tag section is hidden.

The registration edit page allows the owner to correct personal, sporting, and
emergency-contact information. Staff can correct those details from the athlete
management screen alongside tag selection, including for cancelled registrations and
after the window closes. Registration details and tags save separately.
Cancelled registrations are read-only for the owner. Corrections keep the
registration number, owner, status, purchased option, and acceptance evidence.
The page shows recorded declarations as read-only and provides organizer contact
and a privacy-policy link. Reacceptance of changed terms is deferred. Any future
reacceptance preserves earlier evidence in a new snapshot.

Registration creates an order and item for the selected product. Each registration uses its order item price.

Confirmed registrations can be upgraded under [decision 0012](../decisions/0012-registration-upgrades-and-no-downgrades.md). Their current offering and retained upgrade history are available to the owner and staff.

## Registration information

The product owner's answers establish the required personal and sporting fields below. Issue #20 remains the starting data shape. Requirements for declarations and safety information are governed by the linked privacy/event specifications.

| Group | Information | Requiredness |
| --- | --- | --- |
| Personal | Full name, email, document type (`cpf` or `passport`) and number, phone, city, country, birth date | Required |
| Sporting | HEMA practice duration and/or start year, prior tournament count | Required; provide duration, start year, or both |
| Optional affiliation and location | Club, responsible instructor, state/province | Optional; may be left blank |
| Additional athlete information | Social name, HEMA Ratings reference, handedness, category/special-case information | Optional |
| Safety | Emergency contact name and phone, equipment declaration, physical-fitness declaration | Required |
| Restricted safety information | Safety note relevant to participation | Optional; collected only when needed and restricted to authorized staff |
| Choices and evidence | Separate truthful-information declaration and other declarations/consents, including disclosure of official live coverage and participant-directory and named-results visibility | Follow the consent/privacy requirements; no `show_on_public_list` choice |
| System | Tournament reference, Supabase user UUID, registration number, registration status, refund progress when applicable, creation timestamp | System-managed; ownership is not chosen by the caller |

Store previous tournament participation as the required `previous_tournament_count`, with `0` representing no prior tournaments. Avoid a second competing field for the same count. Beginner eligibility is confirmed by guild staff using the agreed event criteria, not just an athlete's self-selection.

## Registration documents

`TournamentRegistrationDocument` associates one submitted StoredFile with a
registration and its purpose. The domain record contains `registration_id`,
`file_id`, `document_type`, and `submitted_at`. The shared StoredFile contains
storage metadata and does not grant access by itself. Tournament services own
owner/admin retrieval, accepted types and sizes, proof history and latest-proof
visibility. The owner registration response indicates whether a parental form is attached.
The registration status view lets the owner open the attached form in a new tab.
Each activation requests a fresh authorized URL. An error leaves a retry control. Creation saves the registration, any required parental document,
and its file metadata in one transaction.

## Tournament documents and declarations

Place the Tournament documents card after tags and before Safety and participation when at least one document is available. Show each available file as a tile with its title, format, and new-tab icon. Show policy and additional tournament documents using their staff-entered titles. Use the media type validated by the backend to identify the format. Make the whole tile clickable and stack tiles on narrow screens. In a visible card, show “conteúdo ainda não disponível” for a missing rules document or cancellation policy. The application privacy policy belongs in the shared footer and at the data-processing declaration. See [WF-04](../design/app-wireframes/index.html#WF-04/adult).

Append the short document name and a new-tab icon inline after the matching rules or cancellation declaration when the file is available. Let the text wrap naturally on narrow screens and keep the short link and icon together. Associate the checkbox with its declaration text and give the adjacent document control its own focus target. Opening the document leaves the checkbox and form values intact. Show missing-policy messages only in the document card.

Request a fresh authorized download URL for the exact policy version on activation. Fetch the file directly from object storage and open it in a new tab once the fetch succeeds. A failed download shows a retryable error on the form. Apply the new-tab behavior to additional document and privacy-policy links in the form. Additional documents are reference material and do not add a declaration or change the acceptance token. Each control communicates the new tab to keyboard and screen-reader users.

## Acceptance submission

Creation requires the displayed `acceptance_language` and `acceptance_token` from the tournament read response.
The token detects changes to policy versions, equipment requirements, and declarations.
A stale form returns 409. Refresh the displayed content, preserve the entered personal data, and clear the required choices for review and explicit acceptance.

Save the initial RegistrationAcceptance and any required parental document in the registration transaction.
Retain choices, language, source IP, time, and references to the uploaded versions shown to the athlete.
Policy replacement leaves earlier acceptance references intact.

## Lifecycle boundary

| State or outcome | Meaning | Capacity |
| --- | --- | --- |
| `awaiting_payment` | Registration created; no payment approved | No seat reserved |
| `awaiting_payment_confirmation` | Proof stored for manual payment review | No seat reserved |
| `confirmed` | Payment and participation validated | Occupies a seat |
| `waitlist` | Payment approved; waiting for staff selection and confirmation when a seat is available | No confirmed seat; newly available capacity does not promote the registration automatically |
| `cancelled`, no refund obligation | Participation cancelled without a verified payment or under a non-refundable policy | Any occupied seat released immediately |
| Cancelled participation with `awaiting_refund` displayed | Cancellation created a refund obligation and the guild has yet to complete it | Seat released immediately. Refund progress does not block a replacement registration |
| Refund completed | Guild records refund and sends confirmation email | Participation remains cancelled; no occupied seat |

This table distinguishes registration participation from refund progress without prescribing the table/column layout. `awaiting_refund` is the required displayed refund status. The developer can choose how to store it alongside cancelled participation and completed-refund evidence. Other extended outcomes follow the relevant payment specification.

The latest answers supersede both issue #20's creation-time waitlisting and the earlier draft rule that review reserved capacity. Seats are assigned only by staff confirmation, during payment approval or later selection from the waitlist. Staff chooses whom to select; the system enforces capacity, not a queue priority or automatic call-up policy. See [payments](payments-and-confirmation.md), [capacity](capacity-and-waitlist.md), and [administration](administration.md).

## Acceptance criteria

- **REG-AC-001:** An authenticated user submitting valid data during an open window, while staff has not closed new registrations, receives a registration, unique registration number, and `awaiting_payment` status without reserving a seat, including when the tournament is full.
- **REG-AC-002:** Missing or invalid authentication rejects creation with 401 and creates no registration.
- **REG-AC-003:** An existing non-cancelled registration with the same user UUID, normalized email, or normalized document within the tournament causes HTTP 409, including concurrent attempts. A cancelled record alone does not block a new registration.
- **REG-AC-004:** A request outside the configured registration window returns 400 and creates no registration.
- **REG-AC-005:** A non-admin participant can retrieve their own registration but cannot retrieve another user's record by registration number alone. Guild staff retain their global admin access.
- **REG-AC-006:** Public responses omit safety notes, identity document numbers, payment proofs, and private contact details.
- **REG-AC-007:** Missing required personal/sporting information, emergency contact information, or required declarations, including the separate truthful-information choice, rejects submission. HEMA experience accepts duration, start year, or both. Blank club, instructor, state/province, handedness, and category/special-case fields are accepted.
- **REG-AC-008:** A registration email that does not match the normalized account email rejects creation. Changing the account email afterward does not change registration ownership or invalidate the registration.
- **REG-AC-009:** Email/document values differing only in case, whitespace, dots, or dashes are treated as the same value for the relevant comparison and uniqueness checks.
- **REG-AC-010:** A repeated create request while the first successful registration remains non-cancelled returns the ordinary duplicate error rather than creating a second record, even if the client lost the original response.
- **REG-AC-011:** Storing a valid proof and entering `awaiting_payment_confirmation` do not change occupied capacity, even when the event is full. Staff approval confirms and occupies a seat if available; otherwise it produces `waitlist` and an email notification.
- **REG-AC-012:** Cancellation does not report a completed refund. Once staff records the completed refund, the user receives refund confirmation by email.
- **REG-AC-013:** An athlete sees the cancellation control only for a refundable tournament. A cancellation produces `cancelled` and immediately releases any occupied seat. A verified receipt creates `awaiting_refund` only for an eligible tournament.
- **REG-AC-014:** A valid request after a previous cancellation can create a new registration; the old record remains cancelled and its refund can be tracked separately. Reopening the old registration is an admin-only manual Supabase operation, not an application feature.
- **REG-AC-015:** Requests on the opening and closing calendar days are within the window in fixed UTC−03:00; requests before the opening day or after the closing day are rejected.
- **REG-AC-016:** The registration owner UUID is the already authenticated Supabase user's ID; changing an account email does not require a new owner mapping or user identity.
- **REG-AC-017:** A participant can correct their permitted registration fields but cannot edit ownership, identifiers, timestamps, or staff-controlled status, or retrieve staff-only safety notes. Edits cannot bypass duplicate constraints.
- **REG-AC-018:** A staff-selected waitlisted registration can become `confirmed` without a second payment approval, subject to eligibility and available capacity. An available seat alone does not change its status.
- **REG-AC-019:** An English choice on the Monomachia landing page opens the private registration route in English; the same language survives refresh and Google sign-in return. Both languages offer the same fields, independent declarations, coverage and results notices, errors, and no-seat success outcome without changing the submitted payload.
- **REG-AC-020:** An admin opening the personal registration page sees their own registration, or the creation form when they have none, even when another participant's registration comes first in the staff list.


## Implementation baseline

Source inspection on 4 November 2026 found tournament catalog and registration routes, acceptance snapshots, private parental-consent-form and payment-proof uploads, and Alembic migrations. Financial evidence records exist. Staff payment review now approves or rejects exact proofs, with atomic confirmation
or waitlist and owner-visible rejection reasons. The personal registration
screen lets the owner confirm cancellation for refundable tournaments and track refund progress separately
from participation. It links to the owner's cancelled registrations while the
main panel selects the active registration or allows a new one. Waitlist selection
remains deferred. Owners can correct registration details on the registration
edit page. See the [tournament API guide](../../backend/app/tournaments/README.md).

Historical context: the 17 October inspection predated the tournament routes, models, and migration tree. Issue #21's public form placement remains superseded by [decision 0001](../decisions/0001-public-website-and-application.md).

## Implementation decisions

The participant page takes the tournament from the path and accepts an optional
`registration_number` query parameter from application email links. The named
registration is loaded through the owner-only payment endpoint after sign-in.
Missing or foreign records show an access-safe unavailable result. They never
select another active registration or open a creation form. Cancelled records
remain read-only. Malformed identifiers fail without opening another tournament.
Older links to `/tournaments/registration` with a `tournament_id` redirect to the
path form. A visit to `/tournaments/registration` without a tournament opens the
tournament list.

The participant sees the purchased registration option and its saved description in the registration view. Show the saved option after submission and in later status views. Do not substitute the current catalog description for the purchased snapshot.

The payment panel shows Awaiting payment confirmation after proof upload. The
notice explains that staff verify the payment manually and that this review
may take one to two business days. The panel shows New proof needed and the
rejection reason when staff reject the current
proof. After approval it shows Payment confirmed separately from the place status.
Before approval the panel shows the registration’s agreed price. After approval it
shows the amount staff recorded, including zero, for both confirmed places and
waitlist entries. If no recorded amount is available, it shows the agreed
price. The order item price is retained with the registration.
After a valid upload, it refreshes the saved status and hides the obsolete reason.
Confirmed participation means a seat is assigned. Waitlist means payment was
approved without a seat, with no second payment or automatic promotion. Confirmed registrations permit additional payment proofs under PAY-014.
Cancelled registrations have no proof-upload controls or Pix payment prompt.
Participants can refresh the persisted status independently of email delivery.
The interface provides Portuguese and English copy. All submitted proofs and their review status remain available to the owner and staff.
Staff safety notes remain restricted to staff.


No remaining registration-policy questions from this round. The implemented registration-number format and current API paths are documented in the [tournament API guide](../../backend/app/tournaments/README.md). Selected-tournament handoff and later persistence extensions must preserve the rules above.

Event dates, fees, and category criteria belong in the [event specification](events/monomachia-2027.md). Refund amounts/deadlines and proof-storage settings belong in [payments](payments-and-confirmation.md). Email recipient/delivery details belong in [communications](communications.md). The parental-signature process belongs in [consent and privacy](consent-and-privacy.md).

## Related specifications

[Identity](../identity/authentication-and-access.md), [catalog](catalog.md), [payments](payments-and-confirmation.md), [capacity](capacity-and-waitlist.md), [consent and privacy](consent-and-privacy.md).

The participant's registration change card follows the payment card and uses the
same form controls and primary action styling. Its action is “Alterar” in Portuguese.
Explain that the current tier stays active until staff verifies payment and applies
the request. Keep pending requests, remaining amounts and change history visible.
