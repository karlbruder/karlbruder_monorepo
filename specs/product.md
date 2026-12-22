# Karlbrüder product

**Created**: 2026-10-17
**Last updated**: 2026-12-22

Visitors use the public website to discover Karlbrüder and its activities. Athletes use the application to enter tournaments and track their participation. Guild staff organize events, review payments and run competitions.

## Application boundaries

- **PROD-001:** The [public website](public-website/presentation-and-navigation.md) introduces the guild, classes, social channels and events. Visitors can follow an event link into the application without creating an account.
- **PROD-002:** One application handles accounts, tournament registration, proof submission, personal status, administration, competition and results. The public website collects no registration data.
- **PROD-003:** Visitors can browse the catalog and details of public, non-internal tournaments without signing in. Internal tournaments are excluded from public listings and restricted to authenticated guild members, including guild staff. Registration and access to personal registrations or payment proofs require authentication.
- **PROD-004:** All Karlbrüder tournaments share one application and backend. [Monomachia 2027](tournaments/events/monomachia-2027.md) is the first major event. Its branding, prices and rules belong to that edition.
- **PROD-005:** Monthly association membership is a separate relationship from tournament participation. Payment and confirmation of one do not establish the other.
- **PROD-006:** Public tournaments may publish [results](tournaments/results.md#confirmed-direction) for anyone to follow. Internal results remain available only to guild members and staff.
- **PROD-007:** Users register only themselves. An account cannot register another athlete, including a minor.
- **PROD-008:** Minor competitors upload the signed legal guardian form. The signing guardian accompanies the athlete during the event. Staff verify both identity documents in person under [PRIV-010](tournaments/consent-and-privacy.md#rules).
- **PROD-009:** [Access](identity/authentication-and-access.md) is cumulative. Regular users manage their own profiles and registrations. Guild members also have internal event access. Guild staff have administrative access across all tournaments. The backend enforces permissions independently of profile edits.
- **PROD-010:** The public website at `karlbruder.com` links to the application at `app.karlbruder.com`. Keep links within the [same environment](architecture.md#application-boundaries). An event registration link opens that event’s details. Selecting Register there preserves the event and language through sign-in.
- **PROD-011:** Participants can register, submit proof, follow a staff decision and replace rejected proof. [Communications](tournaments/communications.md#automatic-notices) defines automatic email. This core journey works independently of competition and results publication.
- **PROD-012:** Regular users can register only for public, non-internal tournaments. Internal tournament access and participation are limited to guild members, including guild staff, and remain subject to the event's other eligibility rules.
- **PROD-013:** Participants pay tournament fees in BRL by Pix. The event determines the available options, amounts, deadlines and receiving account.
- **PROD-014:** Terms disclose the staff-only participant directory and the separate audience for published results. There is no participant-list opt-out. Shared views use limited display fields and preserve internal-event and private-data restrictions. Participants may edit their own permitted registration fields. Staff-only notes and system-managed fields remain protected.
- **PROD-015:** The app provides its Terms of Use at `/terms-of-service` and Privacy Policy at `/privacy-policy`. Both pages are public and available only in Brazilian Portuguese. The shared app footer links to both documents, including on the account access screens. These documents are separate from tournament terms and organizer notices.

### Little Swordsman Game

- **PROD-016:** [Jogo do Esgriminho](esgriminho.md) is an optional Easter egg available across the application independently of tournaments.

## Product scope

The minimum usable release covers the registration and payment review journey in PROD-011. Participants can follow their [registration status](tournaments/registration.md). Submission and proof upload alone never guarantee a seat. Staff review [payments](tournaments/payments-and-confirmation.md) and apply [capacity and waitlist rules](tournaments/capacity-and-waitlist.md). The same privacy and access rules apply throughout.

Association dues, exemptions, membership discounts, equipment inventory and automated payment processing are future capabilities. Tournament registration requires no association subscription. Event fees and membership dues remain separate.

## Acceptance criteria

- **PROD-AC-001:** A visitor can understand the group and find the event or application entry point through the public website.
- **PROD-AC-002:** An authenticated participant can complete the registration, proof submission, and confirmation-tracking journey within the application.
- **PROD-AC-003:** A second tournament offers its own dates, products and rules without inheriting Monomachia branding, prices or capacity.
- **PROD-AC-004:** Tournament participation does not create association membership or mark monthly dues as paid.
- **PROD-AC-005:** Results made public for a non-internal tournament can be viewed without signing in. Internal tournament results cannot be viewed by guests or regular users without guild membership.
- **PROD-AC-006:** A user cannot create a registration for a different athlete through the UI or API.
- **PROD-AC-007:** A minor cannot compete without the signed guardian form and accompaniment by the signing guardian.
- **PROD-AC-008:** A guest can browse public tournament listings and details, but cannot discover internal tournaments through public listings or retrieve their details through the API. An authenticated regular user also cannot access internal tournaments.
- **PROD-AC-009:** A guild member receives regular-user access plus member access, and guild staff receive both plus administrative access. Profile editing cannot elevate the caller's role.
- **PROD-AC-010:** From the Monomachia website, choose English and select Register. The application opens Monomachia details. Starting registration and signing in returns the athlete to that event’s form in English.
- **PROD-AC-011:** Before any matches are scheduled, staff can review proof, request a replacement and confirm payment. A waitlisted participant receives the applicable notice.
- **PROD-AC-012:** A visitor can open either legal page directly or from the account access footer without signing in. The documents show their effective date and remain in Brazilian Portuguese regardless of the app language preference.

- **PROD-AC-013:** Users can open and close the [mascot game](esgriminho.md#acceptance-criteria) without leaving their current task or changing tournament data.

## Related specifications

[Architecture](architecture.md), [application boundary decision](decisions/0001-public-website-and-application.md), [authentication](identity/authentication-and-access.md), [membership](membership/overview.md), [inventory](inventory/overview.md).
