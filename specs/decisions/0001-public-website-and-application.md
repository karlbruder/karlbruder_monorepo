# 0001: Public website and authenticated application

**Created**: 2026-10-17
**Last updated**: 2026-12-22

| Field | Value |
| --- | --- |
| Status | Accepted direction |
| Recorded | 17 October 2026 |
| Sources | Product-owner overview in the specification discussion |

## Context

The repository contains a public website in `landing/` and an application formed by `frontend/` and `backend/`. Earlier [issue #21](https://github.com/karlbruder/karlbruder_monorepo/issues/21) placed a tournament sign-up form on the landing site. The owner clarified that logged-in users should register, submit proof, follow confirmation, and consult tournament results in the application.

## Decision

The public website presents the guild and its events. The application owns authentication, tournament selection, self-registration, personal records, payments and competition results. Public details and published public results are available to guests. Internal events require guild membership or staff access.

## Consequences

- The website can identify a public event to link directly to its application details. The application checks registration availability, permissions and eligibility. This keeps the same rules for visitors arriving from any source.
- Visitors can read event information before signing in. Only the application collects personal registration data and payment proofs.

## Route history

The original October decision named `/tournaments/registration`. That address remains a compatibility redirect. On 22 December 2026 the owner clarified that an event’s Register link should open its own details, avoiding a second event search. See [WEB-003](../public-website/presentation-and-navigation.md#rules) and the [catalog](../tournaments/catalog.md#rules).
