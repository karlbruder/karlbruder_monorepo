# Implementation gaps

**Created**: 2026-12-22
**Last updated**: 2026-12-24

This register groups gaps by topic. It compares the reviewed source at `cc19729` with the [requirements](../specs/README.md). When you pick a gap, recheck the code and tests, then link an existing issue or create one for that work. Remove the entry once the fix is verified.

The [tournament model map](tournament-model.md) describes the updated branch foundations. The remaining gaps below include workflows that still need user interfaces.

## Registration and access

| Area | Observed gap | How to verify the change |
| --- | --- | --- |
| [Discipline entries](../specs/tournaments/capacity-and-waitlist.md) | The backend tracks independent seats. Multi-discipline selection, package configuration and mixed outcome screens remain deferred. | Show each selection and its status, promote only the selected waiting entry and show one payment total. CAP-AC-012/013 |
| [Website](../specs/public-website/presentation-and-navigation.md) and [catalog](../specs/tournaments/catalog.md) | Register and Brackets lead to the list. Event details lack a registration action and show competition menus early. | Both links open the correct Monomachia edition in the selected language. Stay on the website if identification fails or is ambiguous. Offer registration through sign-in while open, even when full. Keep the three advertised competitor options. WEB-003, CAT-014–015 |
| [Account sessions](../specs/identity/authentication-and-access.md) | A failed remote sign-out can leave local access active. Sign-in can lose part of the return destination. | End local access on failure and explain the remote session risk. Return to the selected event with the original path, query and fragment after sign-in. |
| [Public diagnostics](../specs/platform/data-storage.md) | Masked connection URLs still expose connection details. Tests expect URLs. | Check success and failure for both databases. Only approved status and schema information is public. Keep deployment checks independent. DATA-008 |
| [Directory privacy](../specs/tournaments/consent-and-privacy.md) | The disclosure refers broadly to authorized users. | Explain staff-only directory access before submission. Distinguish public sporting activity from private registration status. PRIV-006 |
| [Consent](../specs/tournaments/consent-and-privacy.md) and [event conditions](../specs/tournaments/events/monomachia-2027.md) | Minor pass holders are asked for a guardian form. The minimum age check for competition entry and upgrades was not established. Participation and media disclosures are incomplete. | Require age 14 and signed guardian consent for minor competitors at entry or upgrade. A pass alone has neither restriction. Present the agreed conditions. Missing live coverage approval excludes the minor from live coverage only. Guild staff approve wording and handle privacy requests manually. |
| [Withdrawal](../specs/tournaments/registration.md) | Disabling application refunds blocks withdrawal. | Withdraw without creating a refund. Explain how to email the guild for Monomachia refund review. REG-013 |
| [Payment review](../specs/tournaments/payments-and-confirmation.md) | Initial approval has no subsidy prompt. Discounts currently come from complimentary upgrades. | On an initial shortfall ask staff whether to grant the difference. Save only an explicit grant. Keep the actual receipt, including zero, and count any grant once in later upgrades. PAY-018 |
| [Payment proofs](../specs/tournaments/payments-and-confirmation.md) | The backend accepts additional waitlist proofs. The screen and its test exclude them. Staff status follows the latest proof. Cancellation hides history and replaced proofs can still look pending. | Add a proof while waitlisted. Keep verified payment distinct from additional review in lists, filters and details. Retain accurate history after replacement or cancellation. Review cannot reactivate a cancelled registration. |
| [Financial summary](../specs/tournaments/registration-summary.md) | Totals rely on upgrade discounts and lack the external refund explanation. | Include initial grants. Check cancellation with refunds disabled and a verified zero payment. Retain value and discount. Explain that external refunds leave totals unchanged. Distinguish incomplete amounts from zero. SUM-AC-009/010 |
| [Confirmation email](../specs/tournaments/communications.md) | Assigning a place from the waitlist misses the automatic confirmation. | Confirm a waitlisted athlete once. Attempt one notice. Show staff any failure and retain the seat. |
| [Catalog](../specs/tournaments/catalog.md) and [administration](../specs/tournaments/administration.md) | End dates can be omitted. Public events can become internal. Deletion checks registrations but lacks explicit bracket and result checks. Search lacks club and city. | Require both dates and accept a single full day. Reject public to internal changes. Test deletion with each blocker separately, including a cancelled registration, generated bracket or result. Search by club and city. ADM-002/015 |

