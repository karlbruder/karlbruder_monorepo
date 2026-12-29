# Application route and view inventory

**Created**: 2026-12-29
**Last updated**: 2026-12-29

A working list for the application redesign. It covers the 30 explicit routes, the fallback redirect and important views within those routes. It does not include the separate `landing/` website or planned features. Source baseline: `b1ceef0`.

**Styling:** “Needs redesign” means a specific conflict was found in the code. “Promising · review” means the screen follows an approved direction but still needs a full visual check. “Review needed” means compliance has not been established. Do not treat a shared sidebar or passing tests as design approval.

**Access:** Public* tournament views are subject to event access and competition release. Registration requires sign-in to complete. Staff means authenticated guild staff. The backend remains responsible for access control.

**Navigation:** Global, Tournament, Staff and Staff tournament use the refactored sidebar and mobile drawer. Focused match views intentionally use a compact workspace. The sidebar is implemented, but not every state has been visually verified.

## Pages and routes

| View | Route | Access | Navigation | Styling |
| --- | --- | --- | --- | --- |
| Personal home / guild panel shortcut (A01) | `/` | Signed in | Global | Review needed |
| Public tournament catalog (A02) | `/tournaments` | Public | Global | Promising · review |
| Staff tournament catalog (A03) | `/staff/tournaments` | Staff | Staff | Promising · review |
| Tournament overview (A04) | `/tournaments/:tournamentId` | Public* | Tournament | Needs redesign |
| Qualification and round detail (A05) | `/tournaments/:tournamentId?view=qualification` | Public* | Tournament | Needs redesign |
| Final phase and round detail (A06) | `/tournaments/:tournamentId?view=finals` | Public* | Tournament | Needs redesign |
| Final standings / podium (A07) | `/tournaments/:tournamentId?view=results` | Public* | Tournament | Needs redesign |
| Public match details (A08) | `/tournaments/:tournamentId/matches/:matchId` | Public* | Focused match | Review needed |
| Tournament registration entry, form and existing participation (A09) | `/tournaments/:tournamentId/registration` | Public / signed in | Tournament | Review needed |
| Personal registrations (A10) | `/registrations` | Signed in | Global | Review needed |
| Terms of use (A11) | `/terms-of-service` | Public | Global | Review needed |
| Privacy policy (A12) | `/privacy-policy` | Public | Global | Review needed |
| Sign in (A13) | `/account/sign-in` | Public | Global | Review needed |
| Account sign-up (A14) | `/account/sign-up` | Public | Global | Review needed |
| Check email / verification (A15) | `/account/check-email` | Public | Global | Review needed |
| Password recovery request (A16) | `/account/recover` | Public | Global | Review needed |
| Reset password (A17) | `/account/new-password` | Recovery link | Global | Review needed |
| Change password (A18) | `/account/password` | Signed in | Global | Review needed |
| Legacy registration link (A19) | `/tournaments/registration?tournament_id=…` | Redirect | Redirect | N/A |
| Unknown route (A20) | `*` | Redirect | Redirect | N/A |
| Create tournament (S01) | `/staff/tournaments/add` | Staff | Staff · active item gap | Review needed |
| Tournament settings and documents (S02) | `/staff/tournaments/:tournamentId` | Staff | Staff tournament | Promising · review |
| Athletes and registrations list (S03) | `/staff/tournaments/:tournamentId/athletes` | Staff | Staff tournament | Review needed |
| Athlete / registration detail (S04) | `/staff/tournaments/:tournamentId/athletes/:registrationNumber` | Staff | Staff tournament | Review needed |
| Tournament waitlist (S05) | `/staff/tournaments/:tournamentId/waitlist` | Staff | Staff tournament | Review needed |
| Tournament communication (S06) | `/staff/tournaments/:tournamentId/messaging` | Staff | Staff tournament | Needs redesign |
| Bracket and match management (S07) | `/staff/tournaments/:tournamentId/brackets` | Staff | Staff tournament | Needs redesign |
| Staff match scoring (S08) | `/staff/tournaments/:tournamentId/brackets/matches/:matchId` | Staff | Focused match | Review needed |
| Payment-proof review queue (S09) | `/staff/payment-reviews` | Staff | Staff | Review needed |
| Payment-proof review detail (S10) | `/staff/payment-reviews/:registrationNumber` | Staff | Staff · active item gap | Review needed |
| Registration change requests (S11) | `/staff/upgrade-requests` | Staff | Staff | Review needed |
| Refund queue (S12) | `/staff/refunds` | Staff | Staff | Review needed |
| Product catalog (S13) | `/staff/products` | Staff | Staff | Review needed |
| User accounts (S14) | `/staff/users` | Staff | Staff | Review needed |

## Views within pages

Access and navigation follow the parent page above. These are not additional routes.

| View | Parent | Styling |
| --- | --- | --- |
| Guest registration entry and sign-in prompt (V01) | A09 | Review needed |
| New registration and consent (V02) | A09 | Review needed |
| Existing participation, payment proof and cancellation (V03) | A09 | Review needed |
| Registration edit / upgrade (V04) | A09 | Review needed |
| Settings subpanels and confirmation (V05) | S02 | Review needed |
| Staff registration edit and decision states (V06) | S04 | Review needed |
| Message recipient picker, editor, review and history (V07) | S06 | Needs redesign |
| Bracket roster, pairing, rounds and publication (V08) | S07 | Needs redesign |
| Match scoring and correction dialogs (V09) | S08 | Review needed |
| Product create, edit, price and review (V10) | S13 | Review needed |
| Esgriminho game (V11) | A02 | Review needed |
| Desktop sidebar, collapsed rail and account/preferences menu (V12) | Shared shell | Promising · review |
| Mobile navigation drawer and context switch (V13) | Shared shell | Promising · review |
| Session restoration, expired session and access denied (V14) | Protected routes | Review needed |

## What needs attention

| Area | Finding |
| --- | --- |
| Tournament overview, phases, results and staff brackets | [Competition styles](../frontend/src/features/brackets/styles/tournament-bracket.css) use rounded panels and decorative treatments that conflict with the square, restrained defaults in KBUI-001/040/041. Match workspaces need a separate review because they have additional overrides. |
| Tournament communication | The [message composer](../frontend/src/features/messaging/components/message-composer.css) uses a rounded, shadowed card and rounded toolbar controls. |
| Create tournament | The staff sidebar does not mark the tournament catalog as active on `/staff/tournaments/add`. |
| Payment review detail | The staff sidebar does not mark the payment queue as active on `/staff/payment-reviews/:registrationNumber`. |
| Internal tournament competition | The staff start signal is not implemented, so internal competition stays hidden. See [implementation gaps](implementation-gaps.md#competition). |
| Remaining views | Review desktop and mobile, light and dark, Portuguese and English, and relevant loading, empty, error, success, focus and dialog states. |

Use the current [design specifications](../specs/design/README.md), [route map](../frontend/src/app/router.tsx) and [navigation configuration](../frontend/src/app/routes/use-workspace-navigation.ts) for details. The historical wireframes are outdated. Record the reviewed commit and states before marking a page compliant.
