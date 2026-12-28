# Implementation gaps

**Created**: 2026-12-22
**Last updated**: 2026-12-28

This register groups gaps by topic. It compares the reviewed source at `cc19729` with the [requirements](../specs/README.md). When you pick a gap, recheck the code and tests, then link an existing issue or create one for that work. Remove the entry once the fix is verified.

The [tournament model map](tournament-model.md) describes the updated branch foundations. The remaining gaps below include workflows that still need user interfaces.

## Contextual sidebar navigation

Reviewed working-tree source on 2026-12-27 against [KBUI-043–049](../specs/design/shared-ui-components.md#contextual-workspace-navigation).

| Area and evidence | Observed gap | How to verify the change |
| --- | --- | --- |
| Shared shell: [application layout](../frontend/src/app/routes/application-layout.tsx), [header](../frontend/src/components/application-header.tsx), [staff layout](../frontend/src/app/routes/staff/staff-layout.tsx) | Global and staff navigation are separate. No shared contextual shell exists. | One desktop sidebar and one mobile drawer share route-provided context and active states. KBUI-043/046/047. |
| Administration: [staff layout](../frontend/src/app/routes/staff/staff-layout.tsx) | Six guild-wide destinations use a horizontal row and a separate mobile list. | Reach each area from the sidebar or main-menu drawer. Preserve role visibility, direct URLs and guild-wide queue scope. KBUI-044/046. |
| Staff tournament: [detail route](../frontend/src/app/routes/staff/staff-tournament-detail-route.tsx), [router](../frontend/src/app/router.tsx) | Configuration, matches, athletes, communication and waitlist use scattered shortcuts without a shared tournament frame. Payment review opens the global queue. | Retain the tournament and current section across routes. Provide main-menu, catalog and public-page paths. Keep the payment queue clearly guild-wide. KBUI-044/047. |
| Public tournament: [overview](../frontend/src/features/brackets/components/tournament-overview.tsx), [competition view](../frontend/src/features/brackets/components/tournament-bracket.tsx), [registration route](../frontend/src/app/routes/tournament/registration-route.tsx) | Large overview buttons, competition back controls and registration have no shared contextual frame. | Keep one tournament context through overview, registration and permitted competition views. Check sign-in return, internal events, release restrictions and public/staff transitions. KBUI-045/047. |
| Mobile drawer: [header](../frontend/src/components/application-header.tsx), [staff layout](../frontend/src/app/routes/staff/staff-layout.tsx) | Separate menus handle expanded state and Escape, but lack unified context, modal focus containment and an inert background. | Check one trigger, context switching, close, Escape, backdrop, platform Back and focus restoration. Verify PT/EN, both themes, large text, short screens and reduced motion. KBUI-046/048. |
| Return context: [catalog hook](../frontend/src/features/tournament/hooks/use-tournament-catalog.ts), [competition view](../frontend/src/features/brackets/components/tournament-bracket.tsx), [match view](../frontend/src/features/brackets/components/tournament-match.tsx) | Catalog filters/page and selected round are local state. View/discipline use URLs. Match return uses history or a discipline-only fallback. Full restoration after remount or reload is unverified. | Check catalog return, section changes, match deep links and Back/Forward. Restore filters, page and phase/discipline/round. Retain form edits and focused match scoring. KBUI-049. |

## Registration and access

| Area | Observed gap | How to verify the change |
| --- | --- | --- |
| [Discipline entries](../specs/tournaments/capacity-and-waitlist.md) | Multi-discipline selection, package configuration, mixed outcome screens and per-discipline promotion have no screens. | Show each selection and its status, promote only the selected waiting entry from the screen and show one payment total. CAP-AC-012/013 |
| [Website](../specs/public-website/presentation-and-navigation.md) and [catalog](../specs/tournaments/catalog.md) | Website Register and Brackets links lead to the list. Event details lack a registration action and show competition menus early. Registration is not refused only because of capacity, but this path is unverified from the website. | Both links open the correct Monomachia edition. Stay on the website if identification fails or is ambiguous. Offer registration through sign-in while open, even when full. WEB-003, CAT-014–015 |
| [Account sessions](../specs/identity/authentication-and-access.md) | A failed remote sign-out leaves local access active. Sign-in drops the URL fragment of the return destination. | End local access on failure and explain the remote session risk. Keep the fragment after sign-in. |
| [Public diagnostics](../specs/platform/data-storage.md) | Successful health checks still return masked connection URLs. Tests expect them. | Only approved status and schema information is public on success. Keep deployment checks independent. DATA-008 |
| [Directory privacy](../specs/tournaments/consent-and-privacy.md) | The disclosure refers broadly to authorized users. | Explain staff-only directory access before submission. Distinguish public sporting activity from private registration status. PRIV-006 |
| [Consent](../specs/tournaments/consent-and-privacy.md) and [event conditions](../specs/tournaments/events/monomachia-2027.md) | Minor pass holders are asked for a guardian form. The minimum age check for competition entry and upgrades was not established. Participation and media disclosures are incomplete. | Require age 14 and signed guardian consent for minor competitors at entry or upgrade. A pass alone has neither restriction. Present the agreed conditions. Missing live coverage approval excludes the minor from live coverage only. Guild staff approve wording and handle privacy requests manually. |
| [Withdrawal](../specs/tournaments/registration.md) | Disabling application refunds blocks owner withdrawal. | Let the owner withdraw without creating a refund. Explain how to email the guild for Monomachia refund review. REG-013 |
| [Payment review](../specs/tournaments/payments-and-confirmation.md) | Initial approval has no subsidy prompt. Discounts come only from complimentary upgrades. | On an initial shortfall ask staff whether to grant the difference. Save only an explicit grant and count it once in later upgrades. PAY-018 |
| [Payment proofs](../specs/tournaments/payments-and-confirmation.md) | The screen excludes waitlisted athletes from adding proofs. Staff status follows the latest proof. Cancellation hides history and replaced proofs can look pending. | Add a proof from the screen while waitlisted. Keep verified payment distinct from additional review in lists, filters and details. Retain accurate history after replacement or cancellation. |
| [Financial summary](../specs/tournaments/registration-summary.md) | Totals have no initial grants and lack the external refund explanation. | Include initial grants. Check a verified zero payment with refunds disabled. Explain that external refunds leave totals unchanged. SUM-AC-009/010 |
| [Confirmation email](../specs/tournaments/communications.md) | Assigning a place from the waitlist misses the automatic confirmation. | Attempt one notice. Show staff any failure and retain the seat. |
| [Catalog](../specs/tournaments/catalog.md) and [administration](../specs/tournaments/administration.md) | End dates can be omitted. Public events can become internal. Deletion lacks explicit bracket and result checks. Athlete search lacks club and city. | Require both dates and accept a single full day. Reject public to internal changes. Test deletion with each blocker separately, including a cancelled registration, generated bracket or result. Search by club and city. ADM-002/015 |

## Competition

Use the [platform rules](../specs/tournaments/competition.md), [event exceptions](../specs/tournaments/events/monomachia-2027.md#competition-rules) and [results rules](../specs/tournaments/results.md) together. The [test scenarios](../e2e/bracket-scenarios.md) include specific scores and edge cases.

| Area | Observed gap | How to verify the change |
| --- | --- | --- |
| [Start and conclusion](../specs/tournaments/catalog.md) | Catalog status follows dates. Internal events lack a staff start action. | Public competition opens on the start date. Internal member access waits for Start now, including direct links. Keep staff preparation available. Conclude on final publication across all disciplines or elapsed end date, whichever comes first. Preserve dates and allow unfinished work. CAT-015/016 |
| Roster | Reimport skips known registrations without reporting changes or conflicts. | Report differences and preserve local overrides. TC-005–007 |
| Round publication | Nothing checks the frozen exchange limit, control points, Arena and judge details through corrections and publication retries. | Cover each through a correction and a retry. TC-025/026 |
| [Cards and interrupted matches](#cards-and-interrupted-matches) | A mid-match withdrawal uses the absence controls, which give no bonus even when the remaining athlete leads. | Record a withdrawal separately from a pre-match absence and keep the partial score. TC-033/034, MONO-015 |
| Qualification-cut tie coverage | The rules work for a two-athlete cut. A three-person cut and a later correction that changes the selected four have no test. | Add both cases. MONO-018/019, MONO-AC-015/036 |

### Repeat-free Swiss pairing

[TC-031](../specs/tournaments/competition.md#swiss-pairings-and-club-preferences) requires a tournament-wide switch, on by default. The [bracket settings](../backend/app/tournaments/configuration/models/tournament_bracket_settings.py) and [staff form](../frontend/src/features/tournament/components/staff-bracket-settings.tsx) lack it. The engine already supports an explicit single-draw exception.

- With the switch on, retain the warning and require an explicit decision if a repeat-free schedule cannot be established. Cancelling leaves the draw unchanged. Approving round four leaves the switch on and grants no permission for round five.
- With it off, allow repeats without approval and still minimize them in generated draws. Check [manual edits](../frontend/src/features/brackets/staff/components/swiss-pairing-editor.tsx) and generation across two disciplines, including a settings change and reload. Preserve published draws and independent club preferences. TC-AC-028/035.

### Monomachia 2027 regulation v3

Reviewed [v3, dated 23 December](monomachia-2027/Regulamento%20do%20Torneio%20-%20Momomachia%202027%20(v3).pdf) against [v2, dated 16 December](monomachia-2027/Regulamento%20do%20Torneio%20-%20Momomachia%202027%20(v2).pdf) and source `bd8725b`. Page references below are to v3 unless stated otherwise. These changes concern Monomachia. Keep the platform defaults independent.

| Work | Finding | Verification |
| --- | --- | --- |
| Fix Swiss byes (pp. 7–8) | Bye selection avoids repeats but ignores ranking points. Opponent matching costs can decide a tied bye before the draw. Manual edits do not check bye priority. | After preferring athletes without a bye, prefer the lowest ranking points and draw lots among ties. Test a tied first round and a preferred candidate who prevents legal pairings. MONO-AC-035. |
| Check pairing configuration (pp. 6–7) | The pairing rules exist. The equal-cost order has no dedicated test, and the real event setting is unchecked. | Check club avoidance on the actual event before the draw, and that staff set seven rounds. Test equal-cost draws using ranking position, first bloods and finally lots. |
| Verify the organizer exception (pp. 6–7) | The warning and single-draw authorization exist. No test covers the four-athlete case. | Test MONO-AC-013: four athletes who have all met get a warning before round four. |
| Update event material (pp. 19–20) | V2 p. 18 already specified weight and flex. V3 adds 140 cm overall and 105 cm blade maxima. The [event equipment section](../specs/tournaments/events/monomachia-2027.md#equipment) now lists the limits. Hosted content has not been verified. | Verify the current regulation download and equipment text on the event and registration screens. Include the 1,650 g maximum and unchanged flex test. Organizers inspect swords. No automatic measurement feature is needed. |

Use the [test scenarios](../e2e/bracket-scenarios.md) to verify the remaining work. Only the regulation changed version.

### Match operation feedback

These follow-ups reflect staff feedback reviewed against `0268a88`. Organizer clarification on 25 December requires separate Double, Afterblow, Inconclusive and Ringout buttons. Every recorded outcome consumes one exchange. This supersedes the earlier non-counting restart interpretation in the specifications. See the [match editor](../frontend/src/features/brackets/staff/components/match-detail.tsx) and [round controls](../frontend/src/features/brackets/staff/components/bracket-manage.tsx).

| Area | Requested change | How to verify |
| --- | --- | --- |
| No score | Staff get no highlight or feedback on a scoreless exchange beyond the log and counter. | Each press gives visible feedback, including consecutive presses. |
| Match window | A full-screen two-column layout exists. It has not been checked with a full match on the scoring workstation or a phone. | Try long names and an expanded history. Keep essential controls visible together on desktop and reachable without horizontal scrolling on smaller screens. |
| Scoring display | Today the controls lead with the target or control hit. Let staff display scoring options by point value or by hit type. Both views use the same exchange history and preserve the awarded points and any recorded hit type. | Switch views during a match and after reload. The score, exchange count and history stay unchanged. A three-point hit may be torso, head or control in Monomachia. Never infer the hit type from the value alone. TC-014–016, MONO-007. |
| Remove last exchange | Today staff must scroll to the history to remove an entry. Add **Remove last exchange** beside the scoring buttons so staff can immediately correct a mistaken tap or a revised call. Keep individual removal in the history. | Remove only the latest entry without scrolling. Recalculate the score, valid exchange count and first blood, then allow a replacement. Every removed exchange, including any zero-point outcome, reduces the count by one. The shortcut is unavailable with no entries or after confirmation. TC-016/017. |
| Finishing a match and generating the next round | Reduce the number of buttons and repeated steps. Make the next valid action clear as staff confirm the last result, close the round and generate the next draw. | Walk through the last two matches. Verify each exchange addition, applied edit and removal saves automatically. Require explicit result confirmation and prevent premature closure. Preserve draft review, publication and any required rematch authorization. TC-013/015/016/017. |
| Score verification | Investigate the reported concern about addition using saved match histories. No incorrect total has been established. | For an affected match, independently total each side’s exchanges using the published rules. Check each named zero-point outcome and yellow deductions. Compare with the saved score, reloaded result and standings. Check red deductions separately against ranking points. Record the match ID, first divergence and expected versus actual values, or report any missing evidence. |

### Match clock

- The clock has no pause, resume or automatic confirmation. Judges' pauses are not recorded, so the duration includes them.
- Entry times come from the staff device that pressed each control. The app does not check them for plausibility or sync clocks between devices.
- Audience timing refreshes with the 10 second public refresh. It does not update in real time.

### Cards and interrupted matches

Start with the [match editor](../frontend/src/features/brackets/staff/components/match-detail.tsx), [accepted outcomes](../backend/app/tournaments/brackets/services/matches/changes.py), [roster changes](../backend/app/tournaments/brackets/services/roster/changes.py), [scoring](../backend/app/tournaments/brackets/services/matches/scoring.py), and [standings](../backend/app/tournaments/brackets/services/standings.py). Verify the [shared rules](../specs/tournaments/competition.md#penalties-and-interrupted-matches) through staff entry, reload and published results. The examples below use [Monomachia rules](../specs/tournaments/events/monomachia-2027.md#competition-rules).

- **Withdrawal or injury.** A pre-match absence cannot represent a mid-match withdrawal. Record the withdrawal separately and keep the recorded score. MONO-015, MONO-AC-028.

- **Interrupted wins.** Backend tests cover the 7–4, 4–4 and 4–7 cases for a red card only. Black card cases and browser coverage are missing. MONO-AC-033.

## Error messages and terminology

### Stable backend errors

The [shared handlers](../backend/app/api/exception_handlers.py) map exceptions to HTTP responses. The [bracket router](../backend/app/tournaments/routers/brackets/staff.py) identifies rematch authorization by code but returns many other conflicts as English text. The [frontend mapping](../frontend/src/features/brackets/utils/bracket-error-keys.ts) depends on exact sentences.

- Inventory the affected responses and consumers before changing a contract. Start with bracket and Arena errors. Check other domains individually. Preserve status codes.
- Verify that changing the English explanation leaves the Portuguese and English messages correct. Test a known validation error and a stale edit. See [competition feedback](../specs/tournaments/competition.md#feedback-and-exceptions) and [frontend guidance](../frontend/AGENTS.md#internationalization).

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

- Recheck [bracket coverage](../e2e/bracket-scenarios.md) and [concurrent requests](backend-concurrency-testing.md). Earlier test failures need reproduction. Source review alone establishes no passing journeys.
- Verify Monomachia capacity and offering classifications before roster import. Check hosted redirects, provider settings, access grants, deployment, CloudWatch masking with synthetic values (DEP-009), backups and recovery separately with the [operational guides](README.md). No data protection policy for masking was found in `infra/`. No live infrastructure was checked in this review.
- Multi-discipline selection and package administration screens are deferred. Manual tags for unlinked competitors can wait. Monomachia organizers will use registered competitors only.
- The shared registration form remains in use. A simpler Royalty Pass form can wait.
- [Jogo do Esgriminho](../specs/esgriminho.md) lacks its own backend switch and launcher across screens. Keep the 50-click trigger. Remove the date-based evasive behavior from the actual Arena control. Only the game mascot should dodge the pointer.
- [Deferred product questions](../specs/open-questions.md#deferred-questions) remain separate from agreed implementation work.
