# Application database migrations

**Created**: 2026-10-26
**Last updated**: 2026-12-22

Alembic manages application domain tables and its version marker in PostgreSQL
`public`. Connection settings select the database through `DB_HOST`, `DB_PORT`,
`DB_NAME`, `DB_USER`, and `DB_PASSWORD`. Supabase-managed `auth` objects are
outside this history.

## Initial schema and reset prerequisite

Revision `20261103_0001` is the parentless initial schema. It includes shared
model timestamps, with columns ordered `id`, `created_at`, `updated_at`, then
domain fields. The owner authorized replacing the earlier development schema
with this fresh baseline. It has no upgrade path from that schema.

Before adopting this baseline, the user must remove the old development domain
tables and `public.alembic_version`. Leave Supabase-managed `auth` objects intact.
This repository change does not reset a developer or production database.
The owner approved updating this initial revision before production deployment
to store `awaiting_payment_confirmation` and remove manual acceptance version fields and tournament policy snapshots and archive references. Local databases that already applied
the previous baseline need to be rebuilt before running this version. Future
revisions published on `master` remain immutable.

The owner authorized editing the Karlmart revision `20261114_0001` before the
launch reset. It includes `tournaments.refunds_allowed`, cancellation eligibility evidence,
and the tournament refund and pricing schema. Local databases that applied an earlier
form of the revision need a rebuild to pick up these changes.

## Tournament engine development databases

The first tournament engine revision (`20261211_0001`) follows the public document
revision (`20261205_0001`). A database that already applied the engine revisions
before this change can report the latest revision while missing
`public.tournament_documents.is_public`. Check the column before using that
database. An upgrade to head alone will skip the newly inserted ancestor.
Use a fresh database for disposable development work. Preserve existing data
and reconcile the schema separately if the database contains records to keep.

## Applying migrations

Verify the target database. From `backend/`, run `poetry run alembic upgrade head`,
then `poetry run alembic current`. A running local backend container can use
`docker compose exec -T backend alembic upgrade head` from the repository root.

Production uses Supabase PostgreSQL. Its entrypoint applies migrations before
starting Uvicorn. A migration failure prevents API startup. Never reset
production data to make startup pass.

## Verification

Use root `compose.test.yml` with a unique disposable project name. Run
`alembic upgrade head`, `alembic check`, `alembic downgrade base`,
`alembic upgrade head`, and `alembic check`. Always remove the test project with
`down -v`. Do not use `make db-reset` to verify migrations.

The owner authorized editing the initial and Karlmart revisions to remove
application-defined trigger functions before rebuilding the database. Existing
databases retain the old objects until rebuilt or separately migrated. Editing
an applied revision does not change an existing database. Direct corrections
must keep related payment and refund records consistent. See [decision 0010](../specs/decisions/0010-database-functions-trigger-and-procedures.md).
