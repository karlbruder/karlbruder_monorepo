# Competition scenarios

**Created**: 2026-12-20
**Last updated**: 2026-12-23

These are test cases, not coverage claims. Use the [competition rules](../specs/tournaments/competition.md), [Monomachia rules](../specs/tournaments/events/monomachia-2027.md#competition-rules) and [implementation gaps](../docs/implementation-gaps.md#competition).

## Preparation and publication

- Run a CSV-only tournament and a mixed roster. Reject a bad batch intact. Keep namesakes distinct, preserve unknown experience, reject exempt purchases and reimport an eligible registration without duplicating it.
- Use two events and two disciplines. Change settings independently, reload, attempt invalid edits and verify that unrelated edits preserve the settings. Change the Swiss target and test early completion.
- Pair eight athletes with six from one club. Allow unavoidable teammates. Allocate eight matches across three Arenas with loads of 3, 3 and 2. Check judge conflicts with each preference on and off.
- Edit the draft before publication. Review the selected Arenas, judges and scoring. Race a settings edit against publication and retry a failed publication. Verify one consistent set of published values for qualification, final and deciding rounds.
- Use five valid exchanges in qualification and seven in finals. Try to edit the limit after publication. Check that the original round still ends at five and that other disciplines are unaffected.

## Qualification and tie-breaks

- If a deciding fight reaches 120 seconds tied after five exchanges, record another exchange in the same match. Allow a later timestamp. Confirm only once the net scores differ.
- A beats B, B beats C and C beats A with equal ranking points for one qualifying place. Staff choose who advances. Verify that the earlier match results and standings remain intact.
- For one place between two athletes, play an extra match. At 3–3 after seven valid exchanges before time expires, keep recording exchanges in the same match. For two places among three athletes, compare ranking points from three round-robin matches. Never use age or first blood to award a place.
- Second and third are already through with equal points. With four first bloods against two, the athlete with four receives seed B. If both have four, keep the automatic order. Both still face every other finalist.

## Other sporting scenarios

- If both athletes cannot continue at 8–5, preserve the partial score and history. Neither receives ranking credit. If the leader instead receives a black card, preserve the score, immediately disqualify the leader and award the opponent one ranking point without bonus.
- Four competitors have all faced each other after three Swiss rounds. If staff request another round, require explicit rematch authorization for that draw under [TC-031](../specs/tournaments/competition.md#swiss-pairings-and-club-preferences). Declining leaves the draw unchanged.
- If A leads 11–6 but withdraws, preserve 11–6 and the match history. B wins and receives exactly 1 ranking point without bonus. A receives zero ranking credit for this match. Earlier results and earned ranking points remain.
- A black card excludes the athlete from rankings and awards. Retain earlier results. Already published future matches receive explicit WO decisions.
- For victory bonuses only, replace each negative score with zero. Preserve actual negative scores elsewhere.
- Record two yellow cards worth two points each. Retry the save. The deduction remains four. Apply a red card to qualification after it closes and check that it leaves the final untouched.
- Compare 0–0 with a nonzero draw. Verify zero ranking credit for the former and half a point each for the latter under Monomachia rules.
- Filter main-phase standings by registration tags, including finalists. In a separate mixed-roster tournament, verify that unlinked external competitors remain in general standings without tags. Resolve a decisive tag tie before showing a unique winner.

## Results and corrections

- Check a guest, nonmember, member and admin on public and internal events. An unauthorized internal event looks unavailable. Never expose private registration or judge information.
- Open the second available match first. Compare unsaved, provisional and confirmed scores across two sessions. Reject stale changes and recover after a failed refresh. Keep provisional points out of official standings.
- Reopen a confirmed match after final publication. Retain the previous result and reason. Check downstream pairings, qualifiers and podiums through review and explicit republication. Verify independent discipline results and authorized replay changes.

## Verification follow-up

The earlier full run reported 3 passes and 19 failures, including navigation and tournament form locators. Reproduce failures against the current application before revising tests. The external CSV journey alone does not establish full competition coverage. Use the [E2E guide](README.md) for execution and evidence. Check concurrency and score calculations in focused application tests.
