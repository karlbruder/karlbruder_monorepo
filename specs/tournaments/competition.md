# Tournament competition

**Created**: 2026-11-19
**Last updated**: 2027-01-01

## Goal

Let guild staff prepare and conduct a tournament, record each exchange during a match, and follow the consequences through standings, qualification and final publication. Players and spectators follow the same sporting information through a read-only presentation within the event's access boundary.

## Scope and boundaries

Each tournament can use its own format and sporting policies.

This specification owns roster preparation, Arena assignments, rounds and match scoring and the effects of corrections. [Results](results.md) owns consultation, provisional information, publication and the permitted audience. Event specifications own scoring, discipline, pairing and ranking policies. [Privacy](consent-and-privacy.md) owns personal data, acceptance, coverage disclosures and youth safeguards.

Organizer and match staff describe duties. Any guild admin can perform either duty.

## Vocabulary

| Concept | Meaning |
| --- | --- |
| Tournament / torneio | The event that hosts one or more disciplines. A tournament is a kind of competition. |
| Bracket / chave | All phases for one discipline, including qualification, finals and any tie-breaks. See the [tournament hierarchy](../../docs/tournament-model.md#tournament-hierarchy). |
| Phase / fase | A stage within a bracket, such as qualification or finals. |
| Round / rodada | A numbered group of matches and any bye within a phase. |
| Match / luta | A contest between two competitors in a round. |
| Exchange / assalto | An action recorded within a match. Every recorded exchange counts toward the limit, including zero-point outcomes. |
| Arena | A numbered competition area with an optional name. Use **Arena** in product copy |
| Check-in | Staff verify attendance while preparing the competition roster |
| Bye | A round allocation without an opponent, governed by the event's ranking policy. It is not a fictional match |
| Organizer / match staff | Functions performed using existing guild staff (admin) access |
| Player / spectator | A person consulting the permitted sporting view, without administrative permissions |

## Rules

### Preparation and participation

- **TC-001:** Conduct each tournament in its own context. Participants, phases, results and Arenas from another event must not enter its competition. Formats are reusable capabilities rather than a separate Monomachia system.
- **TC-002:** Guild staff (admins) can configure and operate all tournaments under AUTH-008 and ADM-001. The organizer prepares the event and match staff conduct matches. Assigning a match or Arena organizes work and must not require a grant or prevent another admin from operating it.
- **TC-003:** Apply RES-003/004 and PRIV-004/006/010 to all competition views. Shared sporting information does not authorize private registration data. Existing disclosure and youth requirements remain applicable before real publication.
- **TC-004:** Maintain a participant's identity and sporting history within the tournament. Display names are not unique identifiers. Withdrawal or disqualification preserves history. A later explicit link to an existing registration preserves the participant's results and must expose conflicting links rather than merge by name.
- **TC-005:** For registration import, offer only registrations from the selected tournament with a confirmed place in the selected discipline and a current offering that consumes competitor capacity under [CAP-011](capacity-and-waitlist.md#rules). Recheck all three conditions at import, even when staff explicitly select an offering. Preparing or refreshing participants from eligible registrations must not duplicate the same source registration, delete absent entries or erase results. Show created, updated, unchanged and conflicting entries. Cancellations require an explicit participation change. Local display-name overrides must be explicit and must not be silently overwritten. Staff may add competitors after sporting rounds exist. New entries must not enter already published rounds automatically. A competitor who has not appeared in a published round stays off the public roster. Tournament edits lock when all disciplines have completed brackets under [CAT-008](catalog.md#rules). Removing a discipline, or clearing bracket settings, is rejected once that discipline already has a bracket.
- **TC-006:** Staff may conduct a real tournament entirely with manual or external CSV participants, without platform accounts or registrations. Combine those sources with eligible registrations from the same tournament. Preserve separate athletes with identical names and clubs. Validate a complete batch before any writes. CSV accepts UTF-8, comma or semicolon separators, optional name/club header, and optional integer practice years from 0 to 100. Blank experience means unknown. A CSV row does not identify an existing athlete by name. Registration reimport deduplicates by source identity within the bracket. Competitors share their registration’s tags across disciplines. Unlinked manual and CSV competitors have no tags. Manual tag assignment to external competitors is deferred. Manual and batch entries may include an identity document to identify the athlete. It is optional and only staff can submit it.
- **TC-007:** Staff check attendance by building the active roster for round one from eligible registrations, CSV entries or manual additions. Registration confirmation alone does not put someone in a match. Roster selection never changes registration status or waives [guardian and identity checks](consent-and-privacy.md#rules). A separate attendance mark is deferred.
- **TC-035:** The tournament configuration and bracket API use `disciplines` for discipline collections and `discipline` for each discipline slug. The staff registration import filter uses the `discipline` query parameter. Reject the old `modality` filter rather than returning an unfiltered roster. Bracket list links use `discipline` to select the discipline. Match detail links identify the match by ID without query parameters. The application resolves its discipline and phase from the match. Returning from a match preserves the previous bracket selection when available.
- **TC-036:** The staff API addresses each competition change to the resource it changes. Rounds, matches, competitors, tie-breaks and penalties use their own IDs within the tournament. Each operation accepts only its own fields. Every change sends the bracket revision, and a stale revision is rejected. A missing resource, or one from another tournament, is not found.

### Arenas, organization and calls

- **TC-008:** Staff can configure up to 60 numbered Arenas in order, with an optional name, judge and club for each. Naming a judge grants no permissions. Only staff may read the configuration. Staff can prepare an event without Arenas. Explain that assigning matches to Arenas requires at least one.
- **TC-009:** For each round, including finals and tie-breaks, staff choose at least one Arena when Arenas are configured. Otherwise matches may remain unassigned. Divide matches as evenly as possible. Loads may differ by at most one. A bye uses no Arena. Preserve relative match order within each queue. Recalculate assignments after draft pairing edits using the selected Arenas. Keep the published Arena and judge details unchanged. Public schedules show Arena numbers. Judge settings and conflict diagnostics are staff-only.
- **TC-010:** Group available matches by Arena and identify both athletes. Staff can open and operate any available match in a published round, regardless of display order. Organizers call athletes verbally. No call acknowledgment, timeout or automatic walkover (WO) is required.
- **TC-011:** Staff can set a positive whole number of Swiss rounds. For a positive finite capacity N, the default is ⌈log₂ N⌉ rounds based on the discipline’s configured capacity at the start of qualification, regardless of turnout. For unlimited capacity, require staff to enter the target before generating round one. Later withdrawals do not change the target. Between closed rounds, before tie-breaks or finals, staff can set a new target above the number already generated. Staff can explicitly end qualification early after closing a round. Preserve the original target and results. Early completion allows the ordinary qualification and final process without publishing results. Finals use the same competitors with separate standings.
- **TC-012:** A participant cannot face themself, an entry in another phase, or simultaneously receive a bye and a match in the same round. Staff review pairings and byes before publication. Manual edits follow the same sporting constraints and retain the reason/history. Once a match starts, ordinary editing must not replace its athletes.
- **TC-013:** Publishing a round releases its schedule within the event's permitted audience. Draft pairings remain staff preparation. Completing a round requires all its match results to be official and any byes to be confirmed. Publication of later rounds and confirmation of qualifiers follow the event's dependency rules.

### Match and exchange operation

- **TC-014:** Staff configure match duration and points for limb, torso, head and control hits by discipline. Defaults are 180 seconds, seven valid exchanges and three points for a control hit. Staff can change the exchange limit for a discipline and override it for a phase. Use the phase override when present, otherwise the discipline limit. Show the effective settings before publication and retain them for each published round, including tie-breaks.
- **TC-015:** Staff enter exchanges in order. Each addition, applied edit and removal saves automatically as a provisional score. Staff separately confirm a completed match. Each entry records the outcome, the scoring athlete, if any, and the time staff entered it. The time is set when staff press the entry control, before any save or confirmation request. Staff may correct an entry's time as an offset in seconds from the start, which may be negative. Times do not need to follow the exchange order, and they may fall before the start or beyond the published duration. Staff may edit the scoring athlete, target and time in an exchange dialog before confirmation. Points follow the published value for the selected target. Applying a dialog edit updates the score and log and immediately saves the change to the server. A single match log combines exchanges and cards with shared column headers and matching edit and remove actions. Penalty rows use Penalty in English or Penalidade in Portuguese in the entry column. Place the colored card swatch beside its label in the action column. Order display rows by recorded time, placing unknown times last. Keep original exchange numbers and scoring order when displaying or editing rows. The log stays within the right-hand scroll area without overlapping content. Staff may remove entries before confirmation. No separate approval of individual entries is required.
- **TC-016:** Show the score and valid exchange count as staff edit. Display an em dash instead of a scoring athlete when an exchange has none, including in the edit dialog. Automatically save each exchange addition, applied edit and removal to the server. Cards also save directly. Do not require or display a separate provisional-save action. Disable conflicting actions while a request is pending. Preserve a failed change locally with an explicit retry, and never present it as saved. Before confirming the match, staff can remove mistakes and enter replacements. Recalculate the score, count and first blood from the remaining entries. Provide separate Double, Afterblow, Inconclusive and Ringout buttons. Each records a zero-point exchange with no scoring athlete and counts once toward the exchange limit. The same count applies to previously recorded scoreless or inconclusive entries. There is no separate non-counting exchange restart. Deductions cannot create a scoring attack or first blood.
- **TC-017:** Staff can confirm a started match at any time. The confirmation button remains available before the time and exchange limits. Ask for an extra early-finish confirmation only while both the displayed clock has time remaining and the published exchange limit has not been reached. At either limit, the button confirms directly without another prompt. Use the published limit, which defaults to seven exchanges. Stop at the first limit reached unless the event requires a tied deciding match to continue beyond the time or exchange limit. In that case keep the same score and exchange history and require a decisive outcome before normal confirmation. Card times are recorded and do not change this rule, so a later yellow card does not invalidate exchanges already fought in a continued match. Exceptional outcomes require an explicit decision under event rules. Retain the explicit result-confirmation action. Lock the confirmed score against ordinary edits. Repeated confirmation cannot duplicate ranking credit. There is no expiry checkbox or stored expiry flag. Keep the confirmed state and finish timestamp.
- **TC-018:** Only a successful save shares provisional exchanges and scores with the permitted audience. Unsaved edits remain private. Only confirmed results, confirmed byes and applicable disciplinary adjustments count toward official standings. A shared exchange or card carries its entry time. Penalty reason is never shared.
- **TC-019:** Staff can correct current sporting records, including confirmed scores and penalties. This is separate from editing an unconfirmed score. An action that occurred within fight time can be completed during review without awarding extra fight time. Reopening retains the same match. This does not require an immutable correction log. Reopening and reconfirming keep the match's start and first finish. Correcting an exchange or any penalty on a confirmed match requires reopening it first. Staff can restart an unconfirmed match while its round is open. Restart clears that match's exchanges, cards, score, outcome and both timestamps, and it leaves other matches and outside-match cards unchanged. A confirmed match must be reopened first. Restart never reopens a match on its own.
- **TC-020:** Recalculate standings from the current matches, byes and penalties after a correction. Do not silently replace published or started later-phase matches. If a later phase no longer matches the current ranking, staff invalidate that later phase and generate it again. A previously published podium stays unpublished until staff publish it again. Removing a black card does not undo a confirmed walkover. Staff reopen the match to correct that decision. Reopening returns the walkover to an ordinary outcome when its black card no longer exists. Correcting a closed earlier round never regenerates later Swiss pairings on its own. Staff keep the pairings already made, and any change to them is a separate decision.

### Penalties and interrupted matches

- **TC-033:** The warning card uses the color identifier `white` in storage and the API. User-facing labels, tooltips, accessible names and match logs call it Warning in English and Aviso in Portuguese. Render its card control and log swatch with an opaque white fill in both themes. Keep the warning symbol and visible Warning or Aviso label on the issue control, with dark text for contrast. Center the warning symbol inside the white card swatch in the match log. Use the same enlarged swatch size for every card color. Staff record each card as a separate penalty for the affected athlete. Staff can add or delete a penalty. On a confirmed match, adding, editing or deleting a match penalty requires reopening the match first. Staff can edit the optional penalty reason on any penalty and the deduction on a yellow or red card. Correct the athlete, card color, match or phase by deleting the penalty and recording a new one. A white or black card has no deduction. A reason-only edit does not change scores, outcomes or publication. Each yellow or red occurrence deducts an integer from 1 to 3. All four cards share one compact row treatment: a colored swatch followed by action buttons. Warning and black cards use Warning and Disqualify actions. Yellow and red cards use −1, −2 and −3 buttons, without extra visible color or deduction labels. Issuing and editing reuse the same control. When issuing, pressing an amount records that card directly, retaining existing red-card confirmation. In the edit dialog, pressing an amount only selects the replacement total until Save is pressed. Start editing with the current deduction selected. Issuing and editing share consistent hover, focus and selected treatments with card-colored button borders. Distinguish the selected deduction with its border and inset treatment, without a checkmark. Black swatches have a thin steel-gray border for separation from dark surfaces. The edit action is Save in English or Salvar in Portuguese, accompanied by a save icon. Yellow deductions accumulate on the match score. Red deductions apply to the relevant phase ranking. Apply each current deduction once. Where the event permits a ranking penalty outside a match, staff apply it directly to the relevant phase. Match cards can only be recorded once the round is published. A white card records a warning with no sporting effect and does not change publication or staff tie decisions. Each penalty keeps the time it was issued, inside or outside a match. Staff do not need to enter it, the server uses the current time when none is sent, and it does not have to fall within the match bounds. Staff can correct the time of any card on a match that is not confirmed. For an outside-match card it is an absolute date and time. An update cannot clear the time. A match card needs a started match or recorded exchanges, so a reopened absence needs a restart first. Editing draft pairings never removes a black card.
- **TC-034:** Distinguish pre-match absence, withdrawal or inability to continue, a match loss imposed by a sanction, and disqualification. Retain the partial score and exchange history when a match ends early. Apply the event’s ranking and participation rules to the recorded outcome. Marking an athlete inactive alone does not decide a match. A black card in one discipline does not disqualify the athlete from another.

### Shared view and consistency

- **TC-021:** Staff and authorized spectators see the same saved athletes, Arena, exchanges, score and match status. Only staff can edit. Automatically saving a provisional score requires no separate publication action. [Final publication](results.md#confirmed-direction) remains separate.
- **TC-022:** Retrying a save must not duplicate exchanges, penalties, result confirmations or imports. Repeated configuration changes or starts with identical input return the same accepted outcome. Reject conflicting retries. Show staff when a concurrent change requires refresh. Never present pending or failed work as accepted.
- **TC-023:** Confirm qualifiers only from completed, eligible results and resolved relevant ties. Block affected progression while a sporting exception remains unresolved. Staff explicitly publish each discipline’s results after settling its phases and podium. The [catalog status](catalog.md#rules) does not determine whether matches are finished.
- **TC-024:** Keep the settings and policy version used by every published round identifiable through operation, confirmation, review and correction. Do not silently reconstruct unknown historical values.
- **TC-025:** Each tournament uses supported event policies and configurable parameters. Settings remain editable. Publication freezes applicable values for the published round. Later edits may apply to unpublished rounds. Show staff the values before publication. If staff change settings during publication, the round must use one consistent set of values for display, validation, scoring and corrections. Retrying publication preserves those values.
- **TC-026:** The first publication of each qualification, final or tie-break round fixes its exchange limit, duration, scoring, Arena selection and judge configuration. Generating a draft does not freeze settings.

### Swiss pairings and club preferences

- **TC-027:** Each discipline’s capacity limits active competitors across registration imports, manual entries and CSV files combined. Staff choose who attended. Reactivation requires room. Inactive competitors retain their history. Unlimited capacity imposes no fixed roster ceiling.
- **TC-028:** Staff can independently switch on or off two tournament preferences, avoiding opponents from the same club and avoiding assignments to a judge from either athlete’s club. Both start disabled. Staff can change either during competition. Apply changes to subsequent pairing or Arena calculations. Never silently change published rounds.
- **TC-029:** When opponent club avoidance is enabled, minimize same-club matches in round one before comparing experience. Allow unavoidable same-club matches without an exception. When disabled, ignore club affiliation. From round two onward, use standings regardless of club or preference.
- **TC-030:** When judge-club avoidance is enabled, prefer balanced assignments with fewer conflicting matches, then fewer conflicting athletes. Resolve equivalent allocations consistently. Use the same club comparisons for both preferences, including known aliases, accent differences and close spelling variants. Flag unknown judge or athlete affiliations as unverified. Disabling this preference removes club affiliation from Arena assignment. Neither setting changes results or standings.
- **TC-031:** Repeat-free Swiss pairing is a tournament-wide setting, enabled by default and independent of both club preferences. Staff can change it during competition for subsequent draws. Published rounds stay unchanged.
  - **On.** Seek a repeat-free schedule for the remaining qualification rounds. If the application cannot establish one, warn staff and pause. Staff may cancel or explicitly authorize rematches for this draw only. Identify who authorized the exception. Keep the setting on.
  - **Off.** Permit rematches without a separate approval.
  - In either mode, minimize repeats in generated draws whenever they are allowed. Apply the same permission rules to manual edits.

## Competition workflow

### Operational journeys

1. **Organizer:** configure Arenas and phases, prepare the active roster, review pairings/byes, publish the round and inspect Arena queues. Confirm phase completion, qualifiers and final publication.
2. **Match staff:** choose any available match. Record exchanges, which save automatically, then confirm the result and review its effect on standings.
3. **Player:** open the selected event's permitted schedule, their match, its individual exchanges and provisional score, and the phase ranking. Confirmed and published results remain distinguishable. Being a competitor does not grant access to an internal event outside the membership boundary.
4. **Spectator:** consult the same sporting match view in read-only mode and follow new accepted records, standings and published outcomes. A guest can follow released non-internal information. A guild member or admin can follow an internal event within RES-004. Unavailable and restricted states do not expose private data.

### Preparation, phase and round transitions

Only staff can make these changes. A later phase that no longer matches the current ranking stays in place until staff invalidate it and generate it again.

| Object / current state | Action and precondition | Result and effect | Audience / failure |
| --- | --- | --- | --- |
| Tournament draft | Configure participants, Arenas, phases and adopted rules | Preparation can proceed toward ready | Staff. Missing required preparation remains visible |
| Participant list | Staff select competitors for round one | Active roster ready for pairing | Staff. Registration status and results stay separate |
| Unallocated ordered matches | Allocate with at least one configured Arena | Balanced assignments for selected Arenas | Draft is staff-only. Without configured Arenas, matches may remain unassigned |
| Phase draft | Review its configured format and entries | Phase ready | Staff. Cross-event or duplicate conflicting entries cannot create valid matches |
| Round draft | Review pairings, bye and Arena allocation, then publish | Round published and schedule released | Eligible audience. Invalid pairs or an unmet preceding-round dependency block publication |
| Published round / ready phase | Open any available match | Staff can record exchanges | Saved scores remain provisional until confirmed |
| Running round | Confirm all results and byes | Round completed and next-round dependencies satisfied | Official standings update. Incomplete results keep the round open |
| Running qualification phase | Complete required rounds and resolve relevant ties | Phase completed and qualifiers confirmable | Unresolved cut ties or ineligible athletes cannot be silently advanced |
| Final preparation | Confirm qualifiers and final entries | Final ready with its own standings policy | Relevant inherited cards remain effective under event rules |
| All required phases of a discipline settled | Confirm podium and publish final results | Discipline complete | Publication of the last discipline concludes the tournament under CAT-016 |
| Tournament draft, ready or running | Staff cancel the event | Tournament cancelled, history retained | Cancellation does not create fictional match wins or alter registration/refund policy |

### Match scoring

| Staff action | Outcome |
| --- | --- |
| Open a match and enter exchanges | Each entry saves automatically. Pending and failed changes are clearly identified. Closing with unsaved changes prompts staff before discarding them. |
| Automatically save an exchange or card | Spectators see the accepted score and log. Standings stay unchanged until confirmation, except applicable disciplinary adjustments. |
| Confirm the result | The outcome becomes official and contributes to standings once. |
| Reopen an official result for correction | Follow TC-019 and TC-020. Recalculate standings. Keep later-phase matches until staff invalidate them. |
| Cancel a match before an official result | Retain history without awarding a win, draw or ranking points. |

### Match clock

- **TC-032:** Staff start a match explicitly. Starting records the server time once, and a repeated start keeps the original time. Before a start, staff cannot record exchanges, cards or a normal result. Absences and walkovers can still be confirmed without a start. After a confirmed absence is reopened, staff cannot start or score the match until they restart it. The staff clock counts down from the published round duration minus the time elapsed since the start. It keeps counting below zero. Reaching zero does not automatically confirm or finish the match. Staff can add ten seconds, thirty seconds or one minute to the local display. Local additions affect the displayed clock and the early-finish prompt. They do not change recorded times or sporting rules, and reloading discards them. The first explicit result confirmation records the finish. Clock expiry, cards and automatic exchange saves do not. Reloading rebuilds the running or frozen display from the saved times. The clock has no pause, resume or automatic confirmation.

### Arena allocation example

With eight matches and three selected Arenas, assign three matches to each of two Arenas and two to the third. If a different balanced assignment avoids a judge’s club conflict, prefer it when judge-club avoidance is enabled. With one Arena, every match belongs to it. More Arenas than matches leave some queues empty. A bye never occupies an Arena.

### Roster updates

Use the existing tournament as context. Manual entries, external CSV and eligible registrations are supported participant sources. Keep proofs, contact details and safety notes out of pairings. A refresh uses source identity, preserves history and reports conflicts. A manual participant can be explicitly linked without losing results. Withdrawal is explicit and never inferred from a missing refresh entry.

## Acceptance criteria

- **TC-AC-001:** Given two tournaments, when staff prepare or operate one, then its participants, Arenas, rounds and results remain separate from the other.
- **TC-AC-002:** Given two guild admins, when either operates an event or another admin's current match, then no event-specific or match-specific grant is required. A non-admin cannot mutate the competition.
- **TC-AC-003:** With ten confirmed competitors and eight selected for round one, only the eight selected athletes enter the draw. No separate check-in action is needed. The other two registrations stay confirmed.
- **TC-AC-004:** Staff can configure and save two Arenas. Reopening the settings shows both numbers, any names, judges and clubs. Controls stay in place and work with mouse, keyboard and touch.
- **TC-AC-005:** Eight matches across three selected Arenas produce loads of 3, 3 and 2. With judge-club avoidance enabled, prefer the balanced assignment with fewest conflicting matches. Identify unavoidable conflicts for staff. Later changes leave published assignments intact.
- **TC-AC-006:** Given one Arena or more Arenas than matches, when allocating, then all matches are assigned once, without random draws or fictional extra matches.
- **TC-AC-007:** With two available matches in the same Arena, staff can open and score the second before the first without recording an athlete call or a WO.
- **TC-AC-008:** Given a participant already in a round, when pairings are reviewed, then self-pairing, a different phase's opponent, or a simultaneous bye and match cannot be published as valid.
- **TC-AC-009:** Staff start a match at 10:00:00. A point pressed at 10:00:12 saves immediately and keeps that entry time across a failed request and retry. After a reload it shows 12 seconds. Correcting it to 15 seconds saves 15 seconds for that entry only. Reloading never resets the clock.
- **TC-AC-010:** Enter two scoring exchanges and one inconclusive exchange. Remove a scoring mistake. Every addition and removal saves automatically. The saved list contains two entries, counts two valid exchanges and credits first blood to the remaining scorer.
- **TC-AC-011:** With time remaining and fewer than the published exchange limit, confirming a started fight asks staff whether to finish early. Cancelling leaves it unconfirmed. Accepting confirms it. At clock expiry or the exchange limit, confirmation proceeds without a second prompt. Exchanges already save automatically. Confirmed results remain locked until reopened.
- **TC-AC-012:** A spectator sees automatically saved exchanges and their provisional score. Unsaved changes and staff controls remain hidden.
- **TC-AC-013:** Given pending, failed, retried or stale edits, when recording an exchange, then the view does not announce false acceptance, duplicate an effect or silently overwrite a concurrent accepted change.
- **TC-AC-014:** Given an official match, when staff reopen and correct it, then the affected ranking and discipline are recalculated from the current records.
- **TC-AC-015:** Given a correction that changes qualifiers or a podium, then existing later-phase matches stay in place until staff invalidate them. Publication of a mismatched final is refused. Confirming the correction alone does not republish the podium.
- **TC-AC-016:** Given a round or phase with incomplete official results or a required unresolved tie, when attempting to complete or confirm qualifiers, then the unresolved prerequisite is identified rather than inventing an outcome.
- **TC-AC-017:** A repeated registration import creates no duplicate. Manual and CSV entries need no application account. Preserve distinct namesakes and sporting history.
- **TC-AC-018:** Adding a minor to the roster does not waive the signed form and in-person checks or expose private documents.
- **TC-AC-019:** Given a participant refresh after phase start, when a new source entry appears or an earlier one is absent, then no published pairing is silently changed and no existing result or participant is deleted by omission.
- **TC-AC-020:** Staff can prepare a roster, select available matches out of order, record exchanges, confirm results and follow standings through qualification, finals and publication. Spectators have read-only access to released information.
- **TC-AC-021:** Publishing a round freezes its scoring, duration and supported policy parameters. Later settings edits affect unpublished rounds only. Retries and corrections preserve the original settings.
- **TC-AC-022:** Published rounds retain their applicable settings after later configuration edits. Unpublished rounds can use new values. Confirmation and corrections use the published values. Later changes to club preferences leave published pairings and assignments intact.
- **TC-AC-023:** Given multiple configured Arenas, qualification generation initially selects all Arenas and final generation initially selects one. Staff may change either selection. When staff select a nonconsecutive subset for a round, final or tie-break, only those Arenas receive matches and their judge snapshots are retained. Reject empty, duplicate or unconfigured selections.
- **TC-AC-024:** A confirmed capacity-exempt registration is absent from the selection list and cannot be imported by submitting its identifier directly. After a successful upgrade to a competitor offering, the confirmed registration becomes selectable. A competitor confirmed in longsword and waitlisted in sabre is selectable only in longsword. Cancelled registrations remain excluded.
- **TC-AC-025:** A tournament configured for 100 competitors accepts a roster of 100, including a single valid CSV import. Reject a batch exceeding the remaining places without adding anyone from it.
- **TC-AC-026:** With six athletes from one club and two from another, enabled club avoidance yields two cross-club matches and two unavoidable same-club matches. The round can proceed. In round two, changing only the athletes’ clubs does not change their pairing priority.
- **TC-AC-027:** Both preferences start disabled. Enable both, then verify that switching off judge-club avoidance between rounds leaves opponent selection unchanged. Switching off opponent club avoidance leaves the judge preference unchanged. Published matches and assignments stay intact.
- **TC-AC-028:** Four athletes have all faced one another after three Swiss rounds. With repeat-free pairing on, requesting round four warns staff. Cancelling leaves the draw unchanged. Approval permits only round four. Round five requires a fresh decision.
- **TC-AC-029:** At capacity 100, the default is seven Swiss rounds even with only 30 active competitors. At capacity 60 it is six. An explicit target of five takes precedence in either tournament. With unlimited capacity, round one cannot be generated until staff enter a target.

- **TC-AC-030:** A discipline with no override uses seven valid exchanges. Set an earlier phase to five and leave the final at seven. In an ordinary match, a sixth valid exchange is rejected in that earlier phase and accepted in the final. Later edits leave published limits intact.

- **TC-AC-031:** Set control hits to two points in one discipline and leave another at three. The same control hit adds two points in the first and three in the second. Changing the setting after publication leaves both published rounds unchanged.

- **TC-AC-032:** Two penalties of the same kind appear as separate decisions. Saving the match again leaves both deductions applied exactly once.
- **TC-AC-033:** An interrupted match keeps its last score and exchanges. Staff and permitted viewers can distinguish its sporting outcome from a match that never started.
- **TC-AC-034:** With 60 places and 55 confirmed registrations, selecting 40 athletes permits 20 manual additions. Selecting all 55 permits five. Neither choice changes registration status.
- **TC-AC-035:** A new tournament starts with repeat-free pairing on and both club preferences off. Turn repeat-free pairing off and reload. Staff can generate or edit draws across disciplines without rematch approval. A generated draw avoids repeats when possible and otherwise minimizes them. Re-enable the setting and verify published rounds and club preferences stay unchanged.
- **TC-AC-036:** Configure two disciplines with `disciplines` and `discipline` and read them back. Filter registration import by one `discipline` and confirm that a `modality` filter is rejected. Open a match link without query parameters and verify that its discipline and phase are resolved from the match ID.

## Feedback and exceptions

Explain bracket errors in the selected language, Portuguese or English. Distinguish a request for rematch permission from other conflicts. Show a safe fallback for unfamiliar errors. Leave exceptional outcomes pending under MONO-022 until staff resolve them.

External correction notifications remain deferred under [RES-Q4](results.md#deferred-questions).

## Related specifications

[Product](../product.md), [vocabulary](../taxonomy.md#application-vocabulary), [identity](../identity/authentication-and-access.md), [registration](registration.md), [administration](administration.md), [results](results.md), [privacy](consent-and-privacy.md), [Monomachia](events/monomachia-2027.md#competition-rules).
