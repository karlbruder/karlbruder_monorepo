# Tournament capacity and waitlist

**Created**: 2026-10-17
**Last updated**: 2026-12-22

## Goal

Participants need to know whether they have a place. Staff need to accept registrations while a tournament is full and allocate available seats without overbooking.

## Rules

- **CAP-001:** Staff set a competitor limit per tournament or leave capacity unlimited. Any event-specific maximum applies to that tournament alone. Staff set registration and payment dates. Registration includes both opening and closing days in UTC−03:00.
- **CAP-002:** New registrations await payment. Neither registration nor submitting proof reserves a seat or adds someone to the waitlist.
- **CAP-003:** Check capacity at confirmation. Even simultaneous decisions must respect the limit. A registration can occupy at most one seat.
- **CAP-004:** Cancellation immediately releases any occupied seat, independently of refund progress. Repeating cancellation cannot release another seat.
- **CAP-005:** Staff choose whom to confirm from the waitlist. They check eligibility, including required parental consent, and seat availability without a second payment approval. Staff decide whether to contact the participant beforehand. Once staff confirm the place, the application automatically emails the participant under [COM-005](communications.md#automatic-notices). There is no queue priority, automatic promotion, required invitation, acceptance step or invitation expiry.
- **CAP-006:** Show whether registration is open and distinguish a confirmed place from a waitlist entry. Displayed availability can change before confirmation.
- **CAP-007:** Only confirmed competitor registrations occupy seats. When staff approve an eligible competitor’s payment, confirm the registration if a seat is available. Otherwise place the athlete on the waitlist and notify them by email.
- **CAP-008:** The waitlist has no size limit. Staff may close new registrations independently of capacity and dates. When registration is open and seats are full, warn applicants choosing a competitor product before submission that payment approval will lead to the waitlist unless a place opens.
- **CAP-009:** Reject any capacity reduction below occupied seats, including a change from unlimited capacity. Existing registrations remain unchanged.
- **CAP-010:** Only staff can increase capacity, within event limits. Accepting a late payment under [PAY-013](payments-and-confirmation.md#rules) never raises the limit.
- **CAP-011:** Staff classify each offering for its tournament before its first purchase. A different classification after purchase requires a new product. A capacity-exempt offering requires the usual eligibility and payment checks but never occupies a seat, enters the competitor waitlist or qualifies for [roster import](competition.md#preparation-and-participation).
- **CAP-012:** Upgrading between competitor offerings preserves the seat. Moving from an exempt offering to a competitor offering requires eligibility and an available seat when staff apply the upgrade. A failed upgrade leaves the original registration intact.

## Acceptance criteria

- **CAP-AC-001:** A valid competitor registration at a full event first awaits payment. Approval while still full puts it on the waitlist.
- **CAP-AC-002:** With one seat remaining and two simultaneous eligible confirmations, at most one succeeds.
- **CAP-AC-003:** Cancelling a confirmed competitor releases one seat immediately. A repeated cancellation or later refund releases none.
- **CAP-AC-004:** Staff can confirm an eligible waitlisted athlete out of order when a seat opens without requesting another payment or acceptance. Confirmation triggers one email attempt. A failed attempt leaves the seat assigned.
- **CAP-AC-005:** A competitor can submit proof at a full event. Approval while full results in a waitlist email and no occupied seat.
- **CAP-AC-006:** A tournament with unlimited capacity can confirm a 61st eligible competitor. A different tournament’s limit does not apply.
- **CAP-AC-007:** With ten occupied seats, setting the limit to nine fails and preserves the existing limit and registrations.
- **CAP-AC-008:** At a full event, the warning appears for a competitor product and disappears when the applicant selects an exempt product. Staff closure prevents new registrations for both.
- **CAP-AC-009:** Releasing or adding seats leaves the waitlist unchanged until staff act. A waitlist confirmation and a payment approval competing for the last seat cannot both allocate it.
- **CAP-AC-010:** At zero capacity, staff can confirm and cancel an eligible paid exempt registration without changing occupied seats. Renaming or repricing the product preserves its classification. Staff cannot change the classification after purchase.
- **CAP-AC-011:** At capacity, a confirmed competitor can upgrade without taking another seat. A holder of an exempt offering cannot complete an upgrade into competition until a seat is available.

Free registration and category-specific limits remain future work.

## Deferred questions

- **CAP-Q5:** If category-specific limits are introduced, how should they interact with the tournament's total capacity?

## Related specifications

[Catalog](catalog.md), [registration](registration.md), [payments](payments-and-confirmation.md), [administration](administration.md), [communications](communications.md).
