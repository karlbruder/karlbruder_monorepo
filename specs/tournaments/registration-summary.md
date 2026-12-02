# Tournament registration summary

**Created**: 2026-11-30
**Last updated**: 2026-12-02

| Field | Value |
| --- | --- |
| Status | Draft for review. Monetary definitions confirmed by the product owner. |
| Scope | Tournament-wide staff summary. Capacity policy belongs to CAP-011. |
| Applications | frontend, backend |
| Source | Product-owner request of 30 November 2026 and supplied athlete-screen screenshot |

## Goal

Show tournament totals, registrations by product, and monetary totals above the staff athlete list. The backend calculates the complete summary in one request. The screenshot is a layout reference, not an additional source of instructions.

## Rules

- **SUM-001:** Only authenticated guild staff (admins) may read the summary for any tournament. Enforce authorization in the backend. Return no participant identifiers, private notes, or proof data.
- **SUM-002:** Summary scope is the selected tournament, across all pages. Search, status filters, product filters, and pagination in the athlete list do not alter the summary. Count each registration once. Total registrations includes cancellations. Confirmed registrations includes both capacity-consuming and capacity-exempt registrations.
- **SUM-003:** Show occupied competitor seats separately from confirmed registrations. Occupied seats counts only confirmed capacity-consuming registrations under CAP-011. Show configured capacity as a number, including zero, or unlimited for null. Remaining seats is null for unlimited capacity and otherwise capacity minus occupied seats.
- **SUM-004:** Break registrations down by stable tournament offering identity, not display name or price. Preserve historical registrations after product rename, price change, or deactivation. Include currently offered products with zero registrations and historical offerings with registrations. Include an explicit unavailable bucket when historical product identity cannot be recovered. Each row returns total, confirmed, cancelled, and occupied-seat counts. Row totals reconcile with tournament totals. Do not multiply counts through joins to proof history, payments, or refunds.
- **SUM-005:** Show three monetary columns: Registration value, Discounts, and Received. Portuguese labels are Valor das inscrições, Descontos, and Recebido. Registration value uses retained tier prices before explicit upgrade discounts. Discounts use recorded admin upgrade concessions and are displayed as deductions. Show After discounts / Após descontos as a supporting subtotal equal to registration value minus discounts. Neither discounts nor the supporting subtotal are receipts. Retain the price basis and discount history under [ADR 0012](../decisions/0012-registration-upgrades-and-no-downgrades.md). Money received uses distinct verified payments linked to the registration order. Non-cancelled registrations contribute their retained tier values and applicable explicit discounts even before payment, and only verified payments contribute to received money. A paid cancellation retains its registration value, discounts, and received money when the tournament does not support refunds. For a refundable paid cancellation, exclude its registration value and associated discounts immediately on cancellation. Keep its verified receipt in money received until the refund is completed, then deduct the completed refund amount. Use refund eligibility applicable at cancellation, consistent with PAY-009. Later tournament-policy changes do not rewrite that cancellation’s treatment. A cancelled unpaid registration contributes to none of these amounts. Proof uploads are not receipts. Never calculate historical amounts using current catalog prices or counts multiplied by current prices. A discount is an explicit decision, not a value inferred from the difference between tier price and received money. Attribute each registration and its money once to its current offering. Additional proofs and receipts must not duplicate counts, prices, or discounts. Do not show separate refund or net-received totals on this summary.
- **SUM-006:** Return monetary totals per product and for the tournament using the existing BRL payment contract and decimal strings with two fraction digits. This summary does not introduce multi-currency payments. Missing historical monetary facts are not zero. For each monetary metric, return its known subtotal, a completeness flag, and the number of registrations with missing source facts. Missing agreed-price history does not make a verified receipt unknown, and no verified payment means zero received rather than missing data. The UI labels incomplete values. Empty tournaments return complete zero totals. Row known subtotals reconcile with tournament known subtotals.
- **SUM-007:** Produce counts and amounts from one consistent database snapshot. The frontend uses returned totals and only formats labels and currency. Loading and failure must not appear as zero. Provide a summary retry without hiding usable athlete results. Refresh after relevant successful changes, including payment review, cancellation, refund completion and registration correction. Mark retained data as outdated if a refresh fails. Summary availability never authorizes a confirmation or replaces transactional capacity checks.

## Proposed backend contract

`GET /api/staff/tournaments/{tournament_id}/registration-summary`

The endpoint uses the following contract. It takes no athlete-list filters. Use existing staff authentication and error conventions. An unknown tournament returns 404, an unauthenticated request returns 401, and a non-admin returns 403.

