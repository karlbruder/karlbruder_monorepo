# Tournament registration summary

**Created**: 2026-11-30
**Last updated**: 2026-12-23

## Goal

Guild staff need to see how many people have registered, how many competitor seats remain and how much money staff have verified. The summary above the athlete list lets them compare products without counting a participant twice after an upgrade.

## Rules

- **SUM-001:** Only guild admins can read the summary. They can select any tournament. Exclude participant identifiers, private notes and payment proofs.
- **SUM-002:** Count each registration once across the entire tournament, regardless of athlete search, filters or pagination. Include cancellations in the total. Show confirmed and cancelled counts separately.
- **SUM-003:** Show occupied seats, capacity and remaining seats per discipline. Only confirmed discipline entries for [capacity-consuming offerings](capacity-and-waitlist.md#rules) occupy seats. Mark exempt products. Distinguish unlimited capacity from zero capacity and a full tournament. The summary cannot authorize confirmation.
- **SUM-004:** Group registrations and money by current tournament offering. Include offered products with no registrations and inactive products with registrations. Keep distinct offerings separate even when names match. Order by product name. Renaming an offering updates its row without splitting its history. [Registration details](administration.md#rules) preserve the purchased name. Reconcile seats by discipline. Count the registration and its money only once across disciplines.
- **SUM-005:** Show the following BRL amounts for each product and the tournament. Count each verified payment and explicit discount once. Apply the cancellation rules below.

| Amount | What staff see |
| --- | --- |
| Registration value / Valor das inscrições | Agreed price of the current tier before discounts, including unpaid and waitlisted entries. Later catalog prices have no effect. |
| Discounts / Descontos | [Guild subsidies](payments-and-confirmation.md#rules) and [complimentary upgrade discounts](../decisions/0012-registration-upgrades-and-no-downgrades.md) shown as deductions. A shortfall alone creates no discount. |
| After discounts / Após descontos | Supporting subtotal equal to registration value less discounts. |
| Received / Recebido | Verified payments across all tiers less completed application refunds. Proof uploads and discounts contribute no receipts. |

Below the summary, show “Refunds handled outside the application are not reflected in these totals.” No separate refund or net-received column is required.

### Cancellations

Use the [application refund setting at cancellation](payments-and-confirmation.md#deadlines-cancellations-and-refunds), even for payments verified later. An approved payment of R$ 0 is a verified payment. A cancellation never removes the registration from the count.

| Cancelled registration | Registration value and discounts | Received |
| --- | --- | --- |
| No verified payment | Exclude both | Zero |
| Verified payment, application refunds disabled | Keep both | Keep verified receipts |
| Verified payment, application refunds enabled | Exclude both immediately | Keep each receipt until its refund is recorded as completed, then deduct the refunded amount |

### Reliability

- **SUM-006:** Show BRL amounts to two decimal places. For incomplete history, label each affected subtotal as incomplete and show how many registrations lack the necessary information. Include known amounts. A missing price does not invalidate a known receipt. No verified receipts means zero received.
- **SUM-007:** Present counts and money from the same point in time. Refresh after successful changes affecting the summary. Keep the athlete list usable if the summary fails. Offer retry and mark retained totals as outdated. Never display loading or failure as zero.

## Acceptance criteria

- **SUM-AC-001:** For a single discipline with 37 registrations, 28 confirmed and four of those exempt, show 24 occupied seats. At capacity 60, show 36 remaining. Product totals still sum to 37 during a search.
- **SUM-AC-002:** Confirming or cancelling an exempt entry at full capacity changes no occupied seats. Confirmation does not place that entry on the competitor waitlist.
- **SUM-AC-003:** Renaming, repricing or deactivating a product preserves earlier counts and agreed amounts in one row. A different offering with the same name remains separate.
- **SUM-AC-004:** A cancelled R$ 200 entry paid in full retains R$ 200 in value and receipts with application refunds disabled. With refunds enabled, value drops to zero at cancellation. Received stays R$ 200 until the full refund is recorded, then drops to zero. A cancelled entry without verified payment contributes no money.
- **SUM-AC-005:** An empty tournament shows complete zero totals. A missing price marks value and after-discount totals incomplete while known receipts remain visible. Failed refresh shows outdated totals and a retry action.
- **SUM-AC-006:** A non-admin cannot read totals directly. Two tournaments sharing a product have independent totals. A concurrent approval cannot leave product and tournament figures reflecting different moments.
- **SUM-AC-007:** Three people start at R$ 50 and pay in full. Two upgrade to R$ 100. One pays another R$ 50 and the other receives a R$ 50 discount. Show one original and two upgraded registrations, R$ 250 in value, R$ 50 in discounts, R$ 200 after discounts and R$ 200 received.
- **SUM-AC-008:** On a R$ 100 entry with R$ 80 verified, granting a R$ 20 subsidy reduces the after-discounts subtotal from R$ 100 to R$ 80. Received stays R$ 80 either way.
- **SUM-AC-009:** With application refunds disabled, cancelling a fully subsidized R$ 100 entry with an approved payment of R$ 0 retains R$ 100 in value and R$ 100 in discounts. After discounts and Received both show zero.
- **SUM-AC-010:** If the guild returns R$ 100 outside the application against R$ 200 verified, Received still shows R$ 200. The note below the summary explains why.

## Design reference

[WF-26 athlete summary](../design/app-wireframes/index.html#WF-26/list) illustrates the staff view. Event products and prices belong to the [event specification](events/monomachia-2027.md).
