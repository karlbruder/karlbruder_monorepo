# Local development environment

**Created**: 2026-12-04
**Last updated**: 2026-12-22

The local seed gives you a populated application to explore during onboarding.
It includes four tournaments, ten competitors and three staff accounts, with
registrations shared across events. All participant data is synthetic.

## Get started

Follow the [setup guide](../README.md#local-setup-with-docker-compose) to configure
and start the services. From the repository root, populate the local database:

```sh
make db-seed
```

Open `http://localhost:5173` and sign in with an account from the table below.
New mock accounts use **`Test#1234!`** and are created with email verification
already completed. Existing accounts with the same email are reused unchanged.

Use `make db-reset` when you want a fresh copy of the seeded environment. This
**deletes local application data and all uploads in the local Ministack bucket**,
then recreates the seed data and sample proofs. Ministack must be running. The
bucket and its browser access settings are retained. Sign-in accounts live in the configured hosted
Supabase project and are reused after a reset. Backend account seeding requires
`SUPABASE_SERVICE_ROLE_KEY` for that project.

## What to explore

A **tournament** offers one or more entry options. A **registration** connects a
participant to an event and their selected option. A participant can register for
several tournaments. **Tags** group registrations within an event, and a
registration can have no tags, one tag or several.

The fixtures give you different access and pricing scenarios:

| Tournament | Development scenario |
| --- | --- |
| Monomachia | Public event with multiple entry options. |
| Torneio das Flores | Public event with one paid entry option. |
| Liga de Inverno | Free internal event for guild members and staff. |
| Liga Aberta Paulista | Free public event with tags and capacity for 100 competitors. |

Use a regular account to explore public events, a guild member to access the
internal league, or a staff account to manage all events. Matheus also has
participant registrations, so you can explore both experiences with one account.

## Mock accounts and participant journeys

This table is the source of truth for account names, roles and registrations.
In the registration column, Flores, Inverno and Aberta Paulista abbreviate the
tournament names above.

| Email                | Name      | Role                | Local registrations                              |
| -------------------- | --------- | ------------------- | ------------------------------------------------ |
| `felipe@test.com`    | Felipe    | Guild member        | Monomachia Plus, Flores, Inverno                 |
| `victor@test.com`    | Victor    | Regular user        | Monomachia Plus, Flores, Aberta Paulista        |
| `sabrina@test.com`   | Sabrina   | Guild member        | Monomachia Plena, Inverno, Aberta Paulista      |
| `chris@test.com`     | Chris     | Guild member        | Monomachia Royalty Pass, Flores, Aberta Paulista |
| `breno@test.com`     | Breno     | Regular user        | Monomachia Plus, Aberta Paulista                 |
| `francesco@test.com` | Francesco | Guild staff (admin) | None                                             |
| `matheus@test.com`   | Matheus   | Guild staff (admin) | Flores, Inverno                                  |
| `carlos@test.com`    | Carlos    | Guild staff (admin) | None                                             |
| `ana@test.com` | Ana | Guild member | Monomachia Social, Flores, Inverno, Aberta Paulista |
| `daniel@test.com` | Daniel | Regular user | Flores, Aberta Paulista |
| `julia@test.com` | Julia | Guild member | Monomachia Plena, Inverno, Aberta Paulista |
| `pedro@test.com` | Pedro | Regular user | Aberta Paulista |
| `luiza@test.com` | Luiza | Regular user | Flores, Aberta Paulista |

## Tag examples

Use the following registrations to explore tag selection and filtering.
All other seeded registrations start without tags. Tags belong to the registration,
so the same person can have different selections in different events.

| Account | Tournament | Tags |
| --- | --- | --- |
| Ana | Monomachia | Mystai, Neophytoi, Amazones |
| Sabrina | Monomachia | Amazones |
| Julia | Monomachia | Amazones |
| Victor | Aberta Paulista | 35+, Canhotos |
| Sabrina | Aberta Paulista | Em formação |
| Chris | Aberta Paulista | Estreantes, Em formação |
| Breno | Aberta Paulista | 35+ |
| Ana | Aberta Paulista | Estreantes, Em formação, Canhotos |
| Daniel | Aberta Paulista | 35+ |
| Julia | Aberta Paulista | Em formação, Canhotos |
| Pedro | Aberta Paulista | Estreantes, Em formação |

## Working with the fixtures

`make db-seed` adds missing registrations and preserves existing registrations
and tag selections. Use `make db-reset` to restore the roster shown here after
experimenting. Existing sign-in accounts retain their passwords, roles and
profile details when you reseed.

### Registration states

Use these accounts to explore the registration lifecycle. Amounts, receipts and
proofs are synthetic. Proofs are labelled as development samples and stored in
local Ministack. Seeding sends no emails and makes no real transfers.

| Account | Tournament | Scenario |
| --- | --- | --- |
| Felipe, Breno | Monomachia | Paid and confirmed. |
| Matheus, Ana | Flores | Paid and confirmed. |
| Chris, Julia | Monomachia | Proof submitted, awaiting confirmation. |
| Daniel | Flores | Proof submitted, awaiting confirmation. |
| Luiza | Flores | Cancelled before payment. |
| Pedro | Aberta Paulista | Cancelled. |
| Victor | Monomachia | Paid upgrade from Plena to Plus, with two receipts. |
| Sabrina | Monomachia | Complimentary upgrade from Social to Plena. |

All other entries await payment, including free league entries. The current
registration flow does not automatically confirm free entries. New scenarios are
also applied to existing entries that still await payment and have no documents.
Entries you have already reviewed or changed are preserved. Use `make db-reset`
to restore every scenario from scratch.

If seeding reports that registration is closed, check the event's registration
dates. For schema setup and migration problems, see the
[database migration guide](database-migrations.md). For automated browser checks,
see the [E2E guide](../e2e/README.md), which uses a separate disposable environment.

## Local browser uploads

The backend reaches Ministack at `http://ministack:4566`. Browsers use
`http://localhost:4566`. If a signed upload redirects, check the persisted
bucket’s region. It may differ from the process default after a restart.
The backend looks up that region before signing local browser uploads.
Cloud uploads use the configured deployment region.

## Browser requests

The frontend development server forwards same-origin `/api` requests to the backend without stripping the prefix. Use that path from port 5173. Direct cross-origin requests to port 8000 are outside the local allowlist.

The separate historical wireframe preview uses port 4000. See the [design warning](../specs/design/README.md) before using it.
