# Open-question index

**Created**: 2026-10-17
**Last updated**: 2026-12-22

There are **no open current-scope decisions** and **10 deferred entries**. Each deferred question is defined in its owning specification.

## Current-scope questions

The guild approves privacy wording, declarations and the basis for each data use outside the application. See [PRIV-011 and PRIV-012](tournaments/consent-and-privacy.md#rules) for the division of responsibilities.

Tournament fees, Pix destination, dates, venue, equipment, regulation and eligibility are [event configuration](tournaments/events/monomachia-2027.md#tournament-configuration).

## Deferred questions

| Owning specification | IDs | Count |
| --- | --- | --- |
| [Catalog extensions](tournaments/catalog.md#deferred-questions) | CAT-Q3 | 1 |
| [Category capacity](tournaments/capacity-and-waitlist.md#deferred-questions) | CAP-Q5 | 1 |
| [Payment gateway](tournaments/payments-and-confirmation.md#deferred-questions) | PAY-Q6 | 1 |
| [Exports](tournaments/administration.md#deferred-questions) | ADM-Q2 | 1 |
| [Results](tournaments/results.md#deferred-questions) | RES-Q4, external correction notifications | 1 |
| [Association membership](membership/overview.md#deferred-questions) | MEM-Q1–MEM-Q5 | 5 |
| **Total** | | **10** |

RES-Q4 concerns only external notices. [Review and republication](tournaments/results.md#confirmed-direction) are already required.

## Implementation and operations work

The cleanup did not resolve or discard remaining technical work. These topics are preserved outside the product-question count so developers can address them in implementation plans and delivery issues:

| Owner | Topics |
| --- | --- |
| [Identity](identity/authentication-and-access.md#authentication-rules) | Verify hosted redirects and provider configuration. Preserve established account routes, session handling, and trusted role checks in future workflows |
| [Storage](platform/data-storage.md#implementation-and-operations-decisions) | Backup, recovery, deletion-request procedures, and limiting public database diagnostics under DATA-008 |
| [Deployment](platform/deployment.md#implementation-and-operations-decisions) | Live rollout, migrations, backups, recovery, Session Manager and DNS cutover |
| [Local development](platform/local-development.md#implementation-decisions) | Verify browser flows and integrations using the configured ports, API forwarding, and test tooling |
| [AWS team access](platform/team-access.md#implementation-and-operations-decisions) | Verify deployed grants; onboarding/removal procedures; emergency access and automation credentials |
| [Inventory](inventory/overview.md#implementation-decisions) | Admin account mapping, field validation, archival/deletion representation |

Local application mail capture uses Mailpit SMTP by default. Production continues to use SES SMTP.

## Decisions already settled

Do not re-ask about the three application roles, global admin access, self-registration, minor participation conditions, guest access to public tournaments, internal-event restrictions, public-results eligibility, application domains/registration route, or the initial release boundary.

The local/production stack split, Supabase UUID ownership, seat assignment only at staff approval, cancellation/refund progression, S3/Ministack storage, SES SMTP, and Cloudflare/EC2 TLS path are also established in the specs. Minor competitors upload a signed guardian form. Staff check both the athlete’s and signing guardian’s identity documents at the event. Final policy wording and live deployment verification may still need work without making settled choices undecided again.

Late Pix transfers are a staff judgment: staff may accept them subject to ordinary capacity checks or decline participation. Application refunds follow [PAY-009](tournaments/payments-and-confirmation.md#rules). Event policies may require the guild to return funds separately. Staff may explicitly increase capacity within event limits, but the system does not increase it or make late-payment judgments automatically.

Waitlist selection is also a staff judgment based on the event, participants, and capacity. The system imposes no queue priority, automatic promotion, mandatory invitation acceptance, or invitation expiry. Staff confirmation of a selected waitlisted participant assigns an available seat without a second payment approval and triggers a [confirmation email](tournaments/communications.md#automatic-notices). Staff handle payment reminders manually.

Pix-only payments in BRL, PDF/JPEG/PNG proofs up to 10 MB, staff access to proof history, a 10-business-day deadline for refunds tracked in the application, unlimited null capacity, an uncapped waitlist, staff closure of new registrations, and the ban on capacity reductions below occupied competitor seats are settled. See [tournament communications](tournaments/communications.md#rules) for standard notices, announcements and sender eligibility. Participant-list opt-out is removed; limited directory/results visibility is disclosed in terms. The guild handles retention manually. The application does not automatically expire records.
