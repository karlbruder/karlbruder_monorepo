# End-to-end tests

**Created**: 2026-11-20
**Last updated**: 2026-12-20

Browser journeys exercise the application across real service boundaries with
synthetic data. For rules about changing E2E tests and fixtures, also read
[AGENTS.md](AGENTS.md).

## Start here

Run commands from the repository or worktree root. You need Docker and Compose,
Node.js, OpenSSL, curl, and `make`.

```sh
npm ci --prefix e2e
npx --prefix e2e playwright install chromium
make test-e2e
```

| Goal | Command |
| --- | --- |
| Run the full suite | `make test-e2e` |
| Run one journey | `./scripts/e2e/run.sh tests/payment-approval.spec.ts` |
| Run the waitlist journeys | `./scripts/e2e/run.sh tests/waitlist.spec.ts` |
| Run the cancellation and refund journeys | `./scripts/e2e/run.sh tests/cancellation-refund.spec.ts` |
| Run the password and recovery journey | `./scripts/e2e/run.sh tests/password-and-recovery.spec.ts` |
| Run the staff role changes journey | `./scripts/e2e/run.sh tests/staff-role-changes.spec.ts` |
| Run the authorization journey | `./scripts/e2e/run.sh tests/authorization.spec.ts` |
| Start an agent exploration stack | `E2E_MODE=explore make test-e2e` |

## Watch and debug tests

To watch the tests run in a browser on the host:

```sh
./scripts/e2e/run.sh --headed
```

To pause and step through a journey with Playwright Inspector:

```sh
E2E_MODE=debug ./scripts/e2e/run.sh tests/payment-approval.spec.ts
```