| Field | Contract |
| --- | --- |
| `tournament_id`, `generated_at` | Selected identity and snapshot timestamp |
| `counts` | `total`, `confirmed`, `cancelled`, `occupied_seats` integers |
| `capacity`, `remaining_seats` | Nonnegative integer or null for unlimited |
| `money` | `currency: BRL`, `registration_prices`, `discounts`, `after_discounts`, and `received` metric objects. Each metric has `amount`, `complete`, and `missing_registration_count`.  |
| `products[]` | `tournament_product_id` or null for unavailable, `name`, `available_for_registration`, the same `counts` and `money` shape |

An offering’s capacity classification is fixed after its first purchase. The occupied-seat count still counts confirmed registrations separately from the product classification. The selected tournament scopes every lookup and financial association, even when a catalog product is shared across tournaments.

Names identify current products where available. Registration details retain their purchased-name snapshots under ADM-013. A rename must not split a summary row. For a historical-only row, use a retained name and label it historical. Order by display name and then stable identity, with unavailable last. Avoid separate frontend requests per product. Backend query strategy is an implementation choice and must avoid per-registration or per-product query loops.

## Acceptance criteria

- **SUM-AC-001:** A tournament with 37 registrations, including 28 confirmed of which 4 are capacity-exempt, shows 37 total, 28 confirmed, and 24 occupied seats against capacity 60. Product counts sum to 37, regardless of search and pagination.
- **SUM-AC-002:** Confirming a capacity-exempt registration at zero remaining seats leaves occupied seats unchanged and does not produce a capacity waitlist. Cancelling that registration releases no competitor seat. Competitor confirmation still obeys the shared transactional limit.
- **SUM-AC-003:** Renaming, deactivating, or repricing a product preserves historical counts and agreed amounts without duplicate rows. Missing historical identity appears in the unavailable bucket.
- **SUM-AC-004:** In a non-refundable tournament, non-cancelled registrations priced at 50 and 100, with verified receipts of 45 and 100, plus a cancelled paid registration priced at 200 with a receipt of 200, show registration prices of 350 and money received of 345. Cancelling an unpaid registration adds neither its price nor a receipt. Repeated proof submissions do not duplicate money received. In a refundable tournament, cancelling the paid 200 registration reduces registration prices from 350 to 150 while money received remains 345. Completing its 200 refund reduces money received to 145. A pending refund does not reduce money received.
- **SUM-AC-005:** Empty, zero-capacity, unlimited, loading, failed initial load, and failed refresh states remain distinguishable. Missing history is marked incomplete rather than silently valued at zero.
- **SUM-AC-006:** A non-admin cannot read the endpoint. Two tournaments remain isolated. All summary values share a snapshot during concurrent registration and payment updates. The frontend obtains the entire summary through one summary request.

- **SUM-AC-007:** One Social registration paid at R$50, one Full registration upgraded with two verified R$50 payments, and one Full registration upgraded with a R$50 discount show three registrations, registration value R$250, discounts R$50, after discounts R$200, and received R$200. Adding an unpaid Full registration changes those figures to four registrations, R$350, R$50, R$300, and R$200. Each registration appears once under its current tier. Discounts appear as deductions and complimentary upgrades are identifiable in registration details. Catalog repricing does not change retained amounts.

## Design boundaries

Platform rules contain no event-specific product names or prices. Event specifications supply product configuration. The wireframe uses one event only as a review fixture. Its concise capacity annotation does not require explanatory subtitles on every row.

The requested scope is tournament counts, a product breakdown, and three monetary columns with a supporting after-discounts subtotal returned by one backend operation. ADR 0012 extends the earlier two-column design with explicit upgrade discounts. Separate refund and net-received figures are outside this summary. Refund eligibility and actual completion determine cancellation treatment under SUM-005.

## Open questions

None for summary presentation. SUM-Q1 was resolved by the product owner on 1 December 2026. The product owner approved Discounts / Descontos and the three-column presentation on 2 December 2026. Refundable cancellations leave registration prices immediately and money received only after refund completion.

## Design references

[WF-26 athlete summary](../design/app-wireframes/index.html#WF-26/list), including loading, failure, empty, unlimited, zero and full scenarios. The linked wireframe predates the approved Discounts column and supporting After discounts subtotal. Update it with upgrade delivery. Wireframe amounts are fictional. Refundable-cancellation timing follows SUM-005.

## Delivery boundary

This summary does not expand registration purchasing or change REG-004 uniqueness. It reports the existing registration-to-order-item relationship. Tier upgrades and multiple payments on the same registration follow ADR 0012. Multi-item baskets, separate registrations for multiple purchases per person, and category-specific capacity are separate capabilities.
