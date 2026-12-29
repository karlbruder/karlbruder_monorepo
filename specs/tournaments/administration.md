# Tournament administration

**Created**: 2026-10-17
**Last updated**: 2026-12-29

## Goal

Guild staff need to manage events, find participants and review payments without losing registrations or competition records.

## Rules

- **ADM-001:** Guild staff (admins) manage every tournament without separate assignments. They can review private proofs and safety data, manage participation and publish results. The same eligibility, capacity and record protections apply to every admin.
- **ADM-002:** Staff can find athletes by full name, social name, registration number, assigned tag, club or city. Match partial text regardless of case and ignore surrounding spaces. An empty search includes every registration that meets the current product and payment filters.
- **ADM-003:** Guild staff can correct registration details and tags at any time, including after confirmation, closure or cancellation. Staff review eligibility issues manually and can record private safety notes. Corrections preserve the constraints in [REG-009 and REG-024](registration.md#rules) and do not trigger email.
- **ADM-004:** Status changes obey the [registration lifecycle](registration.md#lifecycle-boundary), manual staff approval, and capacity rules. A generic status-edit field must not bypass those constraints. Rejected evidence records a reason, notifies the participant, and permits resubmission under PAY-004. The absence of a correction notification does not suppress required workflow notifications.
- **ADM-005:** A general administrative audit history is not required. Payment-proof review decisions retain the reviewer and decision time as part of the review workflow.
- **ADM-006:** Staff select waitlisted athletes under [CAP-005](capacity-and-waitlist.md#rules) without queue priority or an automatic invitation deadline. Confirmation requires eligibility and available capacity. Staff can confirm cancellation of any registration under [REG-013](registration.md#rules). Staff can enable application refunds when the event policy permits them and record completed refunds under [PAY-009](payments-and-confirmation.md#rules).
- **ADM-007:** Future exports include CSV/Excel, attendance lists, bracket-preparation lists, and HEMA Ratings data. Each export needs a defined purpose and field projection. Safety notes and payment proofs are excluded from general exports.
- **ADM-008:** Staff maintain event rules, payment instructions and [announcements](communications.md#staff-announcements). Preserve existing acceptance evidence when documents change. [COM-002](communications.md#rules) governs standard automatic notices.
- **ADM-009:** Cancelled registrations may be reopened only by admins manually in the Supabase UI. Reopening is not an application control and must preserve the non-cancelled uniqueness and confirmed-capacity invariants. A cancelled registration otherwise permits a new registration for the same tournament.
- **ADM-010:** Staff may close new registrations even while the registration window is open. Staff cannot reduce capacity below occupied competitor seats under [CAP-009](capacity-and-waitlist.md#rules). Staff can announce event changes manually under [CAT-008](catalog.md#rules).
- **ADM-011:** Staff decide whether to accept a late Pix transfer or decline participation. [PAY-009](payments-and-confirmation.md#rules) governs application refunds. Staff may increase capacity within event limits before confirming additional participants. The deadline does not force a decision, and admin discretion does not bypass the configured capacity limit or refund-recording requirements.
- **ADM-012:** Staff can add and rename tournament tags and edit eligibility descriptions. A tag in use by any registration cannot be deleted, even during concurrent changes. Staff can review assigned tags, change them at any time and check eligibility manually on tournament day. Tag changes require neither notifications nor an audit history.
- **ADM-013:** The staff athlete list identifies each registration’s current offering using its retained purchase or upgrade name snapshot. Renaming or deactivating the catalog product does not change that name. A historical registration without a snapshot shows a localized unavailable label. The list shows the tournament-wide total of all registration records, including cancellations, the tournament-wide confirmed registration count and each discipline’s capacity. These totals do not change with search or pagination. An unset capacity is unlimited. Count occupied seats by confirmed discipline entry. The expanded product and monetary breakdown follows [registration summary](registration-summary.md).
- **ADM-014:** The staff athlete table combines text search with exact filters for the displayed historical registration type and payment status. Filters apply together. A missing historical type remains selectable as unavailable. Use the same payment status in the staff list, filter and registration detail. Show awaiting payment before proof, under review for pending initial proof or approval without a verified receipt, new proof needed after initial rejection and payment confirmed for a verified receipt. Preserve refund pending and refunded outcomes. Show additional proof reviews separately under [PAY-016](payments-and-confirmation.md#rules). Never infer payment from a confirmed, waitlisted, or cancelled registration. The table sorts by athlete name, registration number, historical type, localized payment label, or tag names through clickable column headers. A new column starts ascending. Clicking the active header toggles ascending and descending order. Make the active direction visible and accessible to screen readers. Missing values sort last in either direction. Registration numbers use natural numeric ordering and break equal-value ties. The table provides a matching/total count and a clear-filters action. Tournament summary totals remain independent of all table controls. Narrow layouts stack filters and provide a labelled horizontal table scroller with a visible scrolling hint.
- **ADM-015:** Staff may delete a tournament through the application only if it has no registrations, no generated brackets and no recorded match results. Any one of these blocks deletion, even after registration closes. Cancelled registrations count. Generated pairings count before publication or play, including for manually entered or imported competitors. There is no in-app override.

## Lifecycle boundary

Follow the [registration lifecycle](registration.md#lifecycle-boundary). Track cancellation separately from refund progress so a pending refund cannot prevent a new registration. Flag missing required guardian forms in the athlete list and registration details. Staff verify them before competition. Confirmation does not waive the identity and accompaniment checks under [PRIV-010](consent-and-privacy.md#rules).

Staff can select, confirm or cancel a waitlisted participant. The refund queue lists pending obligations across tournaments in deadline order and supports exact registration-number search. After returning money outside the application, staff record the transfer time and confirm the full amount under [PAY-009](payments-and-confirmation.md#rules).

## Acceptance criteria

- **ADM-AC-001:** A non-admin participant cannot list complete private registration records, access staff notes, or change another participant's status. The [participant directory](consent-and-privacy.md#rules) is also restricted to staff.
- **ADM-AC-002:** Authorized staff can find a registration by registration number and review the permitted data and evidence.
- **ADM-AC-003:** A confirmation request failing payment, eligibility, documentation, or capacity requirements does not confirm a seat.
- **ADM-AC-004:** A payment-proof review records the reviewer and decision time without copying private proof contents into general logs.
- **ADM-AC-005:** When exports are available, an export contains only its agreed fields and excludes restricted safety notes and payment proofs.
- **ADM-AC-006:** A guild admin can manage any tournament without a separate event assignment.
- **ADM-AC-007:** An admin can correct registration data after confirmation without a correction email, while invalid duplicates and capacity/lifecycle violations are still rejected.
- **ADM-AC-008:** Staff can identify each athlete’s historical selected offering. Missing snapshots show an unavailable label. The total includes all statuses, is independent of search, and is shown alongside confirmed count and finite, zero, or unlimited capacity. An empty tournament shows zero registrations.
- **ADM-AC-009:** Searching for part of a tag, club or city in mixed case finds matching athletes. With no other filters, clearing the search restores all registrations. Tournament totals stay unchanged.
- **ADM-AC-010:** Staff can combine tag/name/number search, registration-type filtering, and payment-status filtering. Clearing filters restores every registration. Each data-column header supports keyboard and pointer sorting, toggles direction, and keeps each action attached to the correct athlete. The table distinguishes paid waitlisted and cancelled athletes from unpaid athletes. Replacement evidence uses the newest proof, and refunds remain distinguishable from payment confirmation.
- **ADM-AC-011:** Staff can confirm deletion of an unused tournament. Test each blocker separately, including a cancelled registration, generated pairings without registrations or scores, and recorded results. Even a direct deletion request must fail and leave the tournament and related records intact.
- **ADM-AC-012:** A failed edit explains the problem and preserves entered values. A successful save confirms the change on the management page. Refreshing event data does not erase unsaved edits.

## Deferred questions

- **ADM-Q2:** Which formats and exact fields are needed for later attendance, bracket-preparation, CSV/Excel, and HEMA Ratings exports?

## Related specifications

[Identity](../identity/authentication-and-access.md), [registration](registration.md), [payments](payments-and-confirmation.md), [capacity](capacity-and-waitlist.md), [results](results.md), [privacy](consent-and-privacy.md).

## Staff tournament configuration

Staff can list, create and edit tournaments under the [catalog rules](catalog.md#rules). Open management after creation. Load current settings when editing, preserve unchanged dates and identify the staff member’s time zone. The last successful save takes effect. Keep staff on the page with a dismissible confirmation or a localized explanation of failure.

A date change that makes a competitor a minor preserves the registration. Apply [REG-015](registration.md#rules) for the missing guardian form. Registration owners can see the Pix destination in their payment instructions.

Group the settings into independently collapsible sections. Collapsing a section preserves the current draft. Reveal a collapsed section when it contains an invalid field on submission. Present deletion in a separate danger zone with its restrictions. Ask for confirmation before deletion. Explain any restriction under ADM-015. Exceptional removal of protected tournaments is reserved for a staff IT administrator working directly in the database. See the [operational boundary](../../backend/app/tournaments/README.md#staff-tournament-configuration).

## Staff payment-review screens

Staff can open the review queue from administration navigation, page through pending proofs across tournaments and search by exact registration number. Exclude private contact details, identity documents and safety notes from the queue.

Include the latest undecided initial proof and each undecided additional proof, even when the registration was subsequently cancelled. Open the selected proof with its history, prior decisions, agreed price, deadline, capacity, relevant eligibility requirements and guardian form when applicable. Allow staff to reopen decided records and retry document access without changing participation.

Before approving, staff confirm receipt and enter the actual amount. For active registrations they also acknowledge the applicable participation requirements. Show the [subsidy decision](payments-and-confirmation.md#rules) separately from receipt verification so staff can distinguish guild support from a payment still owed. Require a reason for rejection. Follow [PAY-004](payments-and-confirmation.md#rules) for decisions and [COM-009](communications.md#automatic-notices) for participant notices.

If the selected proof is no longer reviewable, preserve draft fields and require staff to refresh and check the evidence before deciding. Show the saved outcome separately from any notification failure. Provide Portuguese and English interfaces. Cancellation, refunds, waitlist selection and registration corrections remain separate staff actions.

## Registration change review

Staff navigation includes an “Alterações de inscrição” queue across all tournaments.
List pending requests for confirmed registrations at their current upgrade version.
Show the athlete, registration number, tournament, requested tier and quoted price.
Paginate the queue and provide refresh, loading, empty and failure states.
Open registration management to review the request. Applied or superseded requests
and cancelled registrations leave the pending queue.
When verified payments and prior discounts do not cover the destination price,
explain the remaining amount beside the disabled apply action and link to payment
proof review. Checking participation requirements does not waive the payment rule.
