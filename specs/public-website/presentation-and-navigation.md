# Public website presentation and navigation

**Created**: 2026-10-17
**Last updated**: 2026-12-30

Visitors should be able to discover Karlbrüder, find classes and follow an event from its public announcement to registration in the application.

## Rules

- **WEB-001:** The homepage introduces the guild, historical and Olympic fencing, training, contact options and social channels. Make classes and upcoming events easy to find.
- **WEB-002:** The [Monomachia page](../tournaments/events/monomachia-2027.md#rules) presents the event in Portuguese and English and links to its official Instagram. Keep navigation and event information readable on phones and desktops.
- **WEB-003:** Register opens the selected edition’s public tournament details in the application. Preserve the environment and language. If the edition cannot be identified uniquely, the action does not navigate away. Visitors can read details before signing in. The application handles [registration](../tournaments/registration.md#rules).
- **WEB-004:** Maintain public event copy separately from the tournament catalog. Published facts must agree with the event. Only announce confirmed details. Resolving a public tournament’s identity for navigation does not require copying its registration form or all its offerings. The event page may list and open tournament documents that staff made public through the [public documents API](../tournaments/catalog.md#public-document-access). Show available document links below the registration action. Hide missing or private documents and leave the page usable if the list cannot load. A temporary failure opening a document allows a retry. Other event facts stay in the public site’s own copy.
- **WEB-005:** Keep account access, private registration records, payment proofs and safety information out of public pages and assets.
- **WEB-006:** The homepage lists guild partners. The Monomachia banner may also display that event’s sponsors. The event page lists only sponsors of that event.

## Acceptance criteria

- **WEB-AC-001:** From the homepage on mobile and desktop, a visitor can find classes, open Monomachia and follow its social link. A partner that does not sponsor Monomachia appears only on the homepage.
- **WEB-AC-002:** With several tournaments listed, choose English and select Register on Monomachia 2027. The application opens that edition’s details in English without requiring a catalog search. Repeat the action in Portuguese.
- **WEB-AC-003:** Opening or refreshing `/monomachia` directly displays the event page. The home link returns to the guild homepage.
- **WEB-AC-004:** If the lookup fails, returns no match or finds multiple possible editions, selecting Register leaves the visitor on the event page. Neither the catalog nor another tournament opens.

## Related specifications

[Application boundary](../decisions/0001-public-website-and-application.md), [catalog](../tournaments/catalog.md), [institutional design](../design/institutional-site-experience.md), [deployment](../platform/deployment.md).
