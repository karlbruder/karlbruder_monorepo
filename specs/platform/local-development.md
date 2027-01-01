# Local development

**Created**: 2026-10-17
**Last updated**: 2027-01-01

## Goal

Let a contributor understand the monorepo, configure the relevant applications, and verify the frontend-to-backend-to-database flow without guessing which environment is in use.

## Rules

- **DEV-001:** The root README maps the applications and points to application-specific setup, environment examples, specs, and operational procedures.
- **DEV-002:** Local Docker Compose provides the public website, the application frontend, the backend, and domain PostgreSQL. That is development mode. Production mode runs that public site as the landing container in `compose.production.yml` on both cloud environments.
- **DEV-003:** Local domain data uses the Compose database unless `DB_HOST` and `DB_NAME` select another destination. Outside Compose, those database settings are required by the current backend.
- **DEV-004:** Application authentication uses the configured hosted Supabase project. Local domain PostgreSQL does not imply a locally hosted Supabase Auth system or synchronized remote data.
- **DEV-005:** Environment examples describe public configuration and required secret names without containing real secrets. Setup documents identify which values are needed for the chosen workflow.
- **DEV-006:** Retain the existing default development ports rather than introducing a new port-selection decision: current Compose uses landing 3000, frontend 5173, backend 8000, and PostgreSQL 5432. Align forwarding, health checks, and allowed origins with those settings as implementation work. Local servers may publish their development ports; production's Nginx-only exposure is a different stack boundary.
- **DEV-007:** Contributors can distinguish application liveness, domain database connectivity, and optional Auth database diagnostics. A missing Auth database diagnostic connection must not be described as a domain database failure.
- **DEV-008:** Verification commands correspond to the relevant application's actual scripts and dependencies. Report skipped external integration checks rather than describing them as passed.
- **DEV-009:** Local Compose includes Ministack for S3 emulation. Configure the backend's S3 endpoint for Ministack, using local buckets and credentials. Production uses AWS S3 instead. Ministack does not replace the ordinary local PostgreSQL container.
- **DEV-010:** The application's browser-facing `/api` prefix is preserved when forwarding to backend routes, matching production. The local frontend may use its development-server proxy; the production Nginx container does not need to be copied into the local stack.
- **DEV-011:** Production application email uses AWS SES SMTP. Local and test settings enable SMTP capture through Mailpit by default. Application mail is disabled when SMTP is not enabled.
- **DEV-012:** Keep the historical wireframes available over HTTP on port 4000 for explicit review. See the [design warning](../design/README.md).
- **DEV-013:** Local seeding provides public paid, public free, and internal free tournament fixtures, plus three staff and ten competitor accounts with usable, preconfirmed sign-in. Some competitors participate in multiple tournaments, with examples of no tags, one tag, and multiple tournament-scoped tags. Seed scenarios include awaiting payment, pending proof review, paid confirmation, cancellation, and paid and complimentary upgrades, with consistent synthetic financial evidence in local storage. Seeding sends no emails. A local reset clears application data and all objects in the configured local Ministack bucket before recreating fixtures, while preserving the bucket setup. Internal fixtures enforce the existing guild-member access rules. It preserves existing development registrations on repeated runs and reuses hosted accounts by email without changing them after local database resets. Missing accounts are created with the documented mock credentials and confirmed email. Fixture values, credentials, commands, and recovery procedures belong in the [local development guide](../../docs/local-development.md).

- **DEV-014:** Local Compose provides the frontend Storybook catalog on loopback port 6006. It starts independently of application services and does not require development credentials. Keep it out of production Compose.

## Development setup

See [local setup](../../README.md#local-setup-with-docker-compose), [local data and browser uploads](../../docs/local-development.md) and [logging](../../backend/README.md#logging).

## Acceptance criteria

- **DEV-AC-001:** A new contributor can identify each application and the correct configuration instructions from the root README.
- **DEV-AC-002:** The documented Compose path starts the expected services, and each health check targets the service actually running in that mode.
- **DEV-AC-003:** A frontend request reaches the expected backend endpoint and the backend connects to the intended domain database without manual route guessing.
- **DEV-AC-004:** Optional remote integration checks are explicitly enabled and identify their target without disclosing credentials.
- **DEV-AC-005:** Local domain records are written to Docker PostgreSQL's `public` schema while authentication still uses the configured hosted Supabase Auth project.
- **DEV-AC-006:** File integration checks use Ministack rather than production S3 and do not require switching application business logic.
- **DEV-AC-007:** With local mail capture enabled, payment review notices appear in the Mailpit inbox. With mail disabled, no notice is captured.

## Test isolation

Keep frontend tests independent of network and database access. Browser tests use [disposable services](../../e2e/README.md), including isolated authentication.

## Related specifications

[Architecture](../architecture.md), [data storage](data-storage.md), [identity](../identity/authentication-and-access.md), [runbooks](../../docs/runbooks/README.md).