Omit the test path to debug the whole suite. Both commands run checked-in tests
against a fresh disposable stack. They do not invoke an agent. See
[Playwright agents](#playwright-agents) for agent-assisted work.

## How a run works

```mermaid
flowchart LR
  Runner["E2E runner"] --> Stack["Compose: start services"]
  Stack --> Migrate["Migrate and seed"]
  Migrate --> Browser["Host: Playwright and Chromium"]
  Browser --> Cleanup["Remove containers and volumes"]
  Browser --> Artifacts["Report, journey screenshots, and failure artifacts"]
```

The runner uses a fresh disposable stack and cleans it up after success or
failure. It generates temporary Auth keys, a certificate, and fixture metadata.
Tests use Playwright’s default worker count and parallelism. Different test files
can run concurrently. Pass `--workers` to the runner to override the worker count.
Debug mode uses one worker through Playwright’s `--debug` option.

Normal tests exclude `tests/seed.spec.ts`, which is the agent exploration entry
point. The [seed package](../scripts/e2e/seeds/) creates synthetic accounts and
other data for isolated user journeys across the application. Its
[accounts](../scripts/e2e/seeds/accounts.py) are only for this stack.

```mermaid
flowchart LR
  Browser["Host browser"] -->|"localhost:5174"| Frontend["Frontend / Vite"]
  Browser -->|"localhost:54331"| AuthGateway["Auth gateway"]
  Browser -->|"localhost:4567"| S3["Ministack / S3"]
  Frontend -->|"/api"| Backend
  Backend --> DB["PostgreSQL: domain and Auth databases"]
  Backend --> AuthGateway
  AuthGateway --> Auth["Supabase Auth"]
  Auth --> DB
  Backend --> S3
```

Compose runs the frontend, backend, PostgreSQL, Supabase Auth, and Ministack.
The backend validates real Auth tokens using the local service's JWKS. The
published ports bind to loopback only. PostgreSQL and the backend are not
published. The normal development ports do not change. This stack uses an empty
container-only backend `.env` and does not need development env files or a hosted
Supabase project. Application SMTP uses the disposable Mailpit inbox at `localhost:8026`. Sentry is disabled. Auth requires email confirmation
and sends its mail to the same Mailpit inbox, using the Portuguese sign-up code
template from `docs/runbooks/supabase-auth-email-templates`. Seeded accounts are
confirmed through the admin API.

Each run uses a unique Compose project beginning with `kb-e2e-`. You can set
`E2E_PROJECT` to another unique name with that prefix. The runner refuses to
reuse existing project resources. Fixed host ports prevent concurrent E2E runs.

The password and recovery journey checks password persistence, active sessions,
recovery request instructions, and the sessionless reset guard. Recovery mail reaches
Mailpit, but the journey does not follow its link.

The email sign-up journey creates an account through the UI, reads the
verification code from Mailpit, and lands signed in on tournament registration.

The staff role changes journey checks persisted roles, fresh Auth sessions, and
access across dedicated public and internal tournaments.

The external-roster journey imports CSV athletes without registrations, preserves
name and school homonyms after reload, and rejects an invalid file before import.
It does not establish coverage for complete tournament conduction.

## Conduction work remaining

The [implementation backlog](conduction-implementation-backlog.md) tracks features,
fixes and missing verification, including penalties outside a match.

## Unresolved conduction scenarios

See [unresolved conduction scenarios](unresolved-conduction-scenarios.md) for
concrete examples, owning question IDs, settled withdrawal behavior, and current
verification limits. These scenarios are deferred, not skipped passing tests.

## Maintaining feature seeds

The runner checks the seeder contract with `unittest` before seeding.
Accounts are created and verified before domain fixtures. The ordered
`FEATURE_SEEDS` list in [seeder.py](../scripts/e2e/seeds/seeder.py)
declares each feature function and its metadata namespace. Add a feature there
and keep [fixture-data.ts](fixture-data.ts) aligned. The tournament seed retains
its existing top-level metadata keys. Other features return a dictionary under
their declared key. Duplicate metadata keys fail instead of replacing fixtures.

Features currently depend only on accounts, not on one another's results.
Execution stays sequential in the listed order. Keep commits in the feature and
application services that already own them. There is no outer SQL transaction
covering Auth and S3 writes. A failure names the feature, preserves the original
exception, and stops before JSON metadata is printed. The runner removes the
whole disposable stack after failure, including previously committed fixtures.

## Reports and troubleshooting

| Artifact | Location |
| --- | --- |
| HTML report | `e2e/playwright-report/` |
| Named journey screenshots, including successful tests | Attachments in the HTML report and `e2e/test-results/` |
| Failure traces | `e2e/test-results/` |
| Service logs after failure | `e2e/artifacts/services.log` |

These artifacts are ignored by Git. Open the report with:

```sh
./e2e/node_modules/.bin/playwright show-report e2e/playwright-report
```

Open a test in the report and inspect its numbered screenshot attachments to
review meaningful states in journey order. Screenshots follow assertions for
visible outcomes, including registration terms, payment review, capacity, and
refunds. Compare the images with the assertions and test steps when investigating
a possible false positive. A screenshot is evidence of the rendered state at that
moment. It does not establish persistence, authorization, or hidden service
behavior. The journeys keep their automated checks for those outcomes.

These images use synthetic fixture data. Runs replace the report and test output,
so copy artifacts elsewhere before the next run if you need to keep them.

## Playwright agents

Normal test runs do not invoke an agent or need model API credentials. The agent
workflow uses a separate live exploration stack:

```mermaid
flowchart LR
  Explore["Start exploration stack"] --> Planner["Planner: explore and plan"]
  Planner --> Review["Review plan"]
  Review --> Generator["Generator: write tests"]
  Generator --> Verify["Stop stack and run fresh suite"]
  Failure["Failing test"] --> Healer["Healer: propose a fix"]
  Healer --> ReviewFix["Review diagnosis and diff"]
```

Use a fresh exploration stack for each journey. The healer cannot reliably
separate a stale test from a product regression. Review its evidence and preserve
meaningful assertions. Fix the application if it violates expected behavior.
Keep credentials and browser session files out of plans and artifacts.

For agent work, prefer Cursor with an available Grok model and integration.
Otherwise use Codex. Choose a suitable model and reasoning effort, keep tasks
focused, and check the model and usage in Cursor. Availability and pricing
depend on the account.

### Cursor

1. Install the dependencies above and open the repository root as a Cursor project.
2. Enable `playwright-test` and `playwright-healer` from [`.cursor/mcp.json`](../.cursor/mcp.json)
   and verify that both connect. Planner and generator use the seed-only config.
   Healer uses the regular test config.
3. Select an available Grok model. Inspect the subagent task card to confirm the
   model used. If Grok or the MCP connection is unavailable, use Codex.
4. In a separate terminal, run `E2E_MODE=explore make test-e2e`. Wait for the
   frontend URL and temporary fixture metadata path. Leave the terminal open.
5. Ask Cursor to use `/playwright-planner`, review the plan, then use
   `/playwright-generator`. For a failure, use `/playwright-healer` and review
   its diagnosis. Press Enter in the exploration terminal to clean up, then run
   `make test-e2e` with fresh data.

The [Cursor agent definitions](../.cursor/agents/) adapt Playwright's agent
workflows. Playwright has no Cursor-specific `init-agents` option. Review these
definitions and MCP connections after updating Playwright. See
[Playwright Test Agents](https://playwright.dev/docs/test-agents),
[Cursor MCP](https://cursor.com/docs/mcp), and
[Cursor subagents](https://cursor.com/docs/subagents).

### Codex

The [project config](../.codex/config.toml) connects `playwright-test` and
`playwright-healer` to the parent Codex session. The former uses
`playwright.agents.config.ts` and discovers only the seed. The latter uses the
regular configuration and discovers journeys without the seed. Both use the
locked Playwright package. The [agent definitions](../.codex/agents/) were
adapted from `playwright init-agents --loop=codex`.

1. Install the dependencies above. Open the repository or worktree as the Codex
   project and trust its configuration. Restart the app and reopen the chat if
   needed after changing MCP configuration.
2. Verify both MCP connections in the active session. In the CLI, `codex mcp list`
   shows enabled servers and `/mcp` shows active connections. In the desktop app,
   ask Codex to check both connections. A listed server does not prove the chat
   connected to it.
3. In a separate terminal, run `E2E_MODE=explore make test-e2e`. Wait for the
   frontend URL and temporary fixture metadata path. The metadata identifies
   seeded tournaments, the payment registration, and the staff account UUID.
   Leave the terminal open during exploration. An ignored temporary fixture link
   is removed during cleanup.
4. Ask Codex to use the Playwright planner with the agent seed and journey.
   Review the plan, then ask it to use the generator. Use `playwright-healer`
   for a focused proposed fix. Press Enter to stop the exploration stack, then
   run `make test-e2e` with fresh data.

An MCP entry in an agent definition alone does not connect the parent session.
No global `codex mcp add` is needed. If a server cannot start, check project
trust, the host `node` PATH, `npm ci`, the worktree root, and active connections.
Regenerate and review the definitions after Playwright updates. Regeneration can
overwrite project adaptations. See
[Playwright Test Agents](https://playwright.dev/docs/test-agents) and
[Codex MCP configuration](https://developers.openai.com/codex/mcp).
