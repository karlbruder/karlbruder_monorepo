# Karlbrüder backend

**Created**: 2026-01-09
**Last updated**: 2026-12-28

FastAPI service for the Karlbrüder application, using PostgreSQL for persistence and Poetry for dependency management.

Staff messaging exposes a side-effect-free preview, message creation, and shared
message history under `/api/staff/messaging`. `POST /messages` sends a reviewed
preview. Tournament recipient choices are provided by
the tournament API. Messaging accepts recipient account identities in its request.
Preview tokens expire after 30 minutes and are signed with a key derived from the
backend Supabase service role key. Message creation records the message and recipient
snapshots before sending. Repeating it with the same preview uses the existing record.
If an account lookup fails before a delivery attempt, retrying the same review
continues with recipients whose delivery has not started. It does not resend
accepted or uncertain attempts.
Outcomes distinguish provider acceptance, failure, and an unresolved attempt.
The sender defaults to the signed-in staff member when their address uses
`@karlbruder.com`. Otherwise it defaults to the configured `SMTP_FROM` address.
If the configured default is ineligible for staff announcements, the composer
reports the problem and staff can enter an eligible sender.
An alternative must use
`@karlbruder.com` and cannot belong to another registered account. The backend
checks ownership during review and again before sending. Production SMTP must
accept the selected sender address.

### Announcement media

Prepare an upload with `POST /api/staff/messaging/files`. Send the filename,
content type, size, and `kind` (`inline` or `attachment`). Upload to the returned
private S3 URL, then call `POST /api/staff/messaging/files/{id}/complete`. The
backend validates the bytes and stores an immutable copy. A completed upload is
visible to its author until confirmed. Any staff member may download confirmed
media through `GET /api/staff/messaging/files/{id}`.

Preview accepts `html` or the earlier `paragraphs` contract. Refer to uploaded
inline files using `<img src="cid:<cid>">` and pass attachment IDs in
`attachment_ids`. The backend validates and sanitizes the review. It confirms
only the files referenced by the reviewed content and attachment list. Removed
or abandoned draft uploads are not sent or listed in shared message history.
Removed attachments are deleted. Removed inline images remain available for undo
while editing and are deleted where possible after a successful send if unused.
On a later upload, the backend also removes
up to 25 unconfirmed uploads older than seven days. Confirmed files are retained.

Only still JPEG and PNG images are allowed inline. Attachments may also be PDF.
Files are limited to 5 MiB each, up to 10 files and 20 MiB of raw media per
message. The server validates formats but does not scan for sensitive content
or malware. Staff must not upload payment proofs or other sensitive records.
SMTP carries the images by content ID and the files as attachments. The encoded
message must be below 40,000,000 bytes. Existing
workflow emails remain plain text.

## Setup and development

