# Public website presentation and navigation

**Created**: 2026-10-17
**Last updated**: 2026-12-21

| Field | Value |
| --- | --- |
| Status | Draft |
| Scope | Initial public website and application handoff |
| Applications | landing |
| Sources | Product-owner overview; [#1](https://github.com/karlbruder/karlbruder_monorepo/issues/1), [#21](https://github.com/karlbruder/karlbruder_monorepo/issues/21), [#24](https://github.com/karlbruder/karlbruder_monorepo/issues/24) |

## Goal

Help visitors arriving from Facebook, Instagram, Google search, and other channels understand Karlbrüder and discover its activities.

## Rules

- **WEB-001:** The public single-page application presents the group and provides clear navigation to its activities, social channels, and the tournament application when available.
- **WEB-002:** The Monomachia entry point may present event information and link to the event's Instagram page. Event branding must preserve readable content and navigation on phones and desktops.
- **WEB-003:** Registration calls to action lead to `/tournaments` on that environment's application origin. The public site does not look up tournament IDs. Prod uses `app.karlbruder.com`. Dev uses `app-dev.karlbruder.com`. The public website is `karlbruder.com` in prod and `dev.karlbruder.com` in dev. Account sessions, registration forms, proof uploads, and personal registration status are owned by `frontend/` and `backend/`. The deployed landing image takes the origin from `APPLICATION_BASE_URL` at build time.
- **WEB-004:** The public site presents event information and links to the official event page and application registration. Content is maintained in the public site without fetching tournament facts from the backend. It must agree with configured event facts; unknown values must not be invented.
- **WEB-005:** Public assets and pages must not expose personal registration data, payment proofs, or private safety information.
- **WEB-006:** The homepage presents the group's partners. The Monomachia page presents its event sponsors. A homepage partner appears on the event page only when it sponsors Monomachia.

## Journey

A visitor discovers the group, follows an event link, and enters the application. Public tournament listings and details can be browsed without signing in. Registration requires sign-in, which the application handles along with the selected tournament context. Internal tournaments remain restricted to guild members, including guild staff (admins).

## Acceptance criteria

- **WEB-AC-001:** A visitor can identify the group and follow the intended social or event link on phone and desktop.
- **WEB-AC-002:** Once the application entry is released, an event's Register action reaches that tournament's application flow rather than submitting a public-site form.
- **WEB-AC-003:** A direct visit or browser refresh on a supported public route renders the correct page through the chosen hosting configuration.

## Implementation baseline

On 17 October 2026, `landing/src/App.js` has homepage and `/monomachia` routes. The inspected Monomachia page links to `https://www.instagram.com/monomachia.karlbruder`. The existence of the page does not verify an API-backed registration flow.

Issue #21's landing-form placement is superseded by [decision 0001](../decisions/0001-public-website-and-application.md). The issue has not been updated as part of writing this specification.

## Open questions

None. Public-site content and links are maintained separately from the backend. The application domain and registration route are decided by PROD-010.

## Related specifications

[Product](../product.md), [catalog](../tournaments/catalog.md), [Monomachia 2027](../tournaments/events/monomachia-2027.md), [deployment](../platform/deployment.md).
