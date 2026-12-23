# Backend concurrency test plan

**Created**: 2026-11-04
**Last updated**: 2026-12-22

## Decision and current scope

Competing requests must preserve the same registration, payment and capacity rules as sequential requests. In particular, [CAP-003 and CAP-AC-002](../specs/tournaments/capacity-and-waitlist.md) prohibit overbooking the last seat. Sequential tests alone cannot verify this.

The shared concurrency test suite and marker remain deferred. Preserve existing coverage for registration number allocation and concurrent message dispatch. Ordinary workflow and rollback tests remain necessary.

## Proposed concurrency checks

- Register a `concurrency` pytest marker and document how to select the marked tests.
- Inventory race-sensitive behavior across the implemented backend workflows and
  map each case to its domain rule, expected outcome, and current coverage.
- Define one reusable methodology for overlapping database transactions. Use the
  isolated Compose PostgreSQL stack and a separate session per concurrent operation.
  Decide how shared fixtures become visible and how committed evidence is cleaned up.
- Use deterministic coordination and bounded waits. Failures must identify the
  competing operations and expected persisted result. Avoid timing-dependent sleeps.
- Define how fresh-session reads verify committed outcomes and how mocked external
  calls verify that delivery follows commit and does not replay on conflicts.
- Decide and document default test selection, explicit execution, and CI integration.
  Keep ordinary tests isolated from committed race-test fixtures. Verify evidence integrity through the application and clean up the test stack on failure.

## Initial race inventory

| Area | Cases to assess and cover |
| --- | --- |
| Registration | Concurrent number allocation and duplicate active-registration attempts. Audit the existing registration race test before migrating it to the shared methodology |
| Shared registration products | Registration selection overlapping a product edit, repricing, or deactivation. The workflow locks the product and rereads its current price. An overlapping-request probe remains outstanding. |
| Capacity | Two approvals with one remaining seat. Confirm at most one registration and persist the other waitlist outcome |
| Proof review | Repeated or competing approvals, and approval versus rejection of the same proof. Persist one decision and at most one receipt without duplicate notices |
| Proof replacement | Replacement versus approval/rejection. Review only the exact current submission and preserve proof history |
| Commit and delivery | Verify saved outcomes and released locks before account lookup or SMTP. Delivery failure leaves the committed decision intact |

## Verification of the proposed suite

- The marker is registered and its documented selection works.
- Existing race coverage is assessed and retained or replaced with equivalent coverage.
- The inventory identifies covered and outstanding cases with explicit ownership.
- Concurrent operations use independent transactions against the same test database.
- Tests assert final persisted state, conflicts, and relevant external side effects.
- The documented local and CI commands terminate on failure and remove test resources.

## Related specifications

[Local development](../specs/platform/local-development.md), [capacity](../specs/tournaments/capacity-and-waitlist.md),
[payments](../specs/tournaments/payments-and-confirmation.md), and
[registration](../specs/tournaments/registration.md).
