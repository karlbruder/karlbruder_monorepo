# Karlbrüder frontend

**Created**: 2026-01-11
**Last updated**: 2026-12-27

React and TypeScript application built with Vite. Supabase owns authentication.
FastAPI owns domain rules and data. The public website lives in `landing/`.

Staff can open Comunicação from a tournament to select registrants and compose an
announcement. The sender defaults to the signed-in account. Staff can choose an
eligible `@karlbruder.com` address instead. The review shows the sender and selected
recipients before sending. Message history is shared across the application and shows each outcome.

## Source map

| Location | Responsibility |
| --- | --- |
| `src/main.tsx` | Browser entry point and `BrowserRouter` |
| `src/app/provider.tsx` | Query, auth-session, and language provider composition |
| `src/app/router.tsx` | URL-to-route mapping |
| `src/app/routes/` | Screens, navigation, and feature composition |
| `src/features/` | Auth and tournament registration/payment proofs |
| `src/lib/` | Supabase, Query, and request helpers |
| `src/locales/` | Portuguese and English i18next resources |

[AGENTS.md](AGENTS.md) owns the full layout, dependency, and editing rules.

## Requirements

Install Node.js and npm compatible with the checked-in lockfile. On the Node 20 release line used by the Dockerfile, the locked tooling requires version 20.19 or later.

## Configuration

From `frontend/`:

```sh
cp .env.example .env
```

Fill in the values for your Supabase project:

```dotenv
VITE_SUPABASE_URL=https://PROJECT_REF.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_YOUR_PUBLIC_KEY
VITE_API_BASE_URL=/api
```

Use a publishable key beginning with `sb_publishable_`. All `VITE_*` values enter the browser bundle.

### Account routes and Supabase redirect URLs

| Path | Use |
| --- | --- |
| `/account/sign-in` | Email sign-in |
| `/account/sign-up` | Email sign-up |
| `/account/check-email` | Enter the emailed sign-up code |
| `/account/recover` | Request a password recovery link |
| `/account/new-password` | Set a new password from a recovery link |
| `/account/password` | Change password while already signed in |

Allow these three redirect paths on every applicable origin:
`/account/sign-in`, `/account/new-password`, and `/tournaments/*/registration`.

| Environment | Origins |
| --- | --- |
| Local | `http://localhost:5173` |
| Dev | `https://app-dev.karlbruder.com` |
| Prod | `https://app.karlbruder.com`, `https://app-prod.karlbruder.com` |

Use the Supabase project matching that environment's `VITE_SUPABASE_URL`.
Configure shared projects once. Keep the Google redirect able to return to
`/tournaments/:tournamentId/registration`. Email sign-up sends a one-time code entered on
`/account/check-email`, so it needs no redirect. Keep `/account/sign-in` allowed
while older confirmation links may still be in inboxes. Recovery uses
`redirectTo` with `/account/new-password`, optionally carrying a validated `returnTo` for a deep link.

