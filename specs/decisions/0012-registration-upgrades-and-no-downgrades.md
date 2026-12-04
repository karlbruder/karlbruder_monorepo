# 0012: Registration upgrades and no downgrades

**Created**: 2026-12-01
**Last updated**: 2026-12-03

| Field | Value |
| --- | --- |
| Status | Accepted direction. |
| Source | Product-owner direction on 1 and 2 December 2026 |

## Context

A participant may buy a registration tier and later make an additional payment
to obtain a higher tier. Admins also need to grant upgrades without payment.
Existing cancellation rules cover full refunds, not partial refunds for a
registration that remains active at a lower tier.

## Decision

Participants request paid upgrades. Staff verifies payments and explicitly applies
the upgrade when verified order payments and existing discounts cover the price.
A staff-initiated upgrade without a paid request is complimentary. Proofs support
payments and are not associated with individual upgrade requests. Uploading
evidence or reaching a price threshold never upgrades a registration automatically.
Preserve its number, earlier purchases, and payment history.

Admins can explicitly grant an upgrade without an additional payment. Retain
structured evidence of the previous tier, new tier, price basis, discount amount,
deciding admin, and decision time. The application must identify complimentary
upgrades and compute discount amounts using retained facts, including through
successive upgrades. Do not infer a discount solely from a gap between price and
receipts. That gap can also represent an unverified payment.
Staff reviews the target price and verified receipts before confirming a complimentary
upgrade. If either amount changes, refresh the preview before applying the decision.

A discount amount is not money received. It creates no payment receipt and never
increases verified payment totals. Later catalog price changes must not rewrite
earlier upgrade or discount values.

Block downgrades for participants and admins in both the application UI and
backend. There is no non-refundable downgrade exception. Before allowing
downgrades in a future change, define partial refunds, tournament-policy
eligibility, refund calculations, treatment of prior discounts, and summary effects.
Existing cancellation and full-refund rules still apply to cancellations.

## Consequences

Additional payment proofs follow
[PAY-011](../tournaments/payments-and-confirmation.md#rules). Uploading proof
does not reset a confirmed registration or release its occupied seat.

Upgrades remain subject to backend authorization, eligibility, and capacity
constraints. Competitor offerings can move to higher-priced competitor offerings.
Capacity-exempt offerings can move to equal- or higher-priced competitor offerings.
Compare the retained current price with the active target price. For Monomachia,
allow Social to Full or Plus, Full to Plus, and Royalty Pass to Full or Plus. Competitor tiers cannot switch to
Royalty Pass. Royalty Pass to Full is an allowed equal-price transition. Moving
from Royalty Pass into a competitor tier requires an available competitor seat
and the applicable eligibility checks before the upgrade can be confirmed. A
failed upgrade leaves the existing Royalty Pass registration intact.

The [registration summary](../tournaments/registration-summary.md) must count each
registration once under its current tier. Sum distinct actual receipts without
multiplying amounts through proof or upgrade history. Complimentary upgrades must
remain identifiable independently of payment totals.

Use three monetary columns: **Registration value**, **Discounts**, and **Received**.
Portuguese labels are **Valor das inscrições**, **Descontos**, and **Recebido**.
Registration value retains the tier price before explicit upgrade discounts.
Show discounts as deductions. Show **After discounts** / **Após descontos** as a
supporting subtotal equal to registration value minus discounts. A discount
explains a deliberate concession and must not be confused with an unpaid amount.
A complimentary upgrade is labeled **Complimentary upgrade** / **Upgrade gratuito**
in the registration details, with its discount amount and attributable history.

For a Social registration paid at R$50 and upgraded to Full at R$100 without
additional payment, record R$100 registration value, R$50 discount, R$50 after
discounts, and R$50 received. If another R$50 was actually paid and verified,
record R$100 registration value, no discount, and R$100 received. Tier assignment
and actual receipts remain independent facts.

Both the athlete registration page and the admin registration page show all
submitted payment proofs for that registration, including evidence of each
additional payment and its review status. They show the granted discount when
one exists. Hide the registration discount section when no discount has ever
been granted. This does not hide the tournament summary Discounts column.

This is an accepted product direction, not a claim of implemented behavior.
