# Backend

These instructions extend root [AGENTS.md](../AGENTS.md). Follow these boundaries for new code, even when neighboring files do not. Refactor existing code only when requested or as a small local cleanup. Use the [README](README.md) for setup and diagnostics.

Read [authentication and access](../specs/identity/authentication-and-access.md) when changing who may call a route or see a record. Other spec reading follows the root instructions.

## Ownership and structure

Before editing, identify responsibility, callers, and data ownership. Preserve behavior during structural refactors and check boundaries as well as file placement.

Keep short helpers beside their only caller. Extract for distinct responsibility, meaningful reuse, or focused testing. Do not split by line count or create a file per function.

| Location | Owns |
| --- | --- |
| `app/main.py` | FastAPI creation, database lifespan, middleware, and documentation configuration |
| `app/api/` | Router assembly, exception handlers, health checks, metadata, and shared HTTP helpers |
| `app/core/db/` | Shared model base, engine factories, and session scopes |
| `app/<domain>/` | Domain rules, data access, errors, and models |
| `app/core/` | Shared infrastructure and mechanisms |
| `app/scripts/` | Commands operators run by hand (eg. backfills). |
| `config/` | Shared process and infrastructure settings |
| `tests/` | Tests mirroring source ownership |

Alembic and the Dockerfile stay at the backend root. Each domain owns its tables. Add membership and inventory packages only when that work is in scope.

## Module layout

These rules are mandatory. They apply to every domain and to every subdomain
inside it, such as `app/tournaments/brackets/`. Check them before adding, moving,
or splitting a file.

Each domain and subdomain uses these modules as needed:

| Module | Responsibility |
| --- | --- |
| `schemas.py` or `schemas/` | Request and response contracts, and other Pydantic shapes |
| `services.py` or `services/` | Business rules and persistence workflows |
| `models.py` or `models/` | Tables, relationships, and constraints |
| `exceptions.py` | Domain errors |

