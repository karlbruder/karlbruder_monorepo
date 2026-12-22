# Tournament conduction reconciliation
**Created**: 2026-12-20
**Last updated**: 2026-12-22

> Historical review from 20 December 2026. The [current competition rules](../specs/tournaments/conduction.md#rules) supersede the original Swiss assumptions and match workflow. The integrated clock is deferred. Staff call athletes verbally and save multiple exchanges together.

## Sources and authority

The user selected `monomachia-2027/Regulamento do Torneio - Momomachia 2027 (v2).pdf`. It identifies itself as version 16.12.26, in construction. Complete relevant text was extracted from chapters 2, 3 and 5, including the detailed interruption, ringout, ranking and sanction sections. PDF layout was not visually verified. The modified source PDF was preserved.

The owner's explicit decisions establish event configuration, publication-time settings retention, external participants, distinct homonyms, draw credit and serialized E2E execution. The regulation establishes Monomachia policy. Neither current code nor the earlier debate report overrides those sources.

## Confirmed differences

| Area | Current evidence | Required direction |
| --- | --- | --- |
| Settings | Competition `new_state` stores points at first mutation. `score_match` reads those points. Round publication only sets flags | Freeze applicable settings at publication |
| Duration | Match-save route reads current modality duration. Existing state stores no duration | Published duration drives validation, UI and corrections |
| Accessibility | Mutation looks up the current modality and requires Swiss/round-robin settings before loading competition state | Preserve existing competition access when configuration changes |
| Arena | `generate_round`, finals and ties allocate with generation-time selections. Pairing edits reuse draft Arena data | Staff review Arena configuration at publication and retain published assignments |
| Draws | `standings` awards zero for 0–0 and 21 units for other equal scores | Keep code, correct outdated MONO-013 and review advice |
| Swiss | Old MONO-016 prohibits same-school round one and ignores school later. It allows staff-authorized repeats | Conditional same-school avoidance throughout. No repeat exception in the regulation |
| Tie-breaks | The engine generates extra matches and points-based round robins at the cut and in finals. The prototype uses first-hit duels and age. | Use [MONO-014 and MONO-017–019](../specs/tournaments/events/monomachia-2027.md#conduction-rules) for qualification, scheduling, finals and tags. |
| Discipline | API accepts yellow/red deductions. No verbal or black-card occurrence model. Old spec requires numerical promotions and automatic WO | Judge-selected sanctions. No automatic chain. Retain earlier results and apply explicit WOs to published future matches, as settled by the owner |
| Participants | External entries work without accounts, but parser and service reject name/school homonyms | Preserve each row as a distinct identity. Fixed in this change |
| Clock and review | Match-save API has no start/pause/resume or reopen action | Dedicated lifecycle work is still needed |
| E2E | Worker count was implicit and checked-in journeys primarily cover registration and administration | Configuration and runner now enforce one worker. Conduction journey coverage remains incomplete |

## Journey inventory additions and qualifications

- Test configuration removal and format changes after publication, including access to history.
- Test failure between validation and publication persistence. It must not leave partial snapshots or assignments.
- Test preview staleness when configuration changes after staff review but before publication.
- Distinguish attendance from sporting eligibility. The existing `active` action changes participation, not check-in.
- Preserve two external athletes with the same name and school, and one manual plus one registered homonym. Do not infer linking from names.
- Repeated external rows are distinct people unless a stable source identity or accepted operation identifies a retry. Registration IDs and stale revisions remain separate safeguards.
- Ringout restarts the same bound. A judge-controlled exit interruption is listed among clock pauses on pages 12–13. An ordinary Halt (ALTO) leaves the clock running.
- Keep unresolved qualifying places and awards pending until extra play or a staff decision settles them. Equal seeds use the existing automatic order after first blood. Preserve explicit decisions for impossible pairings and exceptional endings.
- Tags need participant membership and a filtered main-phase standings projection. Existing registration tag management does not prove competition filtering. Separate award management is outside the requested scope.
- Existing match-duration E2E saves and reloads a setting. It does not prove published-match behavior.

## Implementation sequence and status

1. Reconcile current event rules and record unresolved decisions in the owning specs. Updated, with no claim that the requirements are all implemented.
2. Enforce single-worker E2E execution and preserve fixture isolation. Implemented in configuration and runner.
3. Fix external homonyms and test atomic validation, registration deduplication, persistence and stale writes. Implemented with parser, service and API coverage.
4. Protect scoreless and other equal-score draws without changing correct ranking code. Implemented with regression cases.
5. Introduce publication snapshots across qualification, final and tie-break rounds. Proposed boundary is first publication of each round. Include scoring, duration, supported policy version and Arena configuration. Preview and save must share a configuration revision. Serialize publication with tournament-settings edits. Retry must preserve the first snapshot. Backend, UI and concurrency tests remain to implement.
6. Refactor the undeployed representation directly. The owner confirmed no merge or deployment has occurred. No migration or staff attestation is needed.
7. Add supported event-policy selection and reconcile Swiss, clock, sanctions and tie-break journeys. The platform currently has configurable scoring, duration and round targets, but hard-coded sporting algorithms. Do not claim all rules are configurable. Independent implementation remains outstanding. The open sporting questions block only their dependent branches.
8. Add full browser conduction journeys with synthetic isolated fixtures, followed by full Compose and serialized E2E verification. One external-roster journey was added. Most requested conduction journeys remain uncovered.

## Decision boundaries

The original review raised sporting questions about qualification, tie-breaks, pairing and sanctions. The [event rules](../specs/tournaments/events/monomachia-2027.md#conduction-rules) record the subsequent decisions.

TC-Q1 is retired. The owner confirmed that no historical-data migration is needed. MONO-Q7 is also resolved: floor negative scores to zero for bonus calculation only. Withdrawal preserves earned points and ranking position with a note. Black-card disqualification excludes the athlete from rankings regardless of points. The owner subsequently confirmed that earlier results remain and already published future matches receive WO decisions. Withdrawal retains the partial match score. For a single withdrawal the opponent receives exactly 1 ranking point without bonus, and the withdrawing athlete receives zero for that match. The owner withdrew the proposed qualification chain. Do not introduce victories or accumulated match points as tie-breakers. The owner also clarified that an injured athlete unable to continue loses even when ahead on the partial score. This is the approved result policy. The existing absence calculation supplies the desired credit, but a distinct injury/withdrawal label and reason remain implementation work.

No staging, commits, pushes or publication were performed. The pre-existing PDF modification and untracked files were preserved.

## Verification

- Compose backend: 71 passing cases across participant preparation, external-roster HTTP persistence, registration import, ranking bonuses and draws, existing competition behavior, round targets and duration validation.
- Compose frontend: 13 passing CSV parser cases. No existing `competitor-import.test.tsx` file was found by a separate focused test invocation.
- Ruff passed for changed backend files. Shell syntax, local documentation links and whitespace checks passed.
- Complete disposable E2E execution reported 22 tests using one worker. Three passed and 19 failed. Failures include stale `Minhas inscrições` navigation assertions and an outdated tournament-name field locator. These failures do not establish that the underlying journeys work. The runner removed its stack and volumes.
- The new CSV browser journey passed separately on a fresh disposable stack with one worker. It verifies invalid-file rejection, account-free import of three name/school homonyms, distinct persisted identities and reload. Its stack and volumes were removed.
- Publication snapshots, configuration removal, policy selection, clock lifecycle, warning/card history, tag-filtered standings, penalties outside matches, correction workflows and most requested conduction browser journeys are not implemented by this change.

## Later scope clarification

The owner requires tag-filtered main-phase standings, with the highest-ranked athlete visible within the selected tag. Separate tag-award records and event-specific prize-management models are unnecessary. The current competition stores final order and computes standings from confirmed matches. Registration tags are not yet carried into its participant projection.

The guild subsequently settled interrupted matches and sanctions outside a match. See [MONO-012, MONO-015 and MONO-033](../specs/tournaments/events/monomachia-2027.md#conduction-rules). The guild also adopted extra play at the cut and first blood for ordering qualified finalists. A tied deciding match continues beyond either limit. Staff resolve any remaining decisive round-robin tie.

The maintained [implementation backlog](../e2e/conduction-implementation-backlog.md) tracks features and fixes separately from unresolved product scenarios. Use it for remaining work, including penalties outside a match.