For the full local stack, follow the [root setup](../README.md#local-setup-with-docker-compose).
Compose runs the API on port 8000, PostgreSQL on 5432, and Ministack on 4566.
Authentication uses hosted Supabase.

Copy [`.env.example`](.env.example) to `backend/.env` and fill in the project values:

| Settings | Purpose |
| --- | --- |
| `ENV_NAME` | `local` or `test` selects that settings class. Other names select AWS settings. |
| `DB_*` | Domain PostgreSQL connection, used to build the database URL. |
| `SUPABASE_URL` | HTTPS project root for access-token verification. |
| `SUPABASE_SERVICE_ROLE_KEY` | Legacy Supabase `service_role` key for the same project. Set it only in the backend environment. |
| `AUTH_DB_*` | Hosted PostgreSQL connection for `/api/health/auth`. It is not used to verify tokens. |
| `S3_BUCKET_NAME`, `S3_ENDPOINT_URL`, `S3_BROWSER_ENDPOINT_URL` | Private storage bucket, server endpoint, and browser endpoint for presigned URLs. |
| `SECRET_NAME`, `AWS_REGION` | Required AWS configuration. Secrets Manager fills values not supplied by environment or `.env`. |

Local Compose loads `backend/.env`. Production Compose loads
`/opt/karlbruder/backend.env`. Settings also read `.env` from the process's working
directory. Export `ENV_NAME` before startup because settings-class selection happens
before that file is read. Environment variables override `.env` values. Export
`SECRET_NAME` and `AWS_REGION` for AWS startup too.

To run on the host, install Python 3.12 and Poetry. From `backend/`:

```sh
poetry install --no-root --with dev
export ENV_NAME=local
export DB_HOST=localhost
export S3_ENDPOINT_URL=http://localhost:4566
poetry run uvicorn app.main:karlbruder_app --no-access-log --log-level critical --reload --host localhost --port 8000
```

PostgreSQL and Ministack must already be running. Keep the remaining settings in
`backend/.env`. On PowerShell, use `$env:NAME = 'value'` instead of `export`.

Open `http://localhost:8000/api/docs`. Use **Authorize** with a Supabase access token
for protected requests.

## API structure

| Location | Responsibility |
| --- | --- |
| `app/main.py` | FastAPI creation, database lifespan, middleware, and documentation configuration |
| `app/api/routers/` | Router assembly, health routes, and release metadata |
| `app/api/health/services.py` | Database connectivity checks |
| `app/api/exception_handlers.py` | Domain-error to HTTP mappings |
| `app/auth/` | Verified identity values, token/role services, dependencies, and `/api/users/me` |
| `app/core/db/` | Model base, engine factories, and session scopes |

[AGENTS.md](AGENTS.md) defines editing and dependency rules. Use the
[tournament guide](app/tournaments/README.md) or [payment guide](app/karlmart/payments/README.md)
when working on those contracts. Staff can review payment proofs and record completed refunds. Participants can cancel and retrieve their refund status.

Swagger UI is at `/api/docs`, with its redirect helper at
`/api/docs/oauth2-redirect`. The OpenAPI document is at `/api/openapi.json`.
ReDoc is disabled.
Throttling is not implemented.

### Identity and staff accounts

Protected routes use a Supabase bearer token. The backend checks its signature
against the project signing keys (ES256 or RS256), issuer, audience, expiry,
required claims and authenticated role. `GET /api/users/me` returns the verified
identity. The subject UUID identifies the owner of a registration. Missing or
invalid credentials return 401. Verification outages return 503.

Only admins may use these account operations. Other signed-in users receive 403.
Keep the privileged Supabase key on the backend.

- `GET /api/staff/users` returns account IDs, email addresses and effective roles.
  Page numbers start at 1. The default page size is 50. The allowed range is 1
  to 100. Follow `next_page` until null to search the complete directory.
- `PATCH /api/staff/users/{user_id}` accepts only `role`. Valid values are
  `regular_user`, `guild_member` and `admin`. The backend updates only
  `app_metadata.karlbruder_role` through Supabase Auth administration.
  Invalid request bodies return 422 and invalid IDs or query values 400. Missing
  accounts return 404 and provider outages 503.
  Admin promotions log the actor and target IDs.

Missing or unrecognized role claims resolve to regular user. If the last admin
is demoted, an authorized Supabase operator can restore the role through Auth
administration. The account needs refreshed credentials to use the restored role.
See [identity and access](../specs/identity/authentication-and-access.md#authorization-rules)
and the [frontend account guide](../frontend/README.md#account-routes-and-supabase-redirect-urls).

## Database lifecycle

FastAPI lifespan initializes and disposes sync and async resources. Domain workflows
continue to use synchronous sessions and own their commit/rollback boundaries.
Scripts and migrations create and dispose their own engines.

Mapped models share integer IDs and timestamps, ordered `id`, `created_at`,
`updated_at`, then domain fields. SQLAlchemy maintains `updated_at` on updates.
Direct SQL writers must maintain it themselves. No shared UUID fields or soft deletion
are provided. Apply Alembic head before starting the API.

## Diagnostics

- `/api/health` checks process liveness and returns 200 with no body.
- `/api/metadata` returns `git_sha` and `released_at`.
- `/api/health/db` checks database connectivity and reports whether `public` exists.
- `/api/health/auth` checks the separately configured Auth database and reports whether `auth` exists. A local Supabase Auth stack is not included.

These endpoints are public. Database diagnostics report schema presence separately from connectivity. Inspect the response body. They do not verify migrations. Connection failures return 503 and are logged.

**Known gap against [DATA-008](../specs/platform/data-storage.md#rules).** Both database checks currently return a connection URL on success. Masking the password leaves the host, database name and username visible. The response and the tests that expect this URL need updating. Deployment verification uses liveness and metadata separately.

### Logging

The backend writes readable console logs by default. Set `LOG_JSON=true` for JSON output.
Set `LOG_LEVEL` to change verbosity. The default is `INFO`.

Use the response's `X-Request-ID` to find its logs. Successful health checks are
quiet. If you change a health route, update any deployment probe that calls it.

Request start and outcome events share an ID. Outcomes include route, status and duration. Health requests skip the start event. Successful health checks and trailing-slash redirects skip the outcome event. Startup and shutdown failures produce diagnostics. Tracebacks omit frame locals. In local and test JSON mode the traceback prints separately.

Access logs can include request paths, query strings, full URLs, user agent, host, origin and the best-effort client IP. Correlation fields include a dedicated session ID from `X-Session-ID`, the AWS trace root, Sentry trace ID and verified user UUID when available. The active Sentry span takes precedence over trace headers. The backend emits these fields directly. Verify cloud masking separately under [DEP-009](../specs/platform/deployment.md#shared-rules).

## Domain migrations

Alembic manages domain tables in the database selected by `DB_*`. Follow the
[migration notes](../docs/database-migrations.md) to apply or verify migrations before starting
an API version that uses new tables.

The initial revision has no upgrade path from the earlier development schema.
Read the guide's [reset prerequisite](../docs/database-migrations.md#initial-schema-and-reset-prerequisite)
before adopting it. Leave Supabase-managed `auth` objects intact.

For local database reset commands, seeded tournaments and participant accounts,
see the [local development guide](../docs/local-development.md).

## Tests and lint

From the repository root, use the isolated test stack. It publishes no host ports:

```sh
make test-backend TEST_PROJECT=kb-test-your-name
make lint-backend TEST_PROJECT=kb-test-your-name
```

`test-backend` runs pytest with `-x`. `lint-backend` runs Ruff. Both remove the test project afterward. Choose a unique project name. See [AGENTS.md](AGENTS.md#tests-and-verification) for direct commands and narrower test selections.

Rebuild after dependency changes. The test stack does not establish live Supabase or storage integration health.

## API route conventions

Follow the [HTTP route design guideline](AGENTS.md#http-route-design) for resource
URLs, router-owned prefixes, staff paths, HTTP methods, and workflow actions.
Existing endpoints are migrated only through an explicitly scoped API change.

## Further reading

[Repository setup](../README.md) · [Specifications](../specs/README.md)

## Application mail configuration

Production application mail uses AWS SES SMTP with authenticated STARTTLS and certificate
verification. Set `SMTP_ENABLED=true`, `SMTP_HOST`, `SMTP_PORT` (normally 587),
`SMTP_USERNAME`, `SMTP_PASSWORD`, and `APP_BASE_URL`. Credentials belong in backend
environment configuration or Secrets Manager. Do not put them in browser settings.
`APP_BASE_URL` is the browser application origin without a path, credentials, query,
or fragment. Links open `/tournaments/{tournament_id}/registration` with
`registration_number`. The application still enforces ownership after sign-in.

`SMTP_TIMEOUT_SECONDS` defaults to 5 and must be greater than 0 and at most 30.
Each SMTP network operation uses that timeout. Port 465 is rejected because this
client uses STARTTLS rather than implicit TLS. Production delivery requires all
connection fields and the application origin at startup. The local and test settings default to Mailpit capture. Production mail stays
disabled unless explicitly enabled.


### Local Mailpit capture

Start Mailpit from the repository root with `docker compose up -d mailpit`.
The local settings use these values for the Compose backend:

```dotenv
SMTP_ENABLED=true
SMTP_HOST=mailpit
SMTP_PORT=1025
SMTP_STARTTLS_ENABLED=false
APP_BASE_URL=http://localhost:5173
```

Leave `SMTP_USERNAME` and `SMTP_PASSWORD` unset. Remove or comment out both
lines if they are blank in your environment file. Run `make recreate-backend`.
For a host-run backend, override `SMTP_HOST=localhost` with the same port. Open
<http://localhost:8025> to inspect messages. Mailpit captures the messages locally
and does not relay them in this configuration. Plaintext SMTP is allowed only in
local and test settings. Production retains authenticated STARTTLS.

The recipient lookup still uses `AUTH_DB_*` for the configured hosted Supabase
Auth database. Mailpit does not create Supabase accounts or change their email
addresses. To disable delivery, set `SMTP_ENABLED=false` and run
`make recreate-backend`.

Current recipients come from a parameterized read of `auth.users.email` by UUID,
using `AUTH_DB_*`. The lifespan-owned lookup engine uses a 5-second pool wait,
connection timeout, and PostgreSQL statement timeout. Startup constructs clients
without opening external connections. The Auth database role needs SELECT access
to the required fields. The backend does not modify managed Auth tables.

Portuguese waitlist and rejected-proof helpers receive the sender as an explicit
`from_address` parameter. The workflow supplies `SMTP_FROM`, which defaults to
`Suporte Karlbrüder (DEV) <noreply-dev@karlbruder.com>` and may be overridden in backend
configuration. The recipient is the tournament registrant, using their current
account address. The deciding admin does not receive these notices.
They attempt delivery once and return `sent`, `lookup_failed`, `unavailable`, or
`send_failed`. Logs include only review ID, notice type, and result. There are no
attachments, automatic retries, or durable outbox. The decision workflow must
call the helper after commit and after releasing locks. An application crash
between commit and delivery can lose a notice. The payment-review decision command invokes these helpers after commit. Real SES delivery, sender verification, credentials, and hosted Auth
read privileges remain deployment checks. Tests mock lookup and SMTP.


## Concurrency tests

See the [deferred test plan](../docs/backend-concurrency-testing.md) for competing registration, payment and seat decisions.
