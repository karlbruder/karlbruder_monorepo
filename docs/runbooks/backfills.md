# Data backfills

**Created**: 2027-01-01
**Last updated**: 2027-01-01

A backfill fills existing rows after a schema or rule change. It runs by hand, not in a migration.

## Writing one

- Put the command in `backend/app/scripts/backfills/backfill_<what>.py`. The production image only contains `backend/`.
- Keep the data rules in a domain service, with tests. The command only parses options, opens the session and commits.
- Make it safe to run again. Select only rows that still need the change.
- Offer `--dry-run`. It does the same work, then rolls back.
- Report how many rows changed, and list the ids it skipped. Never print personal data.
- Import the model packages that `alembic/env.py` imports. Otherwise relationships fail to load.
- Say in the module docstring how to run it and what it skips.

## Running one

1. Apply migrations.
2. In the backend container, preview with `python -m app.scripts.backfills.backfill_<what> --dry-run`.
3. Review the counts and skipped ids.
4. Run it again without `--dry-run`.
