# Tournament conduction implementation backlog

**Created**: 2026-12-20
**Last updated**: 2026-12-20

This file tracks development and fixes remaining after the current checkpoint. It is not an implementation approval or a claim of test coverage. Product questions and concrete ambiguous scenarios live in [unresolved conduction scenarios](unresolved-conduction-scenarios.md). The owning [conduction](../specs/tournaments/conduction.md), [Monomachia](../specs/tournaments/events/monomachia-2027.md#conduction-rules) and [results](../specs/tournaments/results.md) specifications govern behavior.

The list records identified gaps. Recheck current code and existing tests before implementing each item. Resolve only the product questions that affect that item. Use synthetic data, application tests through Compose and a disposable E2E stack using the default Playwright worker count.

## Features and fixes

| Status | Work | Expected result and verification | Dependencies |
| --- | --- | --- | --- |
| Open | Publication settings snapshots | Preview applicable scoring, duration and supported policies before publication. Freeze them for each published qualification, final and tie-break round. Later edits affect unpublished rounds. UI, backend validation, scoring, confirmation and correction use the same snapshot. Test reload, concurrent settings edits, failed publication and retry without replacement | First publication of each round is the proposed boundary. No historical-data migration is needed |
| Open | Access after configuration changes | Removing a modality or changing a format must not make recorded competition history inaccessible. Define and validate supported edits without silently reinterpreting published matches | Coordinate with publication snapshots |
| Open | Arena review at publication | Let staff review the Arena selection and judge configuration that will be published. Handle changes since generation, recompute draft allocations when appropriate, and preserve published assignments. Test private judge-data boundaries | Coordinate with publication snapshots |
| Open | Supported event policies | Use supported configured policies for each tournament. Identify which sporting parameters are configurable and which are fixed by a selected policy. Do not silently impose Monomachia on every event | No new sporting defaults for unanswered questions |
| Open | Swiss policy reconciliation | For Monomachia, avoid same-school pairings in every round when possible. Preserve experience handling, first-blood pairing criteria, bye fairness and repeat avoidance. Test manual pairing validation and progression prerequisites | MONO-Q4 blocks only the impossible-pairing fallback |
| Open | Match clock and bound lifecycle | Implement start, ordinary stops, safety pause, resume and clock persistence across reload. Ringout restarts the same bound. Validate timestamps using published duration and enforce the adopted ending conditions. Cover provisional records and result confirmation | Coordinate with publication snapshots and the event policy |
| Open | Withdrawal recording | Add an explicit injury/withdrawal outcome and appropriate reason handling. Preserve the partial score and earlier results. Award the opponent exactly 1 ranking point without bonus and the withdrawing athlete zero for this match. Test withdrawal while leading 11–6. Preserve ranking position and distinguish withdrawal from absence and check-in | Single-athlete behavior is settled. MONO-Q6 concerns both athletes being unable to continue |
| Open | Sanction history and black cards | Record individual warnings and card occurrences with their effects. Do not implement the superseded automatic promotion chain. Black cards exclude athletes from rankings and new participation while retaining earlier records. Apply explicit WO decisions to already published future matches. Test deductions, repeated submissions and sporting history | Black-card consequences are settled |
| Open | Penalties outside a match | Allow staff to record red and black cards without associating them with a match. Red cards apply the selected ranking deduction. Black cards apply disqualification. Preserve occurrence history and enforce authorization. Do not build an outside-match yellow flow or origin tracking. Organizers enter yellow deductions normally in the next match | MONO-Q9 blocks red-card phase attribution. It does not reopen black-card scope |
| Open | Tag-filtered main-phase standings | Carry applicable participant tags into competition results, including a way to support external participants. Filter the existing main-phase ranking by tag and show the highest-ranked eligible athlete in that selection. Support multiple tags and finalists retaining tags. Do not add separate award records or event-specific prize models. Test tag membership, event isolation and equal top positions | Reuse existing tag capabilities. Do not invent a unique winner for unresolved equality |
| Open | Qualification, final and tag tie-break flows | Cover the implemented final extra-match and points-based round-robin paths through publication. Add the missing tag-scoped tie handling within filtered standings. Keep final ranking separate from main-phase ranking. Add a supported continuation flow only after its rule is settled | MONO-Q1/Q2 affect qualification and seeding. MONO-Q3 affects remaining ties |
| Open | Corrections and concurrent operation | Add reasoned reopening, correction and voiding with retained history. Recalculate scores, standings and sanctions under published settings. Flag dependent pairings, qualifiers and results for review and block dependent publication until reconciled. Test provisional save followed by confirmation, stale-write rejection and refresh recovery | Coordinate with snapshots and sanction history |
| Open | Attendance, participation and calls | Separate presence marks from sporting active status. Preserve history through withdrawal, temporary inactivity and reinstatement. Provide Arena calls and queues without automatic WO from attendance or call status. Reconcile the requested pending inclusion of new participants after qualification starts with the current roster lock | Do not invent inclusion or exceptional-outcome policies |
| Open | Shared results and final publication coverage | Verify guests, members and admins across public and internal tournaments. Hide drafts, private registration fields and staff diagnostics. Distinguish provisional, official, under-review and finally published results. Verify settled podium reload, sporting lock and authorized video add/change/removal after publication | Preserve existing authorization and video-consent checks |

## Test-suite repair and missing coverage

- [ ] Repair the failures observed in the complete E2E run. That run had 3 passes and 19 failures. Inspect each failure before changing assertions. Examples include the old `Minhas inscrições` navigation link and outdated tournament-form labels. Do not weaken assertions to make tests pass.
- [ ] Extend setup coverage beyond saving and reloading one match duration. Verify independent modalities and tournaments, invalid settings, unrelated edits preserving settings, round-target changes and early completion.
- [ ] Add a complete CSV-only conduction journey and mixed manual, CSV and eligible-registration journeys. Preserve atomic rejection, distinct identities, registration reimport safety and known versus unknown experience.
- [ ] Add browser journeys for publication snapshots, match operation, final progression and tag-filtered results as their implementation becomes available. Use lower-level tests for policy boundaries and concurrency rather than repeating every case in the browser.
- [ ] Keep meaningful screenshots, isolated fixtures and actual service boundaries. Do not claim deferred or unimplemented behavior is covered by a test name.
- [ ] Run relevant Compose application checks and the complete serialized E2E suite after the affected implementation and test repairs. Record remaining failures explicitly.

## Already delivered in the current checkpoint

- Distinct manual and CSV athletes may share the same name and school. Registration-ID deduplication and atomic import validation remain.
- Draw regression tests protect zero credit for 0–0 and half a ranking point for other equal scores. The correct ranking implementation was retained.
- Playwright configuration and the runner use the default worker count. Debug mode uses one worker through Playwright’s `--debug` option.
- A new external-CSV browser journey covers invalid-file rejection, account-free import, distinct homonyms and reload.
- The specs and unresolved-scenario notes record the regulation reconciliation and subsequent owner decisions.

Recorded checks: 71 selected backend tests and 13 CSV parser tests passed through Compose. The new CSV browser journey passed separately. The complete existing E2E suite is not green. See the [reconciliation report](../docs/tournament-conduction-reconciliation.md#verification) for verification context.