## Competition

Use the [platform rules](../specs/tournaments/competition.md), [event exceptions](../specs/tournaments/events/monomachia-2027.md#competition-rules) and [results rules](../specs/tournaments/results.md) together. The [test scenarios](../e2e/competition-scenarios.md) include specific scores and edge cases.

| Area | Observed gap | How to verify the change |
| --- | --- | --- |
| [Start and conclusion](../specs/tournaments/catalog.md) | Catalog status follows dates. Internal events lack a staff start action. | Public competition opens on the start date. Internal member access waits for Start now, including direct links. Keep staff preparation available. Conclude on final publication across all disciplines or elapsed end date, whichever comes first. Preserve dates and allow unfinished work. CAT-015/016 |
| Roster | Reimport skips known registrations without reporting changes or conflicts. | Report differences, preserve local overrides and keep late entrants out of earlier published rounds. TC-005–007/027 |
| Round publication | Effective rules and Arena details are stored. Corrections are still missing. | Preserve each published snapshot through corrections and retries. TC-005/008/009/024–026 |
| [Cards and interrupted matches](#cards-and-interrupted-matches) | The current outcomes cover normal results and absences. The per-color cap prevents cumulative deductions. Red cards do not yet decide the match. | Verify each sanction, withdrawal and disqualification separately under TC-033/034 and the event rules below. |
| Qualification-cut ties | V3 leaves qualification-cut ties unspecified. The current branch still generates qualification extra matches and does not compare net score difference or age. | For an equal-ranking group crossing fourth place, compare higher qualification net score difference, then first bloods derived from ordered match exchanges, then older age. Count first blood once per confirmed qualification match. No separate persisted first-blood column is needed. Staff settle equal or unavailable birth dates without an extra match. Keep existing seed order for athletes already inside the four qualifying places. MONO-018/019, MONO-AC-015/030/036, [issue #135](https://github.com/karlbruder/karlbruder_monorepo/issues/135) |
| Final and tag ties | The current branch has deciding-match continuation and manual remaining-tie decisions. Final-format gating and tag extra matches still need verification. Tag equality is currently preserved without generated extra matches. | Generate final tie-break matches only when the configured final format permits them, including round robin. Retain tag first-place extra matches. Keep their points separate and resolve remaining decisive group ties manually. Unlinked entrants remain untagged. MONO-018/019, MONO-AC-031/032/037 |
| Corrections | Confirmation locks the match and publication blocks sporting changes. | Reopen with a reason, retain the prior result, flag affected decisions, recalculate and require explicit republication. Test after final publication. TC-019/020, RES-010 |

### Repeat-free Swiss pairing

[TC-031](../specs/tournaments/competition.md#swiss-pairings-and-club-preferences) requires a tournament-wide switch, on by default. The [bracket settings](../backend/app/tournaments/models/tournament_bracket_settings.py) and [staff form](../frontend/src/features/tournament/components/staff-bracket-settings.tsx) lack it. The engine already supports an explicit single-draw exception.

- With the switch on, retain the warning and require an explicit decision if a repeat-free schedule cannot be established. Cancelling leaves the draw unchanged. Approving round four leaves the switch on and grants no permission for round five.
- With it off, allow repeats without approval and still minimize them in generated draws. Check [manual edits](../frontend/src/features/brackets/components/swiss-pairing-editor.tsx) and generation across two disciplines, including a settings change and reload. Preserve published draws and independent club preferences. TC-AC-028/035.

### Monomachia 2027 regulation v3

Reviewed [v3, dated 23 December](monomachia-2027/Regulamento%20do%20Torneio%20-%20Momomachia%202027%20(v3).pdf) against [v2, dated 16 December](monomachia-2027/Regulamento%20do%20Torneio%20-%20Momomachia%202027%20(v2).pdf) and source `bd8725b`. Page references below are to v3 unless stated otherwise. These changes concern Monomachia. Keep the platform defaults independent.

| Work | Finding | Verification |
| --- | --- | --- |
| Fix Swiss byes (pp. 7–8) | V2 p. 7 described a draw. The [engine](../backend/app/tournaments/services/swiss_pairing.py) discourages repeated byes, but the athlete’s ranking points are missing from bye selection. Opponent matching costs can decide a tied bye before the draw. | With an odd active field, prefer athletes without a prior bye, then the lowest ranking points among them. Draw lots among tied candidates. Test a lower scorer who already had a bye, a tied first round and a preferred candidate who prevents legal pairings. In the last case try another eligible athlete. A closed bye still awards one point without bonus. Check manual edits as well as generated draws. MONO-AC-035. |
| Check pairing configuration (pp. 6–7) | Blossom matching, first-round club preference before experience and later ranking proximity already exist. Club avoidance defaults off. The local Monomachia seed enables it. | Check the actual event setting before the draw. Test six of eight athletes from one club, later rounds ignoring club, and equal-cost draws using ranking position, first bloods and finally lots. Keep the known seven-round staff override separate from the entrant formula on p. 6. |
| Verify the organizer exception (pp. 6–7) | V3 prohibits qualification rematches. Organizers retain the [single-draw exception](#repeat-free-swiss-pairing) after a warning. | Verify MONO-AC-013 for qualification only. The final round robin on p. 8 may repeat qualification opponents. |
| Resolve the qualification-cut gap (pp. 6–9) | Page 8 advances four athletes. Page 9 defines extra matches for finals and tag awards, not a tied qualification cut. The former repository rule extending extra matches to qualification is superseded by the organizer direction. | Across fourth place only, compare net score difference, first bloods, then older age. Use actual confirmed qualification scores after yellow deductions, including negatives and retained interrupted scores. A bye or WO invents no margin. If age is equal or unavailable, staff choose without a match. Do not change existing final seed ordering or apply this hierarchy to final/tag awards. Keep birth dates private. |
| Update event material (pp. 19–20) | V2 p. 18 already specified weight and flex. V3 adds 140 cm overall and 105 cm blade maxima. The [event equipment section](../specs/tournaments/events/monomachia-2027.md#equipment) now lists the limits. Hosted content has not been verified. | Verify the current regulation download and equipment text on the event and registration screens. Include the 1,650 g maximum and unchanged flex test. Organizers inspect swords. No automatic measurement feature is needed. |
| Retain ordinary scoring (pp. 16, 23) | [Standings](../backend/app/tournaments/services/standings.py) already use actual net scores to decide the winner and floor each score at zero only for the bonus. [Regression cases](../backend/tests/tournaments/services/test_bracket_ranking_bonus.py) cover this. | Preserve 10 to −1 as played while computing the bonus from 10 to 0. A −1 to −2 win earns one point with zero bonus. Apply the same calculation to eligible interrupted wins below. |

Use the [test scenarios](../e2e/competition-scenarios.md) to verify the remaining work. Only the regulation changed version.

### Match operation feedback

These follow-ups reflect staff feedback reviewed against `0268a88`. See the [match editor](../frontend/src/features/brackets/components/match-detail.tsx) and [round controls](../frontend/src/features/brackets/components/competition-manage.tsx).

| Area | Requested change | How to verify |
| --- | --- | --- |
| No score | Briefly highlight **Sem pontuação** when staff record a scoreless exchange. Give visible feedback on every accepted press, including consecutive presses. | Each press adds exactly one valid exchange and leaves both scores unchanged. Restarting an exchange remains distinct and does not advance the count. |
| Match window | Enlarge the match window so staff can see both athletes, scores, exchange count, scoring controls, cards and confirmation together on the scoring workstation. | Try a full match with long names and an expanded history. Keep essential controls visible together on desktop and reachable without horizontal scrolling on smaller screens. |
| Scoring display | Today the controls lead with the target or control hit. Let staff display scoring options by point value or by hit type. Both views use the same exchange history and preserve the awarded points and any recorded hit type. | Switch views during a match and after reload. The score, exchange count and history stay unchanged. A three-point hit may be torso, head or control in Monomachia. Never infer the hit type from the value alone. TC-014–016, MONO-007. |
| Remove last exchange | Today staff must scroll to the history to remove an entry. Add **Remove last exchange** beside the scoring buttons so staff can immediately correct a mistaken tap or a revised call. Keep individual removal in the history. | Remove only the latest entry without scrolling. Recalculate the score, valid exchange count and first blood, then allow a replacement. Removing a restart leaves the valid count unchanged. The shortcut is unavailable with no entries or after confirmation. TC-016/017. |
| Finishing a match and generating the next round | Reduce the number of buttons and repeated steps. Make the next valid action clear as staff confirm the last result, close the round and generate the next draw. | Walk through the last two matches. Keep provisional saving available, require explicit result confirmation and prevent premature closure. Preserve draft review, publication and any required rematch authorization. TC-013/015/017. |
| Score verification | Investigate the reported concern about addition using saved match histories. No incorrect total has been established. | For an affected match, independently total each side’s exchanges using the published rules. Check scoreless exchanges, restarts and yellow deductions. Compare with the saved score, reloaded result and standings. Check red deductions separately against ranking points. Record the match ID, first divergence and expected versus actual values, or report any missing evidence. |

### Cards and interrupted matches

Start with the [match editor](../frontend/src/features/brackets/components/match-detail.tsx), [accepted outcomes and roster actions](../backend/app/tournaments/services/competition_actions.py) [scoring](../backend/app/tournaments/services/match_scoring.py) and [standings](../backend/app/tournaments/services/standings.py). Verify the [shared rules](../specs/tournaments/competition.md#penalties-and-interrupted-matches) through staff entry, reload and published results. The examples below use [Monomachia rules](../specs/tournaments/events/monomachia-2027.md#competition-rules).

- **Warnings and deductions.** Staff can currently enter one yellow and one red deduction per athlete per match. Record individual sanctions without a cumulative cap. An in-match red card ends that match. In Monomachia, each yellow card subtracts one to three match points. Three yellow cards at −3 each deduct nine points, taking a score of eight to −1. Red cards deduct ranking points. A verbal warning costs zero. Verify that deductions accumulate exactly once across saves and retries. Repeated cards never escalate automatically. MONO-010/011, TC-AC-032.
- **Card columns.** Add separate yellow, red and black columns to [qualification standings](../frontend/src/features/brackets/components/competition-ranking.tsx) and results. Show both the card count and total deduction for each athlete and color where points apply. For example, show three yellow cards and −9 match points, or two red cards in separate matches and −4 ranking points. A black card means disqualification. Preserve exclusion from ranked placements. Verify totals against the individual sanctions after reload. TC-033, RES-011, MONO-012.
- **Outside a match.** Staff need to apply a red card to the selected phase or a black card to the athlete without opening a match. Deduct two from closed qualification before the final and verify the match scores stay intact and the final starts at zero. A yellow deduction goes into the next match. MONO-033, MONO-AC-029.
- **Withdrawal or injury.** A pre-match absence cannot represent a mid-match withdrawal. Record the withdrawal separately from roster activity. Preserve earlier results. If neither can continue at 8–5, neither earns points. MONO-015, MONO-AC-028.
- **Black card.** Add the missing disqualification outcome. Organizers decide sanctions, including for match fixing. Preserve prior results, exclude the offender from further participation, standings and awards in the discipline, and record walkovers for published future matches. Apply the interrupted win rule below. MONO-012, MONO-AC-018.

**Adopted Monomachia rules, still missing in the application.** V3 pp. 17 and 23 distinguish withdrawal, match loss and disqualification. Update the [match outcomes](../backend/app/tournaments/competition_schemas.py), staff controls and [Portuguese and English instructions](../frontend/src/locales/competition.ts). Both translations currently say red cards do not decide the match.

- **Interrupted wins.** For withdrawal, red or black during a match, v3 gives the remaining athlete one point plus the normal bonus only when already leading. Keep the partial score, exchanges and reason. Test a remaining athlete ahead 7–4 (9/7 points), tied 4–4 (1 point) and behind 4–7 (1 point). Verify confirmation, reload, standings and results. Pre-match absence remains a separate no-bonus outcome. MONO-AC-033.
- **Red card.** The engine currently determines the winner by score and subtracts ranking points independently. Under v3 the offender loses even when leading and also loses up to three ranking points. Check that one point before a three-point deduction becomes −2. Do not apply the in-match loss to an unrelated match when a card is issued outside a fight. MONO-AC-029/034.

## Error messages and terminology

### Stable backend errors

The [shared handlers](../backend/app/api/exception_handlers.py) map exceptions to HTTP responses. The [competition router](../backend/app/tournaments/routers/bracket_competition.py) identifies rematch authorization by code but returns many other conflicts as English text. The [frontend mapping](../frontend/src/features/brackets/utils/competition-error-keys.ts) depends on exact sentences.

- Inventory the affected responses and consumers before changing a contract. Start with competition and Arena errors. Check other domains individually. Preserve status codes and distinguish rematch authorization from ordinary conflicts.
- Verify that changing the English explanation leaves the Portuguese and English messages correct. Test a known validation error, a stale edit, rematch authorization and an unknown response. Show a safe localized fallback without raw server details. See [competition feedback](../specs/tournaments/competition.md#feedback-and-exceptions) and [frontend guidance](../frontend/AGENTS.md#internationalization).

## Outdated wireframes

**The application wireframes and competition prototype are out of date. Do not use them as the default design, behavior or acceptance reference.** Use the owning requirements, current design guidance and the running application. Use a historical example only when explicitly selected for review. Decide later whether to refresh or retire these artifacts.

| Historical screens | Examples to revisit if retained |
| --- | --- |
| WF-01–04, 06, 08, 17 | Event entry, return after sign-in, competition visibility, pass upgrades, guardian requirements and withdrawal |
| WF-05, 10, 11, 13, 25, 26 | Additional proofs, subsidy decisions, seat confirmation, external refunds, notification failures, announcement composition and history, and totals |
| WF-12, 14, 20–22, 26 | Required end date, staff-only directory, deletion blockers, inline role saves and athlete search |
| COND-WF-01–04, 07 | Roster selection instead of separate attendance, flexible rounds, club preferences, rematches and verbal calls |
| COND-WF-05–09 | Exchange entry, individual cards without automatic escalation, interruption, overtime, tag ties, corrections, internal access and publication by discipline |

## Verification and later work

- Recheck [competition coverage](../e2e/competition-scenarios.md) and [concurrent requests](backend-concurrency-testing.md). Earlier test failures need reproduction. Source review alone establishes no passing journeys.
- Verify Monomachia capacity and offering classifications before roster import. Check hosted redirects, provider settings, access grants, deployment, CloudWatch masking with synthetic values (DEP-009), backups and recovery separately with the [operational guides](README.md). No live infrastructure was checked in this review.
- Multi-discipline selection and package administration screens are deferred. Manual tags for unlinked competitors can wait. Monomachia organizers will use registered competitors only.
- The shared registration form remains in use. A simpler Royalty Pass form and the integrated match clock (TC-032) can wait. Staff can time fights externally.
- [Jogo do Esgriminho](../specs/esgriminho.md) lacks its own backend switch and launcher across screens. Keep the 50-click trigger. Remove the date-based evasive behavior from the actual Arena control. Only the game mascot should dodge the pointer.
- [Deferred product questions](../specs/open-questions.md#deferred-questions) remain separate from agreed implementation work.