Enable the email provider and confirmation in each Supabase project. Configure Portuguese templates for every enabled Auth message type under [AUTH-011](../specs/identity/authentication-and-access.md#authentication-rules). Auth email remains Portuguese even when the interface is English.

### Auth email through SES (Supabase custom SMTP)

Follow the [auth email runbook](../docs/runbooks/supabase-auth-email-ses.md) for
Supabase custom SMTP through SES. Keep SMTP credentials in the dashboard or secret
store, never in frontend code, `VITE_*`, READMEs, or env examples.

### Tournament requests

The catalog at `/tournaments` opens details at `/tournaments/:tournamentId`.
Registration uses `/tournaments/:tournamentId/registration`. The legacy
`/tournaments/registration` redirects to the catalog without a valid
`tournament_id`, or to the selected registration route with a valid ID.

The signed-in home shortcut looks for exactly one visible tournament whose
name starts with Monomachia and whose start year is 2027. Without a unique
match, the shortcut is unavailable. The registration page itself uses the ID
in its route.

**Known gaps against [CAT-014–016](../specs/tournaments/catalog.md#rules).**
Event details lack a Register action. The overview also renders competition
navigation and a podium section before the event, including while registration
is open. The management shortcut depends on staff access alone. Internal events lack Start now. The catalog calculates Live and Concluded from dates alone, ignoring manual starts and early final publication.

Keep `VITE_API_BASE_URL=/api`.

| Stack | API forwarding |
| --- | --- |
| Host development | Vite to `API_PROXY_TARGET`, default `http://localhost:8000` |
| Local Compose | Vite to `http://backend:8000`. No Nginx service |
| Production Compose | Separate Nginx service to the backend. The frontend image's Nginx serves static assets |

All three preserve `/api`. Feature API modules use the shared request boundary.
`src/lib/api-client.ts` obtains the current Supabase session for authenticated
requests and limits credentials to the configured backend. Private uploads send
bytes directly to a backend-issued presigned URL, outside the API client.

Follow the [tournament API guide](../backend/app/tournaments/README.md) for registration,
parental-consent-form and proof routes, acceptance tokens, and access restrictions.
The backend supplies declarations in each interface language and preserved-policy
links. Changed terms require explicit acceptance again while retaining personal fields.

### Build configuration

Vite and local Compose read this directory's environment file. Restart Vite after
changing it. Builds require `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`.
`VITE_API_BASE_URL` defaults to `/api`. Validation reports missing names without
printing values and rejects legacy JWT or server-only keys.

Production builds take the project URL as an argument and the publishable key
through a BuildKit secret. Deployment reads the matching GitHub variable and secret
for `dev` or `prod`.

Legacy setups must replace `VITE_SUPABASE_ANON_KEY` with
`VITE_SUPABASE_PUBLISHABLE_KEY` locally and in both GitHub environments. Use a new
publishable key from Supabase. Renaming the old value is insufficient.

For a production Docker build, export the publishable key in your shell and run:

```sh
docker build --target production --no-cache-filter builder \
  --build-arg VITE_SUPABASE_URL=https://PROJECT_REF.supabase.co \
  --secret id=VITE_SUPABASE_PUBLISHABLE_KEY,env=VITE_SUPABASE_PUBLISHABLE_KEY .
```

The pipeline rebuilds the builder stage because secret changes do not invalidate the build cache. Vite includes the publishable key in the browser bundle.

Use Supabase Auth only, with domain requests through FastAPI. Disable the hosted Data API in both cloud environments and review existing and default grants on domain tables. Retire legacy keys only after their remaining consumers migrate.

`GIT_SHA` and `RELEASED_AT` describe the production image build. They are container metadata, not browser runtime configuration.

## Development

Run from `frontend/`:

```sh
npm ci
npm run dev
```

Open the address printed by Vite, normally `http://localhost:5173`.

For container-based development and shared service configuration, follow the [root setup](../README.md#local-setup-with-docker-compose). See [local browser requests](../docs/local-development.md#browser-requests) for API forwarding.

## Monomachia visual baseline

Follow the [current design guidance](../specs/design/README.md). The wireframes are outdated. The dark guild header and light operational
surfaces are the default. The shared application tokens use Karlbrüder charcoal,
ivory, wine, antique gold and steel. Tournament administration follows the
approved light/dark direction of 2026-12-27 with square components, restrained
accents and shallow neutral fencing covers (KBUI-039–042). The public catalog
uses the same cards and a thicker hover boundary without layout movement. Both
catalogs share a Grenze Gotisch heading and a toolbar for name, status and
start-date filters, with result counts and pages of 20. Staff filtering loads
all authorized catalog pages before applying filters. Tournaments without
an available uploaded cover show a deterministic decorative edition cover
(CAT-017). Existing uploads take priority.

Administration and tournament workspaces target a contextual sidebar on desktop
and one contextual drawer on phones. See [the navigation contract](../specs/design/shared-ui-components.md#contextual-workspace-navigation)
and [pending migration](../docs/implementation-gaps.md#contextual-sidebar-navigation).

The header offers Light, Dark, and System appearance and Portuguese and English
language. System follows changes to the device appearance. The app stores both
choices in local storage on the current origin. A supported `lang` query value
still takes precedence on entry. The landing site has its own browser preferences
for now (KBWD-010). Legal document contents remain in Portuguese.

Interface translations use i18next and react-i18next. Resources are grouped by
namespace in `src/locales/`. The language provider preserves the URL and saved
preference when switching languages.

The account avatar stays at the right end of the header beside the language
and appearance controls. Its menu shows the name, email, password change and
sign-out actions. The avatar uses a Google profile photo when available, then
uppercase first and last initials. Accounts without a saved name use their
email initial. Navigation only shows
Administration when the session has the admin role.

Source Sans 3 and Grenze Gotisch ship as local webfonts. Roboto Slab Black is the
display substitute while a licensed Schwager W04 Black webfont is unavailable.
Its rounder letterforms and softer corners can change heading wraps. The
[font licenses](public/font-licenses/) ship with the application.

| Wireframes | Frontend counterpart |
| --- | --- |
| WF-17, WF-07 | Signed-in home and personal registration list |
| WF-01, WF-02 | Catalog and tournament details exist. The registration action and pre-event presentation need alignment with the catalog rules. |
| WF-03 | Sign-in, sign-up, email verification, recovery, and password update |
| WF-04, WF-05, WF-06 | Registration form, Pix and proof, and status panels within the tournament registration route |
| WF-08, WF-24 | Participant corrections and tag selection within the existing registration journey |
| WF-18, WF-19, WF-20, WF-12 | Guild panel navigation, tournament list, settings, deletion confirmation, and document publishing. The tournament list is the current staff entry. |
| WF-27 | Standalone product screen at `/staff/products`, with search, creation, edits, price changes, deactivation, reactivation, and price history |
| WF-21, WF-22 | User directory with inline role editing and feedback |
| WF-26, WF-25 | Athlete list and registration management, including staff tag controls |
| WF-09, WF-10, WF-13 | Payment verification queue and decision, cancellation and refund status, and staff refund recording. Existing access rules and inline confirmations apply. |
| WF-14, WF-15, WF-16 | Results and directory, membership, and inventory remain concept screens. |

WF-11 provides staff waitlist selection and cancellation. An awaiting refund links to the existing refund queue.

## Build and checks

Run `make test-frontend TEST_PROJECT=kb-test-your-name` from the repository root.
It uses the frontend service in `compose.test.yml` without host ports, backend
services, or development credentials. Use a unique project name when other
test stacks may be running. The target removes the project with `down -v`.

From `frontend/`:

```sh
npm run lint
npm run build
npm run preview
```

The build runs TypeScript checks and generates static assets in `dist/`. Preview serves that build locally. It is not a production deployment server.

## Further reading

[Repository setup](../README.md) · [Specifications](../specs/README.md) · [Frontend structure](../specs/decisions/0006-frontend-application-structure.md)

## Staff payment review

Admins can open payment review from the home screen or `/staff/payment-reviews`.
The queue covers all tournaments and supports exact registration-number search.
Each review shows evidence history, document links, eligibility, and capacity.
Staff supplies the received amount for approval or a reason for rejection.
A saved result distinguishes confirmation from waitlist and email failure.

A stale proof or competing decision requires refreshing and inspecting evidence
again. Draft amount and rejection text are retained. Backend authorization and
capacity checks apply to every decision. The interface offers Portuguese and English.
See the [administration specification](../specs/tournaments/administration.md#staff-payment-review-screens).

## Participant payment outcomes and notification links

`/tournaments/77/registration?registration_number=EXAMPLE` opens the
specified owned registration after sign-in. The IDs are examples. Missing or
inaccessible records do not fall back to another registration. Sign-in retains
the complete destination.

Participants see the current rejection reason and can submit a new proof.
Confirmed and waitlist outcomes suppress payment prompts and proof uploads.
Waitlist copy explains that payment is approved without a confirmed seat and that
staff confirmation is required. The status refresh does not depend on email delivery.
Portuguese and English are available. Participants can confirm cancellation
from their registration when the tournament allows refunds. Monomachia keeps this
control hidden. The personal page keeps links to their cancelled
registrations alongside the current registration or creation form. A cancelled
registration stays read-only and shows its refund status separately, with the
amount, deadline, and transfer time when available.

## Staff refunds

Staff can enable refunds in tournament settings when the published cancellation
policy allows them. The setting starts off. The Guild panel links to `/staff/refunds`. Staff can page through outstanding
refunds in deadline order, search by exact registration number, and open the
payment evidence. After making the transfer outside the application, staff
confirms the full amount and enters the transfer time in fixed UTC−03:00. The
queue refreshes after completion and reports any confirmation email failure.
