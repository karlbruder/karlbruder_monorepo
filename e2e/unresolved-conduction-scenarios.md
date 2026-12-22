# Tournament conduction scenarios

**Created**: 2026-12-20
**Last updated**: 2026-12-22

Use the [event rules](../specs/tournaments/events/monomachia-2027.md#conduction-rules) for expected outcomes and the [implementation backlog](conduction-implementation-backlog.md) for known gaps. These scenarios describe intended behavior.

## Qualification and tie-breaks

- If a deciding fight reaches 120 seconds tied after five exchanges, record another exchange in the same match. Allow a later timestamp. Confirm only once the net scores differ.
- A beats B, B beats C and C beats A with equal ranking points for one qualifying place. Staff choose who advances. Verify that the earlier match results and standings remain intact.
- For one place between two athletes, play an extra match. At 3–3 after seven valid exchanges before time expires, keep recording exchanges in the same match. For two places among three athletes, compare ranking points from three round-robin matches. Never use age or first blood to award a place.
- Second and third are already through with equal points. With four first bloods against two, the athlete with four receives seed B. If both have four, keep the automatic order. Both still face every other finalist.

## Other sporting scenarios

- If both athletes cannot continue at 8–5, preserve the partial score and history. Neither receives ranking credit. If the leader instead receives a black card, preserve the score, immediately disqualify the leader and award the opponent one ranking point without bonus.

- Four competitors have all faced each other after three Swiss rounds. If staff request another round, require explicit rematch authorization for that draw under [TC-031](../specs/tournaments/conduction.md#swiss-pairings-and-club-preferences). Declining leaves the draw unchanged.

- If A leads 11–6 but withdraws, preserve 11–6 and the match history. B wins and receives exactly 1 ranking point without bonus. A receives zero ranking credit for this match. Earlier results and earned ranking points remain.
- The existing `a_absent` or `b_absent` calculation supplies that ranking credit regardless of the partial score. It does not provide a distinct injury/withdrawal label or reason. Marking an athlete inactive alone does not change a match result.
- A black card excludes the athlete from rankings and awards. Retain earlier results. Already published future matches receive explicit WO decisions.
- For victory bonuses only, replace each negative score with zero. Preserve actual negative scores elsewhere.
- There is no historical-data migration requirement. The owner confirms this code has never been merged or deployed.

## Clarified scope and sanction attribution

MONO-Q8 is resolved. Tags filter main-phase standings and identify the highest-ranked eligible athlete within that selection. Do not introduce separate award records or event-specific prize names. If several athletes remain tied, do not present an arbitrary unique winner.

Recording penalties outside a match is required feature work. The regulation permits penalties outside the Arena on page 22. The outside-match flow supports red and black cards only. Organizers enter any yellow-card deduction in the next match, without a standalone outside-match deduction. Record that yellow normally in the next match. No outside-origin note or metadata is required. Staff apply the red card to the relevant phase. Between qualification and the final, deduct from qualification only.


## Historical verification from the earlier checkpoint

The current changes preserve distinct manual and CSV homonyms, retain registration-ID deduplication and atomic roster validation, protect draw ranking credit, and use the default Playwright worker count for E2E execution.

- 71 selected backend tests and 13 CSV parser tests passed through Compose.
- The new external-CSV browser journey passed on a fresh disposable stack with one worker. It covers invalid-file rejection, account-free import, distinct homonyms and persistence after reload.
- The existing complete E2E run had 3 passes and 19 failures. Failures include outdated navigation and form locators. The suite is not green.
- Publication snapshots, broader sporting-policy configuration, dedicated withdrawal recording, clocks, sanction history, tag-filtered standings, penalties outside matches and correction workflows remain outstanding implementation work.

See the [reconciliation report](../docs/tournament-conduction-reconciliation.md) for the implementation sequence and source differences. Do not claim the full conduction inventory is covered by the external-roster test.
