# Backend review checklist and examples

Use this as a search and reasoning aid. Read `backend/AGENTS.md` first. Check
its current wording, scope and exceptions before calling an example a violation.
These are illustrative fragments, not additional requirements. Compare changed
code with the selected base to distinguish new violations from known gaps.

## Layout and boundaries

- Inspect paths and responsibilities. A new
  `app/tournaments/brackets/compute_results.py` workflow at the subdomain root
  is a candidate violation. A workflow module under
  `app/tournaments/brackets/services/` is the intended location. A new exception
  class in `services.py` belongs in that domain's `exceptions.py`. Check the
  explicitly allowed root entries before flagging a path. (Module layout.)
- For a new staff bracket endpoint, compare
  `app/tournaments/routers/brackets/staff.py` with an incorrectly placed
  `app/tournaments/brackets/routers/staff.py` or
  `app/tournaments/routers/bracket_staff.py`. Confirm it is new or redesigned;
  do not require moving an unrelated known legacy route. (Router layout; Known
  implementation gaps.)
- Trace imports and responsibilities. A service importing its router, or core
  importing a domain model or service, crosses the stated direction. A router
  delegates to a service; it should not query the session or decide domain
  eligibility. Cross-domain behavior uses a deliberate service contract.
  Existing known router gaps are not permission to add new ones. (Dependency
  direction and shared capabilities; HTTP and schemas.)

## Contracts, services and persistence

- Inspect changed signatures and shapes. `def load_registration(session, id) -> dict:`
  lacks the required annotations and named shape. A typed function returning a
  named Pydantic model, TypedDict or dataclass is the relevant pattern. Check
  what the shape actually represents before choosing which one applies. (HTTP
  and schemas: Types.)
- A schema validator that queries the database or decides actor permission
  violates the boundary. A schema validating a submitted field's format is
  appropriate; the service handles actor permissions and stored-state rules.
  A nested helper committing the caller's transaction violates transaction
  ownership; the top-level workflow owns commit and rollback. (HTTP and schemas;
  Services and transactions.)
- For changed staff endpoints, verify explicit `require_admin` and trace any
  record-level authorization to the service. A `/api/staff/` prefix alone is
  not authorization. For new or redesigned routes, inspect method and path
  against HTTP route design; an existing untouched path need not be redesigned.
  Check explicit response contracts for field visibility. (Route access; HTTP
  route design; HTTP and schemas.)
- For a changed model or migration, check the actual mapped base, shared column
  order, model imports, constraints and migration history as applicable. An edit
  to a revision already on `master` conflicts with the immutable-history rule;
  first verify its Git status against `master`. Do not infer migration execution
  from a diff. (Models and errors; Database migrations.)

## Tests and reporting

- A test for `app/messaging/services/send.py` normally belongs under
  `tests/messaging/services/test_send.py`, with `__init__.py` in test folders.
  A shared helper imported from another test module should instead live in a
  suitable `conftest.py` or helper module. Check the package-wide and allowed
  root-module exceptions. (Tests and verification.)
- Look for added replacement SQLite or new test databases, and unmocked outbound
  process calls. Check the stated database-lifecycle exceptions and inspect test
  fixtures before claiming isolation is missing. Do not assert Compose, Ruff,
  mypy or migration checks were skipped solely because the diff lacks output.
  Report unverified evidence separately. (Tests and verification; Types;
  Database migrations; root Implement and verify.)
- Record changed files and relevant paths, imports, route and service boundaries,
  models, migrations, tests and exceptions examined. Identify unchecked paths.