- `routers/` is for domains only, not subdomains. See [Router layout](#router-layout).
- Do not put a workflow module at the root of a domain or subdomain. It belongs in `services.py` or `services/`.
- Group related workflows in folders under `services/`, such as `brackets/services/matches/scoring.py`.
- Use a `schemas/` package when many APIs or concepts make one file hard to navigate. Name its modules after the API area or concept, such as `schemas/penalties.py`. Do not split them by audience unless the contracts differ by audience.
- Do not create variant names such as `errors.py`, `tournament_schemas.py`, or `audit_schema.py`. Use the names in the table.
- Define exception classes in `exceptions.py`, not beside the code that raises them.
- The other allowed entries are subdomain packages, `__init__.py`, `app/auth/dependencies.py`, `templates/` for message content, and integration packages such as `app/auth/supabase/`.
- `app/api/` owns no domain, but follows this layout. `app/api/health/` is its subdomain, and `app/api/exception_handlers.py` is an allowed entry.
- `app/core/` and `app/middlewares/` are not domains. Their ownership is in the location table above.

## Router layout

Group endpoints by who may call them:

| Module | Access |
| --- | --- |
| `anonymous.py` | Guests and signed-in users |
| `authenticated.py` | Verified accounts |
| `staff.py` | Guild staff |

Only a domain has `routers/`, at `app/<domain>/routers/`. Routes for a subdomain
go in `app/<domain>/routers/<subdomain>/`, never in the subdomain package.

A domain with routes always uses `routers/` with the modules above, even for one
audience. Do not create a `router.py` in a domain.

When an audience module needs to be broken down, make a folder per API area. Keep
the audience file names inside it. Never name a router file after an area.

```text
# Correct
tournaments/routers/anonymous.py
tournaments/routers/authenticated.py
tournaments/routers/staff.py
tournaments/routers/brackets/anonymous.py
tournaments/routers/brackets/staff.py

# Wrong
tournaments/routers/brackets.py
tournaments/routers/bracket_staff.py
```

- Create only the audience modules that have endpoints.
- Each `routers/__init__.py` is an assembly router. It only includes child routers, without endpoints or prefixes.
- Each module with endpoints declares its full `/api/` or `/api/staff/` prefix and uses relative decorator paths.
- Routes do not build domain values or catch domain errors. Call one service and let the shared handlers map its errors.

Create folders with their first file. Split models, schemas, or services when separate concepts improve navigation. Never keep a module and package at the same import path. Avoid another `services/` layer inside infrastructure.

Use snake_case modules and packages. A `models/` package has one mapped class per module, such as `tournament_registration.py` exporting `TournamentRegistration`. Follow the [application vocabulary](../specs/taxonomy.md#application-vocabulary).

Name functions, routes, and variables as described in [Naming](#naming).

`__init__.py` may expose a small public API, including mapped classes and service entry points. Keep business logic out. Do not re-export every helper or hide cycles. Prefer direct submodule imports when they clarify ownership.

## Naming

Prefer a long name that says what happens over a short one the reader has to
open. A name must make sense where it is imported, without its module.

### Service functions

Name a function by its action and subject. Private helpers follow the same rule,
and need not repeat the domain prefix.

| Kind | Write | Not |
| --- | --- | --- |
| Action | `publish_tournament_cover` | `publish` |
| Load one | `load_visible_match_context` | `match_context` |
| List | `list_upgrade_target_offerings` | `list_targets` |
| Build a value | `build_bracket_view` | `projection` |
| Calculate | `calculate_standings` | `standings` |
| Predicate | `is_minor_at_tournament_start` | `minor` |
| Guard that raises | `require_prior_rounds_closed` | `check_rounds` |
| Authorization helper | `_require_admin` | `_admin` |
| Locking | `_lock_tournament_and_registration_for_upgrade` | `_lock` |

- Start with a verb. `_target` and `_version` are nouns and say nothing about the work.
- Say when a function changes something. A name that starts with `load`, `list`, `build`, `calculate`, `is`, or `has` must not write.
- Name singular and plural variants apart, such as `create_single_competitor` and `create_competitor_batch`.
- Name nested functions too, such as `apply_match_restart` rather than `apply`.
- Keep the name a library or protocol requires, such as `handle_starttag`.
- Prefer concrete names over `Manager`, `Handler`, or `Utils`.

### Route functions

A route function is named for what the caller asks for. It becomes the OpenAPI
summary. Add the audience when the service or another route has the same name.

| Route | Write | Not |
| --- | --- | --- |
| `GET /brackets/{discipline}` for staff | `read_staff_discipline_bracket` | `staff_bracket` |
| `GET /brackets` | `read_tournament_bracket_overview` | `overview` |
| `POST .../competitors/batch` | `add_bracket_competitor_batch` | `create_competitors` |
| `PATCH /users/{user_id}` | `update_user_account_role` | `update_account_role` |
| `GET /health` | `read_api_liveness` | `health` |

A route function declares the contract, calls one service, and maps the result to
a response schema. It holds no domain or business logic. Deciding a status,
filtering fields, combining several services, or joining records belongs in a
service.

```python
@router.post(MATCH + "/restart")
def restart_match(tournament_id: int, match_id: int, payload: RevisionedWrite, session: DB, admin: Admin):
    return match_changes.restart_match(session, tournament_id, match_id, payload, admin)
```

### Route paths

[HTTP route design](#http-route-design) sets the rules.

| Kind | Write | Not |
| --- | --- | --- |
| Collection | `/api/staff/tournaments/{tournament_id}/registrations` | `/api/staff/tournaments/{tournament_id}/registration` |
| Record with its own identity | `/{tournament_id}/penalties/{penalty_id}` | `/{tournament_id}/brackets/{discipline}/penalties/{penalty_id}` |
| Custom action | `POST .../matches/{match_id}/restart` | `POST .../matches/{match_id}/actions` |
| Words in a segment | `/payment-reviews` | `/paymentReviews` or `/payment_reviews` |
| Path parameter | `{tie_break_id}` | `{id}` |

### Variables and parameters

- Name the thing held, such as `tournament_registration` or `staged_storage_key`. Avoid `t`, `row`, `data`, and `obj` when a domain word exists.
- Use plural names for collections and `<things>_by_<key>` for lookups, such as `tags_by_registration`.
- Name booleans as questions or states, such as `is_public` or `requirements_checked`.
- Include the unit when the type does not show it, such as `expires_in_seconds` or `match_time_limit_seconds`.
- Keep the shared names: `session` for the database session, `payload` for the request body, `admin` for a verified staff user, and `actor` for the user a workflow acts for.

## Dependency direction and shared capabilities

- `app/api/` assembles routers and maps domain errors to HTTP. It owns no business rules, domain models, or persistence workflows. Domain services and models do not import API assembly. Routers call services. Services do not import routers.
- Services may use their domain's schemas, models, and helpers, plus auth identity types and core infrastructure.
- Core does not import domain services, models, or routers. Pass required values into it.
- For another domain's behavior, use a deliberate public service contract. Do not call its router or scatter writes to its tables. Keep the dependency one-way.
- Share database sessions, authentication, and storage clients rather than duplicating them within domains.
- Fix runtime cycles by clarifying ownership. `TYPE_CHECKING` and deferred annotations address type-only references. Shared domain constants or value types may live in a small module within that domain.

`core/files` owns `StoredFile`, `ArchivedFile`, storage operations, and `archive_file`. Consumers own document associations, purpose, validation, access, retention, and current-version selection. Core may provide bounded reads and signature detection without imposing tournament upload policy. Tournament registration windows and minor eligibility stay in tournaments. See [decision 0008](../specs/decisions/0008-shared-files-and-archives.md) when its rationale or reuse examples matter.

Payments owns generic `Payment` and `Refund` facts and exposes persistence services to consumers. Tournaments owns payment settings, proof reviews, registration payment/refund associations, full-refund rules, and deadlines. Core and payments do not import consumers or hold their foreign keys. See [decision 0009](../specs/decisions/0009-shared-payments-and-domain-associations.md).

## HTTP and schemas

Routers declare paths, methods, auth and session dependencies, request/response schemas, and status codes. They extract transport context, call services, and map results to response schemas. Shared exception handlers map domain errors to HTTP.

Keep queries, commits, record access, and calculations in services. Pass the verified actor and explicit values, such as a client address rather than `Request`. Place routes as described in [Router layout](#router-layout).

Use explicit response schemas to prevent private-field leaks. Preserve routes, status codes, error shapes, and pagination during structural refactors. Do not introduce response envelopes as a side effect.

Schemas validate types, required fields, formats, and consistency between submitted values, such as rejecting an end date before the start date. Services decide registration windows and actor permissions. Validators do not query databases, fetch settings, or authorize. Services may accept schemas without a duplicate DTO.

### Types

Annotate every parameter and return value. Name each shape instead of passing a bare `dict`, `list`, or `Any`.

| Shape | Use | Example |
| --- | --- | --- |
| Request or response contract | Pydantic model | `RevisionedWrite` in a `schemas` module |
| Dict that stays a dict inside the app | `TypedDict` | `BracketState` in `tournaments/brackets/schemas/state.py` |
| Internal value object | dataclass | `BracketChange` in `tournaments/brackets/services/changes.py` |

```python
# Correct: the shape is named and the response stays as the service built it
@router.get(MATCH, response_model=None)
def read_staff_match(tournament_id: int, match_id: int, session: DB, admin: Admin) -> MatchDetails:
    return read_match_details(session, tournament_id, match_id, admin, staff=True)

# Wrong: nothing says what a match holds
def read_match_details(session, tournament_id, match_id, actor, staff) -> dict:
```

FastAPI turns a route's return annotation into its response schema, which drops
undeclared fields. When the annotation is a `TypedDict`, set
`response_model=None`. Declare a Pydantic `response_model` only after checking
every field the frontend reads.

Check types from the repository root:

```sh
docker compose -f compose.test.yml -p kb-test-your-name run --rm backend mypy app config --ignore-missing-imports
```

## HTTP route design

Prefer resource URLs and standard HTTP methods. Use lowercase, hyphenated segments,
plural collections, and identifiers after collections. Use query parameters for
filtering and pagination. Preserve established lookup identifiers.

Paths express public domain concepts, not package structure. A domain namespace
groups collections. A parent ID scopes them to one record:

- `/api/staff/tournaments/payment-reviews`: reviews across tournaments.
- `/api/staff/tournaments/{tournament_id}/payment-reviews`: reviews for one tournament.

Nest only when the parent defines scope. Keep nesting shallow. Do not repeat the
domain when it already names the resource, as in `/api/tournaments/{tournament_id}`.

Use `/api/staff/` for staff-only endpoints, with visible `require_admin` on each.
Guest-accessible and signed-in endpoints use `/api/` with explicit auth dependencies.
Prefixes do not authorize callers. Do not duplicate a method/path by role.
Shared endpoints may return the caller's permitted projection.

| Method | Use | Idempotent by method semantics |
| --- | --- | --- |
| GET | Read a resource or collection | Yes |
| POST | Create a resource or run a command | No guarantee |
| PATCH | Update a resource | No guarantee |
| DELETE | Remove a resource | Yes |

GET has no request body or domain side effects. Logging and metrics are allowed.
Idempotence concerns repeated effects, not identical responses. See
[HTTP semantics](https://www.rfc-editor.org/rfc/rfc9110.html#section-9.2) and
[PATCH semantics](https://www.rfc-editor.org/rfc/rfc5789.html#section-2).

### Updates use PATCH

Do not use PUT for API routes. Presigned S3 upload URLs are not API routes.

PATCH goes on a resource URL only. Never on a field sub-path or a verb.

- `PATCH /api/staff/tournaments/{tournament_id}` updates a tournament.
- `PATCH /api/staff/tournaments/{tournament_id}/matches/{match_id}` updates a
  match's video fields, not `.../matches/{match_id}/video`.
- `PATCH .../registrations/{number}/tags` replaces the tag selection. The
  selection is a resource with its own GET.

A command with its own rules is a POST action. Its body keeps full-request
semantics, so an omitted field takes its default. There is no merge.

- `POST .../matches/{match_id}/record-result`
- `POST .../rounds/{round_id}/edit-pairings`
- `POST .../tie-breaks/{tie_break_id}/resolve`

Partial update rules for an editable resource:

- An omitted field keeps its stored value.
- An explicit null clears a nullable field. On any other field it is a 422.
- Unknown fields are rejected.
- Rules about stored and supplied values together also hold.

Declare a `<Resource>Update` schema that FastAPI validates like any body.

- Share `Annotated` field types with the create schema, so limits are written
  once and appear in OpenAPI.
- Default a nullable field to `None`. Default any other field to `OMITTED` from
  `app/tournaments/schemas.py`, so only an explicit null is rejected.
- Put rules that need only the supplied value on the schema.
- A rule that compares fields is a plain function. The create schema validator
  and the update service both call it. It raises `CombinedFieldRuleError`, a 422.

```python
class TagUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: TagName = OMITTED
    eligibility_description: TagEligibility = OMITTED
```

Follow FastAPI's
[partial update pattern](https://fastapi.tiangolo.com/tutorial/body-updates/#partial-updates-recap).
The service locks the row, assigns only the supplied fields, and commits. The
FastAPI docs use `model_copy` for a dict store. Rows are assigned directly.

```python
changes = payload.model_dump(exclude_unset=True)
for name, value in changes.items():
    setattr(tag, name, value)
session.commit()
```

Do not merge into a full model to validate it again.

A body with one required value, such as `{"tag_ids": [...]}`, needs no update
schema.

Prefer resource operations over verbs such as `/createRegistration`. Model workflows
as resources when clients need their identity, state, or history. Do not invent a
resource solely to avoid a verb. Validation and side effects alone do not require
an action route.

When standard resource operations do not express the intent, use a custom action.
State-changing actions use POST to `<resource-path>/<action>`, with identifiers
before a short verb phrase. For example, a resend command could use
`POST <registration-path>/resend-confirmation`. Use a collection path only for
collection-wide actions. Document inputs, results, and retry behavior.

Services enforce lifecycle rules, capacity, authorization, and required notifications
for both resource operations and actions. Field updates must not bypass these rules.

Apply these rules to new or explicitly redesigned routes. Preserve existing paths,
identifiers, and trailing slashes until migration is scoped. Update callers, tests,
and owning API documentation together. Routing cleanup does not authorize database
identity changes or API versioning.

## Status codes

Follow [RFC 9110](https://www.rfc-editor.org/rfc/rfc9110.html#section-15.5).

| Code | Meaning | Example |
| --- | --- | --- |
| 400 | The request cannot be read | Broken JSON, bad path or query parameter |
| 401 | Not signed in | Missing or invalid token |
| 403 | Signed in without permission | Staff route for a regular user |
| 404 | No such resource in the caller's scope | Unknown match |
| 409 | The current state blocks the request | Stale revision, duplicate, closed registration |
| 422 | The body is readable but its content is wrong | Invalid field, unknown tag |

Choose between 409 and 422 by asking what would have to change. If the same body
could succeed after the state changes, it is a 409. If the client must change the
body, it is a 422. FastAPI's own body validation already returns 422.

## Services and transactions

- Use functions unless a class owns meaningful state or dependencies. Group related workflows or rules, such as `tournament_registrations.py` and `tournament_local_dates.py`.
- Accept explicit inputs and return domain results or raise domain errors. Do not accept FastAPI `Request` or `Response`, use `Depends`, or raise HTTP exceptions.
- Keep queries in services. Add repository, selector, manager, or service-class layers only for an actual workflow need.
- Enforce record ownership, visibility, eligibility, and other invariants in the workflow service, including calls outside HTTP.
- FastAPI lifespan creates and disposes sync and async database resources. Domain workflows currently use sync sessions through `app.core.db.get_session`. Scripts own their engines and session scopes. Do not initialize engines on import or copy lifespan-owned resources into module-level aliases.
- The top-level workflow owns commit and rollback. Session scopes close without committing. Helpers use the caller's session without creating another session or committing partway through. Preserve locking and atomicity.
- Translate known database conflicts into domain errors. Do not treat every `IntegrityError` as a duplicate. Unexpected failures remain visible.
- Group related constants and functions. Use type hints to clarify contracts and update docstrings when responsibilities move.

## Reading and writing rows

Services use the generic functions in `app/core/db/`. None of them commit.

| Module | Function | Use | Service function name |
| --- | --- | --- | --- |
| `crud.py` | `create_object(session, row)` | Insert one row | `create_<thing>` |
| `crud.py` | `get_or_create_object(session, Model, *conditions, create=factory, lock=False)` | Return `(row, created)` | `get_or_create_<thing>` |
| `crud.py` | `retrieve_object(session, Model, *conditions, missing=error, lock=False)` | Load one row or raise | `read_<thing>` |
| `crud.py` | `list_objects(session, Model, *conditions, order_by=, limit=, lock=False)` | Queryset, empty without a match | `list_<things>`, `find_<thing>` |
| `crud.py` | `list_objects_paginated(session, query, limit=, offset=)` | Total and one page | `list_<things>` |
| `crud.py` | `update_object(session, row, changes)` | Assign fields | `update_<thing>` |
| `crud.py` | `delete_object(session, row)` | Delete one loaded row | `delete_<thing>` |
| `bulk.py` | `bulk_create_objects(session, rows)` | Insert many rows | |
| `bulk.py` | `bulk_update_objects(session, rows, changes)` | Assign the same fields to many rows | |
| `bulk.py` | `bulk_delete_objects(session, Model, *conditions)` | Delete matches without loading them | |
| `counters.py` | `count_objects(session, Model, *conditions)` | Count without loading | |
| `counters.py` | `object_exists(session, Model, *conditions)` | Check without loading | |
| `conflicts.py` | `unique_conflict(session, error, is_duplicate=)` | Turn a duplicate key into a domain conflict | |

Use `retrieve_object` when the row must exist. `missing` covers no match only, and
several matches raise `MultipleObjectsFoundError`. When a missing row is a normal
answer, narrow `list_objects` instead. `.one_or_none()` returns `None`, `.first()`
takes the first of several and `.all()` returns them all. Pass `limit=` when the
conditions can match many rows and you need only some.

`lock=True` takes a row lock. Use it when a decision made from the row leads to a
write. It cannot lock a missing row, so `get_or_create_object` needs a unique
constraint or a lock on the parent.

The service authorizes, locks, checks its rules, and commits.

```python
tag = retrieve_object(
    session, TournamentTag, TournamentTag.tournament_id == tournament_id, TournamentTag.id == tag_id,
    missing=RegistrationResourceNotFoundError("Tag not found"), lock=True,
)
update_object(session, tag, payload.model_dump(exclude_unset=True))
session.commit()
```

Put every condition that scopes the row in the query. A row outside the scope
raises the same 404. Call `session` directly for joins, loader options such as
eager loading, `skip_locked`, selecting columns and aggregates. The
bracket phase sync also calls `session.add`, because it adds rows first and
flushes them together.

## Models and errors

Models define tables, constraints, and small derived properties. Services own cross-table decisions. Use `UniqueConstraint` and `CheckConstraint` where applicable. Service checks do not replace constraints protecting concurrent writes.

Mapped domain models inherit `app.core.db.base.BaseModel`, with integer primary keys and shared timestamps. Keep columns ordered `id`, `created_at`, `updated_at`, then domain fields in both metadata and migrations. SQLAlchemy updates `updated_at`. Direct SQL writers must maintain it themselves. A Supabase user ID is a reference column, not a local user table. Do not add UUID identity columns or soft deletion by default. Export mapped classes from a `models/` package through its `__init__.py` and keep Alembic model imports complete. File moves do not justify schema changes.

Keep errors with their owner, without FastAPI types or HTTP codes. Core errors describe infrastructure failures. Domain errors describe business rejection. Map errors in `app/api/exception_handlers.py` and register handlers in `app/main.py`. Never expose raw database or storage exceptions.

## Route access

`app/auth/` owns identity types, token verification, roles, route dependencies, and `GET /api/users/me`. Its `User` and `AnonymousUser` are identity values, not database tables. Supabase owns account creation and credentials.

Declare access dependencies on the endpoint or on its router. An authenticated
router can use `dependencies=[Depends(require_authenticated_user)]` to protect all
its endpoints. Handlers needing the verified identity use the `AuthenticatedUser`
type alias. Router-level dependencies enforce access but do not pass their return
values to handlers. FastAPI reuses the dependency result within the request.
Keep `require_admin` explicit on staff endpoints.

Choose the dependency for the required access:

| Dependency | Access |
| --- | --- |
| `get_current_user` | Guests allowed, invalid tokens rejected |
| `require_authenticated_user` | Verified accounts |
| `require_admin` | Guild staff |

Read roles only from verified Auth-managed `app_metadata.karlbruder_role`. Keep `regular_user`, `guild_member`, and `admin`. Root instructions define staff scope. A valid token proves identity. Services still enforce record-level access and eligibility.

Health, metadata, and generated documentation endpoints are public and have no auth dependency. Preserve those contracts during structural changes. See the [README](README.md#diagnostics) for diagnostic routes and limits.

Throttling is not implemented. Do not add it during unrelated work. When introduced, put shared HTTP throttling helpers in `app/api/` and use a dependency attached to every route, including open routes, rather than a limiter inside one handler.

## Configuration

Use settings, not `os.getenv` in routers or services. Bootstrap selects the environment. Read [local development](../specs/platform/local-development.md) for local/test settings or [data storage](../specs/platform/data-storage.md) when changing data placement.

- Shared process, database, and infrastructure settings belong in `config/`, even with one current consumer. Domain-only behavior settings belong to their domain.
- Validate required settings at startup, including domain-local settings. Do not defer failure until a request.
- `config/base.py` has no defaults for required deployment values. Required Pydantic fields already reject missing values. Validators enforce additional value constraints, such as Supabase URL shape. Do not repeat validation in services or routes.
- Fixed technical defaults, such as the driver and PostgreSQL port 5432, may live on the base class. Deployment-specific hosts, database names, users, passwords, and buckets do not get shared production defaults.
- `LocalSettings` may default the Compose domain database, but not the hosted Supabase Auth database. `TestSettings` may use the test database for the Auth diagnostic because that stack has no hosted Supabase.
- `AwsSettings` does not invent database connection values. Secrets Manager fills values left unset by the environment. `SECRET_NAME` and `AWS_REGION` are required at startup. Local/test defaults stay in their environment classes.

## Known implementation gaps

These existing paths and behaviors are migration gaps, not precedents for new boundaries:

- Tournament routes still raise `HTTPException` for some failures. Some also
  catch errors or build responses.
- `tournaments/routers/anonymous.py` still holds configuration and offering
  routes that belong under `routers/<subdomain>/`.
- Health routes have no router prefix. Their full paths come from settings.
- Some test modules import helpers from other test modules.
- Auth settings still live in `config/`. Moving them into auth requires preserving startup validation and environment-specific defaults. Leave them there during unrelated work.

## Database migrations

Read the [migration guide](../docs/database-migrations.md) before generating, applying, resetting or repairing migrations.

- Keep revisions on `master` immutable. Confirm branch-only files appear as additions in `git diff master`. After merging or rebasing, rewrite or regenerate only those revisions on the latest master head. Keep one linear chain. Never run `alembic merge` or create a merge revision.
- Before replacing locally applied revisions, plan a downgrade with the old files or a disposable database rebuild. Rewriting shared or deployed history requires explicit owner authorization and a transition plan. The historical normalization grants no further permission.
- From `backend/`, check `alembic heads` and `alembic history`. Upgrade a disposable database to the base head. Use `poetry run alembic revision --autogenerate -m "describe the schema change"`. Omit `--autogenerate` for data-only changes.
- Use the checked-in configuration. Let Alembic generate the UTC `Create Date`, 12-character lowercase hexadecimal ID and `YYYYMMDD_HHMMSS_<revision>_<slug>.py` filename. Never handwrite revisions, backdate files, pass `--rev-id` or remove timestamps. Filename times must match the recorded UTC second and cannot precede the parent. Ties are allowed. Execution follows `down_revision`.
- Review upgrade and downgrade operations for data preservation, especially renames. Update references. Verify heads and history, run `tests/test_migrations.py` in the Compose test stack and complete the [migration round trip](../docs/database-migrations.md#verification).

## Queries and external calls

Keep queries simple. Use service-level `selectinload` or `joinedload` to avoid per-row relationship queries. Preserve tournament-list pagination.

Ask before adding an index or cache, including `lru_cache` or Redis. PostgreSQL does not automatically index foreign-key reference columns. A process-local cache does not cover all API workers.

If work could stall the API, explain the concern and ask before adding a worker or queue. Outbound calls, including S3 and future backend SES integration, go through small clients that tests mock. Read [architecture](../specs/architecture.md) when changing an integration.

## Tests and verification

These rules are mandatory. `tests/test_layout.py` checks only test mirroring,
root module names, and router file names and placement. Review the rest by hand.

- A test folder mirrors a source folder. `app/` is dropped, so
  `app/messaging/services/` is tested in `tests/messaging/services/`. `config/`
  is tested in `tests/config/`.
- A test file is named after the module or package it covers, `test_<module>.py`.
  Split by behavior with `test_<module>_<behavior>.py`.
- A test that crosses modules goes with the module that owns the behavior it checks.
  Going through HTTP does not move it to the folder root.
- Do not add test files at a domain root. The exceptions are tests that mirror
  an allowed root module, such as `auth/test_dependencies.py`, and package-wide
  guards, such as `tournaments/test_module_imports.py`, `test_layout.py`, and
  `test_migrations.py`.
- Every test folder has an `__init__.py`, so equal file names do not collide.
- Put shared helpers in a `conftest.py` or a helper module, not in another test module.
- Moving or renaming a source module moves its tests in the same change.

| Source | Test location |
| --- | --- |
| `app/tournaments/configuration/services/tournament_local_dates.py` | `tests/tournaments/configuration/services/test_tournament_local_dates.py` |
| `app/tournaments/registrations/services/registration_cancellations.py` | `tests/tournaments/registrations/services/test_registration_cancellations_refunds.py` |
| `app/auth/routers/staff.py` | `tests/auth/routers/test_staff_accounts.py` |
| `config/aws.py` | `tests/config/test_aws.py` |

- Service tests cover business cases. Route tests cover HTTP contracts, auth dependencies, error mapping, and field visibility. Schema tests cover input shape. Preserve integration coverage. A mocked service call alone does not verify API behavior.
- Cover changed branches, edge cases, and failures, especially auth, registration, proofs, and safety-note visibility. Remove obsolete tests without losing retained-behavior coverage.
- Put fixtures in the narrowest applicable `conftest.py`. Keep single-module helpers local. Do not duplicate assertions just to populate extracted test files.
- `db_session` runs automatically and routes receive it through a dependency override. Request the fixture explicitly when a test uses its session. Reuse this setup for domain tests. Do not add SQLite databases or replacement session fixtures. Database lifecycle and factory tests may create resources to test their behavior, using the same Compose database and disposing resources afterward.
- The pytest session creates its test engine and migrates the Compose database to head. Each test uses a transaction that rolls back afterward. Do not create another database from tests.
- Mock calls leaving the process, including Supabase key fetches, S3, and future backend SES calls. Follow root naming and docstring rules.

Run from the repository root with a unique Compose project name:

```sh
docker compose -f compose.test.yml -p kb-test-your-name run --rm backend pytest -x
docker compose -f compose.test.yml -p kb-test-your-name down -v
```

The stack publishes no host ports. Use a narrower pytest selection when appropriate, keeping `-x`. Fix the first failure before continuing. Rebuild when dependencies change. Run Ruff in the same stack by replacing `pytest -x` with `ruff check .`. See the [backend README](README.md#tests-and-lint) for make targets.

## Python style and review

- Use f-strings rather than `str.format` or `%` formatting.
- Raise specific exceptions. Catch only types the function can handle. Otherwise let the failure propagate.
- A leading underscore means module-private. Test through public workflows where practical. Tests alone do not justify making a helper public.
- Keep related behavior together. Write a flow once and pass what differs. Use one name per concept. Extract a local helper when reuse or a clarifying name improves readability.
- Give a short reason beside any Ruff rule suppression.

Report changes, verification, and remaining work. Suggest a Conventional Commit message at each checkpoint. Leave staging and committing to the developer.
