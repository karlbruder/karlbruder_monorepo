# Application database migrations

**Created**: 2026-10-26
**Last updated**: 2026-12-23

Alembic manages application domain tables and its version marker in PostgreSQL
`public`. Connection settings select the database through `DB_HOST`, `DB_PORT`,
`DB_NAME`, `DB_USER`, and `DB_PASSWORD`. Supabase-managed `auth` objects are
outside this history.

## Initial schema and reset prerequisite

Revision `4526d7138762` starts a fresh history. There is no upgrade path
from the earlier development schema. Only developers still on that schema
need to remove the old development domain tables and `public.alembic_version`
before applying this baseline. Leave Supabase-managed `auth` objects intact.

### Historical exceptions before launch

The owner authorized replacing the development schema and revising the initial
and Karlmart (`12aa5d0c34bb`) migrations before the launch reset. The initial
schema adopted `awaiting_payment_confirmation` and removed manual acceptance
versions, tournament policy snapshots and archive references. Karlmart added
refund eligibility evidence, `tournaments.refunds_allowed` and pricing and refund
records. Both revisions dropped application-defined trigger functions.

Editing files does not update an existing database. Earlier development copies
need a rebuild or separate migration. Direct corrections must keep payment and
refund records consistent. See [decision 0010](../specs/decisions/0010-database-functions-trigger-and-procedures.md).

## Revision identity normalization

With owner approval, the first ten revisions received historical timestamps
using their filename dates at midnight UTC. Their original creation times are
unknown. Only the docstrings changed during that backfill.

The public-document visibility revision is now `7413b618a82b`, following
`d5c9c9f3ddd5`. It was originally mislabeled `20261205_0001`, then corrected to
`20261223_0001` before identity normalization. Its `Create Date` records the
corrected file's recreation on December 23, not its original creation time.
Git records the original file's first commit on December 21.

On December 23, 2026, the owner explicitly authorized replacing all eleven
historical date-based revision IDs with 12-character hexadecimal IDs, after
deployment. Filenames now follow `YYYYMMDD_HHMMSS_<revision>_<slug>.py`, using
existing `Create Date` metadata. All dependency references and test references
were updated together. Upgrade and downgrade operations are unchanged.

The owner handles the deployed database marker updates manually. At the code
cutover, replace the old `public.alembic_version.version_num` with its equivalent
ID below, matching the schema already applied. This change does not run migration
operations. For a database at the previous head, `20261223_0001` becomes
`7413b618a82b`. These are identifier replacements for the same migration history.
This one-time authorization does not permit future edits to published history.

| Previous revision ID | Replacement revision ID |
| --- | --- |
| `20261103_0001` | `4526d7138762` |
| `20261114_0001` | `12aa5d0c34bb` |
| `20261114_0002` | `c16f16892858` |
| `20261117_0001` | `b487cdbc2f81` |
| `20261117_0002` | `08aa3e5bbc62` |
| `20261201_0001` | `d9e690d91189` |
| `20261202_0001` | `902a2d4a9cbf` |
| `20261204_0001` | `b47a431407c6` |
| `20261204_0002` | `a5307a408663` |
| `20261206_0001` | `d5c9c9f3ddd5` |
| `20261223_0001` | `7413b618a82b` |

## Generating migrations

From `backend/`, check `alembic heads` and `alembic history`. Apply the
existing history to a disposable development database, then run
`poetry run alembic revision --autogenerate -m "describe the schema change"`.
For a data-only migration, omit `--autogenerate`. Review both directions.
For example, replace a generated drop and add with a rename when existing
values must survive.

Let Alembic generate the filename, UTC timestamp and 12-character lowercase
hexadecimal ID using the checked-in configuration. Never set them by hand.
The filename must match the UTC second in `Create Date` and cannot predate
the parent. Timestamps may tie. Alembic follows `down_revision` for execution
order. The migration tests check recorded timestamps and exercise generation
with the repository configuration and template.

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
