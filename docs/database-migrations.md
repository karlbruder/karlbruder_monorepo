# Application database migrations

**Created**: 2026-10-26
**Last updated**: 2026-12-23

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

The owner authorized correcting the undeployed public-document visibility
revision from `20261205_0001` to `20261223_0001`. It still follows
`20261206_0001`. The corrected file's `Create Date` records its recreation on
December 23, not its original creation time. Git records the original file's
first commit on December 21. This exception does not authorize renaming other
existing revisions. If a local database has applied `20261205_0001`, use the old
checkout to downgrade to `20261206_0001` before switching to the corrected history,
then upgrade to head. This removes local document visibility flags and restores
the default private state. A disposable local database can instead be rebuilt.

## Generating migrations

From `backend/`, apply the existing history to a disposable development database,
then run `poetry run alembic revision --autogenerate -m "describe the schema change"`.
For a data-only migration, omit `--autogenerate`. Review the generated upgrade and
downgrade operations. Autogeneration cannot infer every data transformation.

The checked-in `alembic.ini` generates `YYYYMMDD_HHMMSS_<revision>_<slug>.py` filenames
and `Create Date` timestamps in UTC. The prefix sorts filenames by generation
time to the second, including within the same day. The revision ID remains
independent. Same-second timestamps can tie, so filename order is not a total
ordering guarantee. `down_revision` remains authoritative. Existing date-only
filenames retain their names. Alembic supplies a unique revision ID.
Do not write filenames, dates, or IDs by hand. Keep the generated timestamp.
Check `alembic heads` and `alembic history` before generation and keep one head.
If another migration lands during development, reconcile the dependency chain
before delivery. Alembic executes `down_revision` dependencies. Filename dates
must match their recorded creation dates and must not precede their parents.

`backend/tests/test_migrations.py` checks these dates and exercises actual
generation with the repository config and template. Every revision must have
`Create Date` metadata. With explicit owner authorization, the ten legacy
revisions were backfilled using their filename dates at `00:00:00+00:00`. These
are conventional historical dates, not recovered filesystem creation times.
Only docstrings changed. Revision IDs, dependencies, and operations remain intact.
Filesystem birth times and modification times change during checkout or copying.
Git records commit times, which can be later than file creation. The test uses
the recorded timestamp as the durable creation record. It cannot prove
that someone has not falsified both the name and the recorded timestamp.

## Reconciling an unmerged branch with master

During local development, after rebasing or merging `master`, resolve migration
conflicts by placing the unmerged branch's migrations after the migration head
from `master`. Do not join heads with `alembic merge` or a new merge revision.
Keep migrations already on `master` intact.

Update the first branch-only revision's `down_revision` to the head from `master`
and keep subsequent branch revisions in one chain. Review operations against the
new base to remove duplicate changes and preserve required data transformations.
Rename files, change branch-only revision IDs, or regenerate branch migrations
when needed. Update affected references together. Keep filename dates and
`Create Date` metadata consistent. Regeneration must use Alembic's generated
timestamps and IDs rather than inventing historical creation times.

Before replacing revisions already applied locally, plan a downgrade using the
old migration files or a disposable database rebuild. A deployed or shared
database requires explicit owner authorization and a database transition plan.
An unmerged branch alone does not establish that its revisions are local-only.

Verify the reconciled chain with `alembic heads`, `alembic history`, the migration
tests, and the upgrade/check/downgrade round trip. Tests reject multiple heads
and merge revisions. A merge revision can leave only one head, so the head-count
check alone does not enforce this policy.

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
