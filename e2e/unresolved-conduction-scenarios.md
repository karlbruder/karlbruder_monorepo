# Unresolved tournament conduction scenarios

**Created**: 2026-12-20
**Last updated**: 2026-12-20

Return here before implementing or adding browser assertions for the cases below. The [Monomachia specification](../specs/tournaments/events/monomachia-2027.md#open-sporting-decisions) owns the decisions. This file supplies concrete test scenarios and links to those questions. Do not infer a winner from current code.

Features and fixes with an agreed direction are tracked in the separate
[implementation backlog](conduction-implementation-backlog.md). A product question
blocks only the behavior that depends on its answer.

## Sporting decisions to revisit

| Question | Scenario | Decision needed before a meaningful test |
| --- | --- | --- |
| MONO-Q1 | Three athletes clearly qualify. Two others tie on ranking points for the last final place | Whether the finals/tags extra-competition procedure also applies at the qualification cut, including larger tied groups |
| MONO-Q2 | All four finalists are known, but two have equal ranking points | How to assign their A–D final positions without inventing a placement criterion |
| MONO-Q3 | Two athletes play an extra deciding match, which ends 3–3 | How to continue the tie-break |
| MONO-Q3 | Three tied athletes play a round robin and remain equal on ranking points | How to continue or resolve the remaining tie |
| MONO-Q4 | Four athletes have completed three rounds and faced every opponent. Another round is requested | Whether to stop qualification, change the target, or allow an explicit exception to the repeat prohibition. Withdrawals may also leave no valid pairing |
| MONO-Q6 | Both athletes are injured during the same match and neither can continue | Match outcome and ranking credit, while preserving recorded occurrences and partial scores |

The current regulation already defines the first tie-break attempt for finals and tags: an extra match for two athletes and a points-based round robin for three or more. Do not treat those procedures as unresolved. It does not specify the repeated-tie cases above. The proposed ranking-points, victories and accumulated-match-points chain was withdrawn by the owner and must not be implemented.

## Settled behavior

- If A leads 11–6 but withdraws, preserve 11–6 and the match history. B wins and receives exactly 1 ranking point without bonus. A receives zero ranking credit for this match. Earlier results and earned ranking points remain.
- The existing `a_absent` or `b_absent` calculation supplies that ranking credit regardless of the partial score. It does not provide a distinct injury/withdrawal label or reason. Marking an athlete inactive alone does not change a match result.
- A black card excludes the athlete from rankings and awards. Retain earlier results. Already published future matches receive explicit WO decisions.
- For victory bonuses only, replace each negative score with zero. Preserve actual negative scores elsewhere.
- There is no historical-data migration requirement. The owner confirms this code has never been merged or deployed.

## Clarified scope and sanction attribution

MONO-Q8 is resolved. Tags filter main-phase standings and identify the highest-ranked eligible athlete within that selection. Do not introduce separate award records or event-specific prize names. If several athletes remain tied, do not present an arbitrary unique winner.

Recording penalties outside a match is required feature work. The regulation permits penalties outside the Arena on page 22. The outside-match flow supports red and black cards only. Organizers enter any yellow-card deduction in the next match, without a standalone outside-match deduction. Record that yellow normally in the next match. No outside-origin note or metadata is required. MONO-Q9 still requires the phase that receives a red-card deduction. Example: staff issue a sanction after qualification has closed but before the final begins. The test must not guess which standings change.


## Current delivery and verification

The current changes preserve distinct manual and CSV homonyms, retain registration-ID deduplication and atomic roster validation, protect draw ranking credit, and use the default Playwright worker count for E2E execution.

- 71 selected backend tests and 13 CSV parser tests passed through Compose.
- The new external-CSV browser journey passed on a fresh disposable stack with one worker. It covers invalid-file rejection, account-free import, distinct homonyms and persistence after reload.
- The existing complete E2E run had 3 passes and 19 failures. Failures include outdated navigation and form locators. The suite is not green.
- Publication snapshots, broader sporting-policy configuration, dedicated withdrawal recording, clocks, sanction history, tag-filtered standings, penalties outside matches and correction workflows remain outstanding implementation work. They are not all blocked by the questions above.

See the [reconciliation report](../docs/tournament-conduction-reconciliation.md) for the implementation sequence and source differences. Do not claim the full conduction inventory is covered by the external-roster test.
