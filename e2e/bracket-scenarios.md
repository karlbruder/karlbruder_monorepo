# Bracket scenarios

**Created**: 2026-12-20
**Last updated**: 2026-12-26

These are test cases, not coverage claims. Use the [competition rules](../specs/tournaments/competition.md), [Monomachia rules](../specs/tournaments/events/monomachia-2027.md#competition-rules) and [implementation gaps](../docs/implementation-gaps.md#competition).

## Preparation and publication

- Run a CSV-only tournament and a mixed roster. Reject a bad batch intact. Keep namesakes distinct, preserve unknown experience, reject exempt purchases and reimport an eligible registration without duplicating it.
- Use two events and two disciplines. Change settings independently, reload, attempt invalid edits and verify that unrelated edits preserve the settings. Change the Swiss target and test early completion.
- Pair eight athletes with six from one club. Allow unavoidable teammates. Allocate eight matches across three Arenas with loads of 3, 3 and 2. Check judge conflicts with each preference on and off.
- Edit the draft before publication. Review the selected Arenas, judges and scoring. Race a settings edit against publication and retry a failed publication. Verify one consistent set of published values for qualification, final and deciding rounds.
- Use five valid exchanges in qualification and seven in finals. Try to edit the limit after publication. Check that the original round still ends at five and that other disciplines are unaffected.

## Qualification and tie-breaks

- For Monomachia with an odd field, give priority to an athlete without a prior bye over a lower scorer who has already rested. Among those without a bye, choose the lowest ranking points and draw lots among ties. If the choice blocks legal pairings, try the next eligible candidate. Closing the round awards one point without a match or bonus. MONO-AC-035.

- If a deciding fight is tied after five exchanges with time expired, record another exchange in the same match. Enter its time from the start, which may pass the duration. Confirm only once the net scores differ.
- Third, fourth and fifth have equal ranking points for two places. Compare confirmed qualification net score difference, then first bloods, then older age. Generate no extra qualification matches. A wins 7–4 and loses 0–6, while B wins 4–1 and loses 2–3. Both earn 9/7 ranking points, but B has +2 score difference against A's −3. Test negative scores after yellows and recalculate after a penalty edit. MONO-AC-015.
- At the qualification cut, equal score difference is separated by first bloods. Equal first bloods are separated by the earlier birth date. Equal or unavailable dates require staff selection without a match. Keep dates out of audience responses. MONO-AC-036.
- In a permitted round-robin final, A beats B, B beats C and C beats A with equal tie-break points for an award. Staff choose the remaining order. The original match results and ordinary standings remain intact.
- For a final placement or tag first-place tie between two athletes, play an extra match. At 3–3 after seven valid exchanges before time expires, keep recording exchanges in the same match. For three tied athletes, compare points from three round-robin matches. Do not substitute the qualification-cut score-difference/age hierarchy for these award matches. Reject final tie-match generation when the configured final phase does not allow it. MONO-AC-037.
- Second and third are already through with equal points. With four first bloods against two, the athlete with four receives seed B. If both have four, keep the automatic order. Both still face every other finalist.

## Other sporting scenarios

- In Monomachia, test withdrawal, red card and black card separately. From the remaining athlete’s perspective, 7–4 earns 9/7 points, 4–4 earns one point and 4–7 earns one point. Preserve the score and exchanges through confirmation and reload. A pre-match absence earns the present athlete one point without bonus. MONO-AC-033.
- Give the athlete leading 8–5 a red card worth three ranking points. The offender loses and drops from one ranking point to −2. The opponent wins one point. Verify the result and deduction persist exactly once. MONO-AC-034.

- If both athletes cannot continue at 8–5, preserve the partial score and history. Neither receives ranking credit. If the leader instead receives a black card, preserve the score, immediately disqualify the leader and award the opponent one ranking point without bonus.
- Four athletes have all faced each other after three Swiss rounds. With [repeat-free pairing](../specs/tournaments/competition.md#swiss-pairings-and-club-preferences) on, cancel the warning and check that no draw changed. Authorize round four, then verify round five warns again. Turn the setting off and check that generated and manual draws need no approval. With a larger field, verify generation still avoids unnecessary repeats.
- If A leads 11–6 but withdraws, preserve 11–6 and the match history. B wins and receives exactly 1 ranking point without bonus. A receives zero ranking credit for this match. Earlier results and earned ranking points remain.
- A black card excludes the athlete from rankings and awards. Retain earlier results. Already published future matches receive explicit WO decisions.
- For victory bonuses only, replace each negative score with zero. Preserve actual negative scores elsewhere.
- Record two yellow cards worth two points each. Retry the save. The deduction remains four. Apply a red card to qualification after it closes and check that it leaves the final untouched.
- Compare 0–0 with a nonzero draw. Verify zero ranking credit for the former and half a point each for the latter under Monomachia rules.
- Filter main-phase standings by registration tags, including finalists. In a separate mixed-roster tournament, verify that unlinked external competitors remain in general standings without tags. Resolve a decisive tag tie before showing a unique winner.

## Results and corrections

- Confirm a started fight while both time and exchanges remain. Cancel the early-finish prompt and verify it stays unconfirmed, then accept it and verify its saved finish. At clock expiry or the published exchange limit, confirmation proceeds without another prompt. No expiry checkbox or persisted expiry flag is used. TC-017.

- Check a guest, nonmember, member and admin on public and internal events. An unauthorized internal event looks unavailable. Never expose private registration or judge information.
- Open the second available match first. Compare unsaved, provisional and confirmed scores across two sessions. Reject stale changes and recover after a failed refresh. Keep provisional points out of official standings.
- Reopen a confirmed match after final publication. Recalculate from the current records. If a later phase no longer matches, invalidate that phase, generate it again and publish separately. Verify independent discipline results and authorized replay changes.

## Verification follow-up

The earlier full run reported 3 passes and 19 failures, including navigation and tournament form locators. Reproduce failures against the current application before revising tests. The external CSV journey alone does not establish full competition coverage. Use the [E2E guide](README.md) for execution and evidence. Check concurrency and score calculations in focused application tests.
