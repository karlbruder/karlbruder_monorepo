# E2E review checklist and examples

Use this as a search and reasoning aid. Read `e2e/AGENTS.md` first. Check its
current wording and exceptions before calling an example a violation. These are
illustrative fragments, not additional requirements. Inspect helpers and seed
metadata before deciding whether a journey is isolated.

## Isolation and fixtures

- Check how each changed journey selects and mutates records. In a shared list,
  `page.getByRole("row").first()` assumes list order; finding the row containing
  the scenario's unique synthetic registration number is the intended pattern.
  `expect(rows).toHaveCount(5)` assumes a global total; assert the scenario's own
  record and outcome instead. Check the locator scope before flagging `first()`:
  it may already be restricted to that record. (E2E instructions: shared lists.)
- A test that expects a different test to create its registration depends on
  execution order. Scenario-specific seed metadata or setup with isolated state
  supports concurrent runs. Trace the actual seed and fixture use before deciding
  that two journeys collide. Do not require every test to use a unique record
  when it only reads immutable shared data. (E2E instructions: synthetic data,
  concurrency and test order.)
- A fixture or metadata name such as `issue123User` encodes an issue rather than
  its scenario; `refundApplicant` describes the use case. When
  `fixture-data.ts` changes, compare its shape and consumers with the Python seed
  metadata under `scripts/e2e/seeds/`. Read outside `e2e/` only for evidence and
  anchor findings to the in-scope change. (E2E instructions: fixture naming and
  metadata.)

## Interaction and evidence

- Prefer an accessible locator such as
  `page.getByRole("button", { name: "Entrar" })` over a CSS class selector when
  it identifies the control. A test ID is permitted when no suitable accessible
  locator exists; establish the actual page context before calling it a
  violation. Portuguese is the default, and localization journeys explicitly set
  another language. (E2E instructions: locators and language.)
- In a successful browser journey, look for a named screenshot **after** the
  meaningful state has been asserted, for example
  `await expect(status).toHaveText("Confirmada"); await capture(page, testInfo, "02-registration-confirmed")`.
  A screenshot of sign-in before any outcome does not replace the required
  meaningful checkpoint. Check helper implementations and the entire journey
  before claiming one is missing. A screenshot alone does not establish hidden
  persistence or authorization. (E2E instructions: visual evidence.)
- Flag a new test that stubs the service boundary it claims to exercise, or
  asserts only an internal request without the relevant user-visible outcome,
  when that is what the journey actually tests. Inspect setup and helpers before
  concluding a boundary was mocked. API checks may supplement visible assertions.
  (E2E instructions: real boundaries and user-visible outcomes.)
- Flag real personal data or real payment proofs in changed fixtures and
  screenshots. A synthetic proof is not a real proof. Avoid exposing sensitive
  content in the review report. (E2E instructions; root Repository conventions.)

## Verification and reporting

- Inspect changed tests, fixture setup, assertions, screenshot helpers and seed
  contracts. Report which were checked. The absence of a runner log in the diff
  is not proof that `make test-e2e` or the focused disposable-stack run was
  skipped. State missing execution evidence as unverified. (E2E instructions.)
