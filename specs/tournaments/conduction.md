# Tournament conduction

**Created**: 2026-11-19
**Last updated**: 2026-12-22

## Goal

Let guild staff prepare and conduct a tournament, record each exchange during a match, and follow the consequences through standings, qualification and final publication. Players and spectators follow the same sporting information through a read-only presentation within the event's access boundary.

## Scope and boundaries

TournamentConduction belongs to the combined frontend/backend application. Existing tournament, registration, identity, payment, consent and privacy capabilities retain their responsibilities. Monomachia is the first ruleset, defined in its [event specification](events/monomachia-2027.md#conduction-rules). Other events may use different formats and sporting policies.

This specification owns roster preparation, Arena assignments, rounds and match scoring and the effects of corrections. [Results](results.md) owns consultation, provisional information, publication and the permitted audience. Event specifications own scoring, discipline, pairing and ranking policies. [Privacy](consent-and-privacy.md) owns personal data, acceptance, coverage disclosures and youth safeguards.

Organizer and match staff describe duties. Any guild admin can perform either duty.

## Vocabulary

| Concept | Meaning |
| --- | --- |
| Tournament | The selected event and its conduction, participants and adopted rules |
| Phase | A competition stage with its own format, entries and standings |
| Round | An ordered set of matches and any bye within one phase |
| Match / luta | A contest between two distinct participants in the same phase |
| Exchange | One recorded sporting action within a match. An inconclusive occurrence remains a record even when it does not consume the valid-exchange limit. |
| Arena | A numbered competition area with an optional name. Use **Arena** in product copy |
| Check-in | Staff verify attendance while preparing the competition roster |
| Bye | A round allocation without an opponent, governed by the event's ranking policy. It is not a fictional match |
| Organizer / match staff | Functions performed using existing guild staff (admin) access |
| Player / spectator | A person consulting the permitted sporting view, without administrative permissions |

## Rules

### Preparation and participation

- **TC-001:** Conduct each tournament in its own context. Participants, phases, results and Arenas from another event must not enter its competition. Formats are reusable capabilities rather than a separate Monomachia system.
- **TC-002:** Guild staff (admins) can configure and operate all tournaments under AUTH-008 and ADM-001. The organizer prepares the event and match staff conduct matches. Assigning a match or Arena organizes work and must not require a grant or prevent another admin from operating it.
- **TC-003:** Apply RES-003/004 and PRIV-004/006/010 to all conduction views. Shared sporting information does not authorize private registration data. Existing disclosure and youth requirements remain applicable before real publication. A simulated role switch is not production authorization.
- **TC-004:** Maintain a participant's identity and sporting history within the tournament. Display names are not unique identifiers. Withdrawal or disqualification preserves history. A later explicit link to an existing registration preserves the participant's results and must expose conflicting links rather than merge by name.
- **TC-005:** For registration import, offer only confirmed registrations from the selected tournament whose current offering consumes competitor capacity under [CAP-011](capacity-and-waitlist.md#rules). Recheck all three conditions at import, even when staff explicitly select an offering. Preparing or refreshing participants from eligible registrations must not duplicate the same source registration, delete absent entries or erase results. Show created, updated, unchanged and conflicting entries. Cancellations require an explicit participation change. Local display-name overrides must be explicit and must not be silently overwritten. Staff may add competitors after sporting rounds exist. New entries must not enter already published rounds automatically. A competitor who has not appeared in a published round stays off the public roster. Tournament edits lock only after the tournament is finished. Removing a discipline, or clearing bracket settings, is rejected once that discipline already has a bracket.
- **TC-006:** Staff may conduct a real tournament entirely with manual or external CSV participants, without platform accounts or registrations. Combine those sources with eligible registrations from the same tournament. Preserve separate athletes with identical names and clubs. Validate a complete batch before any writes. CSV accepts UTF-8, comma or semicolon separators, optional name/club header, and optional integer practice years from 0 to 100. Blank experience means unknown. A CSV row does not identify an existing athlete by name. Registration reimport deduplicates by source identity.
- **TC-007:** Staff check attendance by building the active roster for round one from eligible registrations, CSV entries or manual additions. Registration confirmation alone does not put someone in a match. Roster selection never changes registration status or waives [guardian and identity checks](consent-and-privacy.md#rules). A separate attendance mark is deferred.

### Arenas, organization and calls

- **TC-008:** Staff can configure up to 60 numbered Arenas in order, with an optional name, judge and club for each. Naming a judge grants no permissions. Only staff may read the configuration. Staff can prepare an event without Arenas. Explain that assigning matches to Arenas requires at least one.
- **TC-009:** For each round, including finals and tie-breaks, staff choose at least one Arena when Arenas are configured. Otherwise matches may remain unassigned. Divide matches as evenly as possible. Loads may differ by at most one. A bye uses no Arena. Preserve relative match order within each queue. Recalculate assignments after draft pairing edits using the selected Arenas. Keep the published Arena and judge details unchanged. Public schedules show Arena numbers. Judge settings and conflict diagnostics are staff-only.
- **TC-010:** Group available matches by Arena and identify both athletes. Staff can open and operate any available match in a published round, regardless of display order. Organizers call athletes verbally. No call acknowledgment, timeout or automatic walkover (WO) is required.
- **TC-011:** Staff can set a positive whole number of Swiss rounds. For a positive finite capacity N, the default is ⌈log₂ N⌉ rounds based on the configured capacity at the start of qualification, regardless of turnout. For unlimited capacity, require staff to enter the target before generating round one. Later withdrawals do not change the target. Between closed rounds, before tie-breaks or finals, staff can set a new target above the number already generated. Staff can explicitly end qualification early after closing a round. Preserve the original target and results. Early completion allows the ordinary qualification and final process without publishing results. Finals use the same competitors with separate standings.
- **TC-012:** A participant cannot face themself, an entry in another phase, or simultaneously receive a bye and a match in the same round. Staff review pairings and byes before publication. Manual edits follow the same sporting constraints and retain the reason/history. Once a match starts, ordinary editing must not replace its athletes.
- **TC-013:** Publishing a round releases its schedule within the event's permitted audience. Draft pairings remain staff preparation. Completing a round requires all its match results to be official and any byes to be confirmed. Publication of later rounds and confirmation of qualifiers follow the event's dependency rules.

### Match and exchange operation

- **TC-014:** Staff configure match duration and points for limb, torso, head and control hits by discipline. Defaults are 180 seconds, seven valid exchanges and three points for a control hit. Staff can change the exchange limit for a discipline and override it for a phase. Use the phase override when present, otherwise the discipline limit. Show the effective settings before publication and retain them for each published round, including tie-breaks.
- **TC-015:** Staff enter exchanges in order and may save several together as a provisional score or directly confirm a completed match. Each entry records the outcome and the scoring athlete, if any. Staff may enter elapsed seconds manually and remove entries before confirmation. Times must be nondecreasing. Allow timestamps beyond the published duration only when event rules extend a tied deciding match. No separate approval of individual entries is required.
- **TC-016:** Show the score and valid exchange count as staff edit. Before confirming the match, staff can remove mistakes and enter replacements. Recalculate the score, count and first blood from the remaining entries. Keep inconclusive exchanges visible without consuming the limit. Deductions cannot create a scoring attack or first blood.
- **TC-017:** Staff can confirm a normal result when the valid exchange limit is reached or they mark time expired. Stop at the first limit reached unless the event requires a tied deciding match to continue beyond the time or exchange limit. In that case keep the same score and exchange history and require a decisive outcome before normal confirmation. Exceptional outcomes require an explicit decision under event rules. Ask for confirmation before making the result official. Lock the confirmed score against ordinary edits. Repeated confirmation cannot duplicate ranking credit.
- **TC-018:** Only a successful save shares provisional exchanges and scores with the permitted audience. Unsaved edits remain private. Only confirmed results, confirmed byes and applicable disciplinary adjustments count toward official standings.
- **TC-019:** Corrections to official results require staff to reopen the match with a reason. This is separate from editing an unconfirmed score. Preserve who changed what and when, the earlier result, and the reason. An action that occurred within fight time can be completed during review without awarding extra fight time. Reopening retains the same match and disciplinary history. This sporting history does not impose a general administrative audit requirement beyond ADM-005.
- **TC-020:** Recalculate affected standings and disciplinary progression after a correction. Identify affected later pairings, tie resolutions, qualifiers, final entries and podiums as needing review. Do not silently replace published or started matches. Block dependent confirmation/publication until staff explicitly reconcile the impact. A previously published version remains identifiable as under review until the corrected outcome is confirmed and republished.

### Penalties and interrupted matches

- **TC-033:** Staff record each warning or card separately for the affected athlete. Show the sanction history and apply each deduction once to the match score or phase standings under the event rules. Where the event permits a ranking penalty outside a match, staff apply it directly to the relevant phase.
- **TC-034:** Distinguish absence before a match, withdrawal or inability to continue during it, and disqualification. Retain the partial score and exchange history when a match ends early. Apply the event’s ranking and participation rules to the recorded outcome. Marking an athlete inactive alone does not decide a match.

### Shared view and consistency

- **TC-021:** Staff and authorized spectators see the same saved athletes, Arena, exchanges, score and match status. Only staff can edit. Saving a provisional score requires no separate publication action. [Final publication](results.md#confirmed-direction) remains separate.
- **TC-022:** Retrying a save must not duplicate exchanges, penalties, result confirmations or imports. Repeated configuration changes or starts with identical input return the same accepted outcome. Reject conflicting retries. Show staff when a concurrent change requires refresh. Never present pending or failed work as accepted.
- **TC-023:** Confirm qualifiers only from completed, eligible results and resolved relevant ties. Block affected progression while a sporting exception remains unresolved. Staff explicitly publish each discipline’s results after settling its phases and podium. The [catalog status](catalog.md#rules) does not determine whether matches are finished.
- **TC-024:** Keep the settings and policy version used by every published round identifiable through operation, confirmation, review and correction. Do not silently reconstruct unknown historical values.
- **TC-025:** Each tournament uses supported event policies and configurable parameters. Settings remain editable. Publication freezes applicable values for the published round. Later edits may apply to unpublished rounds. Show staff the values before publication. Use the same snapshot in the UI, validation, scoring and corrections. Publication and settings edits must serialize consistently. Retrying publication must never replace an existing snapshot.
- **TC-026:** The first publication of each qualification, final or tie-break round fixes its exchange limit, duration, scoring, Arena selection and judge configuration. Generating a draft does not freeze settings.

### Swiss pairings and club preferences

- **TC-027:** The tournament’s competitor capacity applies across registration imports, manual entries and CSV files combined. Unlimited capacity imposes no fixed roster ceiling.
- **TC-028:** Staff can independently switch on or off two tournament preferences, avoiding opponents from the same club and avoiding assignments to a judge from either athlete’s club. Both start enabled. Staff can change either during competition. Apply changes to subsequent pairing or Arena calculations. Never silently change published rounds.
- **TC-029:** When opponent club avoidance is enabled, minimize same-club matches in round one before comparing experience. Allow unavoidable same-club matches without an exception. When disabled, ignore club affiliation. From round two onward, use standings regardless of club or preference.
- **TC-030:** When judge-club avoidance is enabled, prefer balanced assignments with fewer conflicting matches, then fewer conflicting athletes. Resolve equivalent allocations consistently. Use the same club comparisons for both preferences, including known aliases, accent differences and close spelling variants. Flag unknown judge or athlete affiliations as unverified. Disabling this preference removes club affiliation from Arena assignment. Neither setting changes results or standings.
- **TC-031:** Seek a schedule without repeated opponents throughout Swiss qualification. If the application cannot establish a repeat-free schedule for the remaining rounds, stop and explain the issue. Only an explicit staff decision for that draw permits rematches. Keep the authorizing staff member identifiable. Minimize repeats when generating the authorized draw. Apply the same authorization requirement to manual changes.

## User flow or contract

### Operational journeys

1. **Organizer:** configure Arenas and phases, prepare the active roster, review pairings/byes, publish the round and inspect Arena queues. Confirm phase completion, qualifiers and final publication.
2. **Match staff:** choose any available match. Record exchanges, save provisional scores as needed, then confirm the result and review its effect on standings.
3. **Player:** open the selected event's permitted schedule, their match, its individual exchanges and provisional score, and the phase ranking. Confirmed and published results remain distinguishable. Being a competitor does not grant access to an internal event outside the membership boundary.
4. **Spectator:** consult the same sporting match view in read-only mode and follow new accepted records, standings and published outcomes. A guest can follow released non-internal information. A guild member or admin can follow an internal event within RES-004. Unavailable and restricted states do not expose private data.

### Preparation, phase and round transitions

State labels describe functional expectations. They are not a database schema. All mutations in this table belong to staff. “Needs review” identifies a dependent decision that cannot currently be confirmed, rather than silently changing a finished result.

| Object / current state | Action and precondition | Result and effect | Audience / failure |
| --- | --- | --- | --- |
| Tournament draft | Configure participants, Arenas, phases and adopted rules | Preparation can proceed toward ready | Staff. Missing required preparation remains visible |
| Participant list | Staff select competitors for round one | Active roster ready for pairing | Staff. Registration status and results stay separate |
| Unallocated ordered matches | Allocate with at least one configured Arena | Balanced assignments for selected Arenas | Draft is staff-only. Zero Arenas reports missing configuration |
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
| Open a match and enter exchanges | The local score updates. Closing with unsaved edits prompts staff before discarding them. |
| Save a provisional score | Spectators see the saved score and exchange list. Standings stay unchanged. |
| Confirm the result | The outcome becomes official and contributes to standings once. |
| Reopen an official result for correction | Follow TC-019 and TC-020. Preserve the prior result and review dependent decisions. |
| Cancel a match before an official result | Retain history without awarding a win, draw or ranking points. |

### Future match clock

- **TC-032:** The integrated clock is deferred. Staff can use an external timer and record expiry manually. With the future clock, starting a match starts its timer. Pause and resume preserve elapsed time. Entering an exchange stamps it with the elapsed match time at entry, even if staff save several entries later. Recording points does not pause the clock. Reloading restores the running or paused state. Stop the clock for result review at the first limit reached unless the match continues under TC-017. In that case keep timing until the deciding exchange ends. Staff still confirm the outcome.

### Arena allocation example

With eight matches and three selected Arenas, assign three matches to each of two Arenas and two to the third. If a different balanced assignment avoids a judge’s club conflict, prefer it when judge-club avoidance is enabled. With one Arena, every match belongs to it. More Arenas than matches leave some queues empty. A bye never occupies an Arena.

### Functional integration

Use the existing tournament as context. Manual entries, external CSV and eligible registrations are supported participant sources. Conduction owns sporting occurrences, progression and results. It does not import proofs, contact details or safety notes merely to create pairings. A refresh uses source identity, preserves history and reports conflicts. A manual participant can be explicitly linked without losing results. Withdrawal is explicit and never inferred from a missing refresh entry.

## Acceptance criteria

- **TC-AC-001:** Given two tournaments, when staff prepare or operate one, then its participants, Arenas, rounds and results remain separate from the other.
- **TC-AC-002:** Given two guild admins, when either operates an event or another admin's current match, then no event-specific or match-specific grant is required. A non-admin cannot mutate the competition.
- **TC-AC-003:** With ten confirmed competitors and eight selected for round one, only the eight selected athletes enter the draw. No separate check-in action is needed. The other two registrations stay confirmed.
- **TC-AC-004:** Staff can configure and save two Arenas. Reopening the settings shows both numbers, any names, judges and clubs. Controls stay in place and work with mouse, keyboard and touch.
- **TC-AC-005:** Eight matches across three selected Arenas produce loads of 3, 3 and 2. With judge-club avoidance enabled, prefer the balanced assignment with fewest conflicting matches. Identify unavoidable conflicts for staff. Later changes leave published assignments intact.
- **TC-AC-006:** Given one Arena or more Arenas than matches, when allocating, then all matches are assigned once, without random draws or fictional extra matches.
- **TC-AC-007:** With two available matches in the same Arena, staff can open and score the second before the first without recording an athlete call or a WO.
- **TC-AC-008:** Given a participant already in a round, when pairings are reviewed, then self-pairing, a different phase's opponent, or a simultaneous bye and match cannot be published as valid.
- **TC-AC-009:** For the future clock, enter a point at 12 seconds, pause for 20 seconds, resume and enter another point three running seconds later. Saving both together retains timestamps of 12 and 15 seconds. Reloading never resets the clock.
- **TC-AC-010:** Enter two scoring exchanges and one inconclusive exchange. Remove a scoring mistake before saving. The saved list contains two entries, counts one valid exchange and credits first blood to the remaining scorer.
- **TC-AC-011:** In an ordinary match before the exchange limit, a normal result needs staff confirmation that time expired. At the limit, staff can confirm without marking expiry. Neither case requires a prior provisional save.
- **TC-AC-012:** A spectator sees several newly saved exchanges and their provisional score together. Unsaved changes and staff controls remain hidden.
- **TC-AC-013:** Given pending, failed, retried or stale edits, when recording an exchange, then the view does not announce false acceptance, duplicate an effect or silently overwrite a concurrent accepted change.
- **TC-AC-014:** Given an official match, when staff reopen and correct it with a reason, then earlier and revised outcomes, actor and reason remain identifiable and the affected ranking and discipline are recalculated.
- **TC-AC-015:** Given a correction affecting a published round, qualifiers or podium, when reviewing its consequences, then the dependency is marked for review, its published matches are preserved and dependent confirmation waits for explicit reconciliation.
- **TC-AC-016:** Given a round or phase with incomplete official results or a required unresolved tie, when attempting to complete or confirm qualifiers, then the unresolved prerequisite is identified rather than inventing an outcome.
- **TC-AC-017:** A repeated registration import creates no duplicate. Manual and CSV entries need no application account. Preserve distinct namesakes and sporting history.
- **TC-AC-018:** Adding a minor to the roster does not waive the signed form and in-person checks or expose private documents.
- **TC-AC-019:** Given a participant refresh after phase start, when a new source entry appears or an earlier one is absent, then no published pairing is silently changed and no existing result or participant is deleted by omission.
- **TC-AC-020:** Staff can prepare a roster, select available matches out of order, record exchanges, confirm results and follow standings through qualification, finals and publication. Spectators have read-only access to released information.
- **TC-AC-021:** Publishing a round freezes its scoring, duration and supported policy parameters. Later settings edits affect unpublished rounds only. Retry preserves the original snapshot and corrections use it.
- **TC-AC-022:** Published rounds retain their applicable settings after later configuration edits. Unpublished rounds can use new values. Confirmation and corrections use the published values. Later changes to club preferences leave published pairings and assignments intact.
- **TC-AC-023:** Given multiple configured Arenas, qualification generation initially selects all Arenas and final generation initially selects one. Staff may change either selection. When staff select a nonconsecutive subset for a round, final or tie-break, only those Arenas receive matches and their judge snapshots are retained. Reject empty, duplicate or unconfigured selections.
- **TC-AC-024:** A confirmed capacity-exempt registration is absent from the selection list and cannot be imported by submitting its identifier directly. After a successful upgrade to a competitor offering, the confirmed registration becomes selectable. Waitlisted and cancelled registrations remain excluded.
- **TC-AC-025:** A tournament configured for 100 competitors accepts a roster of 100, including a single valid CSV import. Reject a batch exceeding the remaining places without adding anyone from it.
- **TC-AC-026:** With six athletes from one club and two from another, enabled club avoidance yields two cross-club matches and two unavoidable same-club matches. The round can proceed. In round two, changing only the athletes’ clubs does not change their pairing priority.
- **TC-AC-027:** Both preferences start enabled. Switching off judge-club avoidance between rounds leaves opponent selection unchanged. Switching off opponent club avoidance leaves the judge preference unchanged. Published matches and assignments stay intact.
- **TC-AC-028:** When the schedule cannot be established without repeats, declining authorization leaves the draw unchanged. Authorizing that draw allows repeats without granting permission for later rounds.
- **TC-AC-029:** At capacity 100, the default is seven Swiss rounds even with only 30 active competitors. At capacity 60 it is six. An explicit target of five takes precedence in either tournament. With unlimited capacity, round one cannot be generated until staff enter a target.

- **TC-AC-030:** A discipline with no override uses seven valid exchanges. Set an earlier phase to five and leave the final at seven. In an ordinary match, a sixth valid exchange is rejected in that earlier phase and accepted in the final. Later edits leave published limits intact.

- **TC-AC-031:** Set control hits to two points in one discipline and leave another at three. The same control hit adds two points in the first and three in the second. Changing the setting after publication leaves both published rounds unchanged.

- **TC-AC-032:** Two penalties of the same kind appear as separate decisions. Saving the match again leaves both deductions applied exactly once.
- **TC-AC-033:** An interrupted match keeps its last score and exchanges. Staff and permitted viewers can distinguish its sporting outcome from a match that never started.

## Implementation baseline

The [November prototype](../design/tournament-conduction/README.md) and [validation record](../../docs/tournament-conduction-validation.md) document historical scenarios. The separate attendance mark is deferred. Seven rounds is an event choice, not a platform default.

Competition and arena selection errors use stable English identifiers. The application presents Portuguese or English explanations and never displays unrecognized server messages. Pairing authorization remains distinguishable from other conflicts.

## Open questions

The unresolved Monomachia questions block their dependent sporting journeys. Cases without an agreed automatic sporting outcome remain visibly pending under MONO-022. Apply [PRIV-010](consent-and-privacy.md#rules) to youth participation and publication.

## Deferred questions

External correction notifications remain under [RES-Q4](results.md#deferred-questions). Other formats, result import and external integrations do not expand the Monomachia MVP. Do not add future capabilities to meet an invented completeness target.

## Implementation decisions

The [conduction policy model](../../docs/tournament-conduction-model.md) records configuration boundaries and the Monomachia reference. Further modeling selects persistence, APIs, synchronization and concurrency mechanics. It must preserve the observable contracts above. The prototype may use reviewed scenarios for pairing and progression, without presenting them as a production Swiss algorithm.

## Related specifications

[Product](../product.md), [vocabulary](../taxonomy.md#application-vocabulary), [identity](../identity/authentication-and-access.md), [registration](registration.md), [administration](administration.md), [results](results.md), [privacy](consent-and-privacy.md), [Monomachia](events/monomachia-2027.md#conduction-rules).

## Publication implementation context

The owner confirms that this feature has never been merged or deployed. No legacy migration, read-only historical mode or staff attestation is required. TC-Q1 is resolved and retired. Published settings must still remain stable after subsequent configuration edits during normal operation.
