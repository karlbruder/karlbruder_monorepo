# Data storage

**Created**: 2026-10-17
**Last updated**: 2026-12-23

## Goal

Persist Karlbrüder domain data consistently across local and deployed environments while preserving the separation between application data and managed authentication.

## Rules

- **DATA-001:** Domain data uses PostgreSQL. Development mode uses the Docker PostgreSQL service in `compose.yml`. Production mode uses hosted Supabase PostgreSQL. Both modes hold domain data in `public`. Production runs no PostgreSQL container. Supabase Auth remains hosted in both modes.
- **DATA-002:** Domain tables, indexes, and migrations belong in `public`. Supabase-managed `auth` objects must not be modified by application migrations.
- **DATA-003:** Require separate connection settings for Auth database diagnostics. Verify access tokens using the hosted project’s public signing keys independently of database connectivity.
- **DATA-004:** Local and deployed domain data are independent. Reusing migration history aligns schema, not data. No automatic local/remote synchronization is assumed.
- **DATA-005:** All supported environments use one linear Alembic history with a single head. Keep published revisions immutable. Reconcile unpublished revisions against the latest published head without merge revisions. Follow the [migration guide](../../docs/database-migrations.md) for generation, naming and verification.
- **DATA-006:** Persist unique registration numbers and prevent non-cancelled registrations from sharing the same tournament plus user UUID, normalized email, or normalized document. Cancelled participation is excluded from those duplicate checks even while a refund awaits processing. Follow REG-012's comparison normalization and retain the original registration email for display/history. Send notifications to the current account email under COM-008. Coordinate confirmation and capacity assignment transactionally. Admin-only manual Supabase reopening must preserve these invariants.
- **DATA-007:** Registration ownership directly uses the existing Supabase `auth.users.id` UUID from the verified token subject. Users already have that identity before tournament registration. An account email change leaves ownership and registration validity unchanged. No separate user identity or intermediate owner mapping is required. Do not duplicate Supabase passwords, create a second authentication store, or modify managed Auth objects.
- **DATA-008:** Keep credentials and private connection strings out of source and browser bundles. Public domain and Auth database checks expose only connectivity and schema presence. Exclude connection URLs, usernames, hostnames, database names, credentials and internal errors.
- **DATA-009:** Private uploaded files, including all payment-proof versions and scanned parental consent forms, use Amazon S3 in production and Ministack S3 emulation locally. Cloud presigned URLs use the bucket’s regional S3 endpoint. Backend authorization applies in both environments. Owners and authorized staff can access [the complete proof history](../tournaments/payments-and-confirmation.md#rules). Guild admins handle retention and deletion requests outside the application under PRIV-011. Private object storage is separate from public landing-site assets.

## Ownership boundaries

The shared file service stores private objects and archives. Each domain owns validation, authorization, purpose, retention and version selection under [decision 0008](../decisions/0008-shared-files-and-archives.md). A file identifier alone never grants access.

Shared payment and refund facts remain independent of tournaments. Tournaments own proof review, registration associations and refund eligibility under [decision 0009](../decisions/0009-shared-payments-and-domain-associations.md). Preserve the [database policy](../decisions/0010-database-functions-trigger-and-procedures.md).

## Acceptance criteria

- **DATA-AC-001:** The same backend domain logic connects to either supported domain destination by changing configuration rather than duplicating business code.
- **DATA-AC-002:** Application migrations create or alter only their authorized domain objects, leaving managed Auth objects unchanged.
- **DATA-AC-003:** Duplicate concurrent registration attempts cannot bypass the agreed database uniqueness constraints.
- **DATA-AC-004:** A connected database with a missing schema reports those two states separately. A failed connection reports only the failure. Neither database check discloses connection details, even with a masked password.
- **DATA-AC-005:** A fresh database and one at the previous published revision both reach the same schema. Upgrading preserves existing data across column renames.
- **DATA-AC-006:** The backend can store and retrieve an authorized proof through Ministack locally and S3 in production without changing the storage business rules.

## Technical references

See [database lifecycle](../../backend/README.md#database-lifecycle), [diagnostics](../../backend/README.md#diagnostics), [acceptance evidence](../../backend/app/tournaments/README.md#declarations-and-policy-versions), [private documents](../../backend/app/tournaments/README.md#documents-and-storage) and [financial records](../../backend/app/tournaments/README.md#code-and-persistence-boundaries).

## Related specifications

[Architecture](../architecture.md), [registration](../tournaments/registration.md), [capacity](../tournaments/capacity-and-waitlist.md), [privacy](../tournaments/consent-and-privacy.md), [deployment](deployment.md).
