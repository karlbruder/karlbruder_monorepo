# End-to-end tests

Read the relevant setup and verification sections of the [E2E guide](README.md)
before changing journeys or their infrastructure. Read its Playwright-agent
setup only when using that workflow.

- `tests/*.spec.ts` contains browser journeys. `tests/seed.spec.ts` is only an
  agent exploration entry point and is excluded from the normal suite.
- `fixture-data.ts` reads the metadata emitted by the Python seed package in
  `scripts/e2e/seeds/`. Keep its shape and consumers in sync with the seeds.
- Use synthetic data and isolate stateful journeys so tests can run concurrently.
  Exercise real service boundaries and assert user-visible outcomes.
- All tests share one database and mail inbox. Search shared lists for your own
  record instead of relying on its position or page. Do not count global totals.
  Do not depend on test order or another test's changes.
- Journeys use Portuguese by default. Set another language explicitly when testing
  localization. Prefer roles and accessible names or labels. Use test IDs when a
  suitable accessible locator is unavailable. Share helpers for repeated actions.
- Attach named screenshots at meaningful verified states in successful journeys.
  Use `visual-evidence.ts` after assertions settle the visible outcome. Choose
  checkpoints that let a person inspect the selected tournament, changed status,
  amounts, capacity, or the effect across participant and staff views. Use ordered
  names that explain the state. Avoid capturing every click or sign-in screen.
  Screenshots supplement assertions. They do not prove persistence, authorization,
  or hidden service behavior. Preserve those checks and independent contexts.
  Capture only synthetic fixture data and never open real payment proofs.
- Name fixtures and their metadata for the scenario or use case they support.
  Do not use issue numbers in their names. Apply this rule when planning and
  implementing E2E tests.
- Run `make test-e2e` from the repository root for the complete suite. For a
  focused run, use `./scripts/e2e/run.sh tests/<name>.spec.ts`. Both use a fresh
  disposable stack and clean it up. The fixed E2E host ports prevent concurrent
  stack runs on the same host.
