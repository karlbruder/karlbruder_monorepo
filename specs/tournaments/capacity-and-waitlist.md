# Tournament capacity and waitlist

**Created**: 2026-10-17
**Last updated**: 2026-12-02

| Field | Value |
| --- | --- |
| Status | Draft |
| Scope | Capacity protection and waitlist administration |
| Applications | frontend, backend |
| Sources | Product-owner [registration answers](registration.md); [#20](https://github.com/karlbruder/karlbruder_monorepo/issues/20); Monomachia source requirements, sections 4 and 8 |

## Goal

Keep confirmed participation within event limits and provide an explicit path for participants when seats are unavailable.

## Rules

Capacity references below apply to capacity-consuming competitor registrations. Confirmed capacity-exempt registrations are excluded from occupied-seat counts, capacity-edit minimums, and full-event waitlist decisions.

- **CAP-001:** Guild staff (admins) configure the tournament's total competitor capacity and registration/payment dates. A null `competitor_capacity` means unlimited capacity until staff sets a limit. Initial capacity is tournament-level in the single-discipline model. Registration runs from opening day through closing day in fixed UTC−03:00. Per-category capacity is a future extension.
- **CAP-002:** New registrations start as `awaiting_payment` and do not reserve a seat, even when the tournament is full. `waitlist` is assigned after staff approves payment when no seat is available, not when the form is first submitted. A waitlist entry is not a confirmed seat.
- **CAP-003:** Every staff confirmation checks and assigns capacity transactionally, whether it follows payment approval or selection from the waitlist. Concurrent confirmations must not exceed configured capacity. Repeating confirmation must not allocate the same registration a second seat.
- **CAP-004:** Cancellation immediately releases any occupied seat, independently of refund progress. Repeating cancellation must not release the same seat twice. There is no pre-approval review reservation to expire.
- **CAP-005:** Guild staff (admins) decide who to select from the waitlist based on the event, participants, and available capacity. The system imposes no queue priority, automatic promotion, mandatory invitation/acceptance stage, or invitation-expiry rule. Staff decides whether to contact a participant before confirming them. Releasing or adding capacity does not itself promote anyone. Staff confirmation of a selected waitlisted participant requires an available seat and the ordinary eligibility checks; their payment is already approved.
- **CAP-006:** The UI accurately communicates registration availability, waitlist status, and confirmation. A displayed seat count cannot substitute for the backend allocation decision.
- **CAP-007:** Only confirmed capacity-consuming registrations consume capacity. Neither `awaiting_payment` nor `awaiting_payment_confirmation` reserves a seat. Proof can be stored for manual review even when the event is full. Approval without an available seat produces `waitlist` and an email notification.
- **CAP-008:** The waitlist has no size limit. Staff may close new registrations to control queue growth and refund workload. When the event is full but registrations remain open, warn users before submission that payment approval will lead to the waitlist unless a seat becomes available. Form submission still starts in `awaiting_payment`.
- **CAP-009:** Reject any capacity change below the number of occupied competitor seats, including a change from unlimited capacity to a finite limit. This constraint applies to admins without an override. A rejected capacity edit must not cancel registrations or release seats. To lower capacity further, staff must first handle cancellations through the normal workflow.
- **CAP-010:** Staff may explicitly increase configured capacity, including when deciding whether to accept late Pix payments. The system never increases capacity automatically or confirms more participants than the configured limit. Late-payment acceptance or declined participation remains a staff judgment under PAY-006 and PAY-013. Refund eligibility follows the tournament policy.

- **CAP-011:** Each tournament offering declares whether it consumes competitor capacity. Staff may change this classification only before the first purchase of that offering. After that, use a new product for a different classification in the tournament. Existing offerings default to capacity-consuming during migration. Do not identify exemptions by name or silently change occupied seats. A capacity-exempt registration still requires payment approval and eligibility checks, but confirmation does not require an available competitor seat. Its cancellation releases no competitor seat. Full-event warnings describe the selected product. Historical exceptions require explicit staff reconciliation before rollout.

An upgrade between competitor offerings keeps its seat. Moving from a capacity-exempt offering to a competitor offering requires an available seat and eligibility checks in the same transaction. See [decision 0012](../decisions/0012-registration-upgrades-and-no-downgrades.md).

## Confirmed allocation policy

The latest registration answers supersede issue #20's creation-time waitlisting and the earlier draft's review reservations. Registration and proof submission consume no capacity. For capacity-consuming registrations, staff confirmation assigns a seat, either during payment approval or later when staff selects a waitlisted participant. Payment approval when the event is full produces a waitlist entry and notification email.

Storing evidence does not require an available seat. Cancellation releases a seat immediately, even while its refund is awaiting processing. Null capacity means unlimited; the waitlist is uncapped. Selecting and confirming a waitlisted participant is a staff judgment, with no system-enforced priority or automatic promotion.

## Acceptance criteria

- **CAP-AC-001:** Creating a valid registration when the event is full produces `awaiting_payment` without consuming capacity. Staff approval of payment without an allocatable seat produces `waitlist` rather than a confirmed seat.
- **CAP-AC-002:** With one confirmable seat remaining and two concurrent valid confirmation requests, at most one is confirmed.
- **CAP-AC-003:** Cancelling a confirmed capacity-consuming registration releases its seat immediately. Repeating cancellation or later recording its refund does not release another seat.
- **CAP-AC-004:** Authorized staff may select a waitlisted participant regardless of queue position and confirm them if an eligible seat is available. No fixed invitation-acceptance or expiry stage is required by the system. Confirmation cannot overbook the event or allocate a second seat to the same registration.
- **CAP-AC-005:** A valid proof can be stored for manual review when the tournament is full, and `awaiting_payment_confirmation` consumes no capacity. Staff approval then produces waitlist status and an email rather than overbooking the event.
- **CAP-AC-006:** Null capacity permits confirmations without a finite seat limit; setting a finite limit still cannot put confirmed participation above it.
- **CAP-AC-007:** An admin capacity edit below confirmed participation is rejected without changing registration statuses or occupied seats.
- **CAP-AC-008:** An open, full event warns applicants about the waitlist. Explicit staff closure prevents new registrations through the backend; reaching capacity alone does not close them.
- **CAP-AC-009:** Cancellation or a capacity increase leaves waitlisted registrations unchanged until staff explicitly confirms a selected participant. Competing confirmations from payment review and waitlist selection share the same capacity check.

- **CAP-AC-010:** A capacity-exempt offering can be confirmed after the applicable payment and eligibility checks at full or zero competitor capacity. Confirmation and cancellation do not change occupied competitor seats. Renaming or repricing the product does not change the offering classification. Changing that classification after its first purchase is rejected.

## Open questions

None for tournament-level capacity or waitlist selection. Staff discretion is the agreed policy under CAP-005; it is not an undecided automation rule.

Actual event capacity is [Tournament configuration](events/monomachia-2027.md#tournament-configuration). Late payments are decided manually under [payment rules](payments-and-confirmation.md#rules).

## Implementation decisions

`Tournament.is_registration_closed` stores staff closure independently of the date window and capacity. Registration creation enforces it. Payment-review approval can confirm participation. Tournament editing enforces the confirmed-capacity minimum under the same tournament lock.
Staff reads the waitlist at `GET /api/staff/tournaments/{tournament_id}/waitlist` and confirms a selected registration at `POST /api/staff/tournaments/{tournament_id}/registrations/{registration_number}/confirm`. Both operations require an admin. Confirmation checks the parental consent form when required. It does not send email. Free tournament registration and its entry into the waitlist are future work.

Payment review locks the tournament before the registration and counts only
confirmed registrations while holding those locks. Null capacity permits confirmation.
A full tournament produces a waitlist entry, with no automatic promotion.
Waitlist confirmation uses the same lock order and capacity check. Automatic participant selection, promotion, and invitation expiry remain outside the agreed policy.

### Deferred concurrency verification

The dedicated payment-review race tests and shared pytest methodology are deferred
to a [separate testing issue](../platform/testing.md). CAP-003 and CAP-AC-002 remain
required behavior. Transaction locks remain implemented. Ordinary capacity tests
do not replace verification with overlapping requests.

## Deferred questions

- **CAP-Q5:** If category-specific limits are introduced, how should they interact with the tournament's total capacity?

## Related specifications

[Catalog](catalog.md), [registration](registration.md), [payments](payments-and-confirmation.md), [administration](administration.md), [communications](communications.md).
