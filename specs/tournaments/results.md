# Tournament results

**Created**: 2026-10-17
**Last updated**: 2026-12-26

Athletes and spectators need to follow matches as they happen and know which scores count. Guild staff need to publish standings and correct mistakes without losing the original result.

## Confirmed direction

- **RES-001:** Show results in the application for the selected tournament and discipline. Keep each discipline’s standings and podium separate.
- **RES-002:** Apply the tournament’s [competition rules](competition.md#rules) to determine qualifiers, placements and awards. For Monomachia, use [MONO-017–019](events/monomachia-2027.md#competition-rules) for finals, tag standings and ties.
- **RES-003:** Results access grants no access to the participant directory, registration records, payments, contacts, identity documents or safety notes.
- **RES-004:** Once competition opens under [CAT-015](catalog.md#rules), anyone can follow published public rounds and results without signing in. Only guild members and staff can follow internal events. Enforce these boundaries on direct links too. Registration alone grants no exception. An inaccessible internal tournament appears unavailable under CAT-005.
- **RES-005:** Only guild staff can enter, confirm, publish and correct results across all tournaments. Athletes and spectators have read-only access.
- **RES-006:** Publishing a round reveals its schedule, including athletes, Arenas and byes. Viewers can follow individual matches, phase standings, qualification and published podiums. Keep draft pairings private.
- **RES-007:** Staff enter and confirm match results manually. Importing a roster does not import results.
- **RES-008:** Each exchange addition, applied edit and removal automatically saves to the server. Each successful save updates the score and exchange history together for viewers following the match. No separate publication is required. Pending, failed and unsaved edits stay private.
- **RES-009:** Confirmation makes a match official and counts it once in the standings. Staff explicitly publish final results for each discipline after its required matches and ties are settled. Each discipline’s podium appears independently. A disqualified athlete takes no numbered placement. Promoted replacements under [MONO-034](events/monomachia-2027.md#competition-rules) appear in the published placements. Publishing the last discipline concludes the event under CAT-016. A calendar deadline never substitutes for publication. Confirming a corrected match does not republish the podium.
- **RES-010:** Staff can correct a confirmed match or penalty, even after final publication. Recalculate standings from the current records. If a later phase no longer matches the current ranking, staff invalidate that later phase and generate it again under [TC-019 and TC-020](competition.md#rules). Update viewers when the correction is saved. A corrected final publication requires a separate staff action.
- **RES-011:** Results may show display name, club, category, competition activity, phase, round, Arena, elapsed time, exchanges, scores, sporting sanctions, match status and placement. Exclude registration identifiers, birth dates, private incident context, judge conflict details and staff identity. Apply [PRIV-006 and PRIV-010](consent-and-privacy.md#rules), including safeguards for minors.
- **RES-012:** Distinguish results pending publication from information that failed to load or refresh. Never present stale information as current or show another event’s results.
- **RES-013:** Staff may add or replace an HTTPS YouTube match link with the video publication authorization checked. The checkbox starts checked for staff and retains their choice when changing a link. Staff must uncheck it when publication is not authorized. They can remove the link at any time. These actions remain available after final publication and leave scores unchanged. Permission to publish results alone does not authorize recording or broadcast. See [Monomachia coverage](events/monomachia-2027.md#participation-and-coverage).

- **RES-014:** Opening a match from a bracket navigates to a dedicated page identified by its match ID. Staff management and read-only viewing reuse the match detail interface. Show editing and lock instructions only in staff management. Public match pages retain the result summary, confirmed status and sporting card notices without staff editing guidance. Direct links and refreshes retain the selected match and discipline. When opened from the bracket, the return control uses browser history so it behaves like browser Back and preserves its navigation and scroll context. A direct match link falls back to the bracket in the selected discipline. Hide the main navigation and tournament banner on match pages. Keep theme, language and account controls in a compact corner utility menu. Its surfaces, text, selection and focus colors follow the active workspace theme. The match header shows fighter names, the current net score, phase, round and status. Keep the score visible while either main column scrolls and update it using the same penalty-aware calculation as the scoreboard. Center the larger clock exactly in the header. Place the compact start action or horizontal time extension controls below it. Align the compact back action and corner settings control. Keep YouTube metadata and authorization in a collapsed match video section below the scoring controls. On desktop, fill the available viewport and scroll the main controls and history columns independently. On narrow screens, stack the content in one scrollable workspace. Keep the result-confirmation area clear when idle. Show automatic-save feedback as a small floating toast with a loader while pending and a short Saved or Salvo confirmation on success. Do not show an expiry checkbox. Do not show an always-visible Saved label or a provisional-save button. Before a normal fight starts, explain the start requirement in a tooltip on hover or keyboard focus. Once started, confirmation remains available and follows the early-finish prompt rules in TC-017. Show ordinary match action feedback, including result confirmation, restarts, reopening, cards and video updates, as floating toasts without shifting the workspace. Successful automatic exchange saves use the brief success toast without leaving text above the confirmation button. Use distinct readable success and error colors in light and dark themes. Dismiss ordinary toasts after five seconds, pause dismissal during hover or keyboard focus, and provide a close button. Save failures use the same toast treatment with a retry action and preserve the unsaved draft. Keep an actionable failure visible until staff dismiss it or saving succeeds. After dismissal, the failed status provides a way to reopen the error and retry. Concurrent changes require refreshing instead of silently retrying against newer data.

## Consultation and publication flow

| Match status | What viewers see |
| --- | --- |
| Awaiting match | The published pairing before scoring begins. |
| Provisional score | The automatically saved score and exchanges, including after fighting ends while staff check the outcome. |
| Confirmed result | The official outcome and its effect on standings. |

Final publication applies independently of match status. After a correction, do not present a podium as settled until staff publish it again.

## Acceptance criteria

- **RES-AC-001:** Switch tournaments or disciplines while viewing a match. The previous selection’s results disappear.
- **RES-AC-002:** Before publication, a viewer sees that final results are pending. Draft pairings stay hidden and no podium appears as final.
- **RES-AC-003:** A viewer retrieving match details receives no private registration, payment or safety information.
- **RES-AC-004:** A guest can follow a public round. A direct link to an internal tournament shows the same unavailable state as a missing event for guests and signed-in nonmembers.
- **RES-AC-005:** Staff can manage results for two different tournaments. An ordinary member cannot change or publish either tournament’s results.
- **RES-AC-006:** Record three exchanges. Each automatically saves and a spectator following the match sees the accepted exchanges and provisional score. A fourth exchange with a pending or failed request stays private.
- **RES-AC-007:** A completed fight saved provisionally still shows a provisional score and contributes no ranking credit. Confirming it updates the standings once.
- **RES-AC-008:** Publish one settled discipline while another is running. Only the published discipline shows a final podium.
- **RES-AC-009:** Reopen a published result that changes a qualifier. The existing final stays in place until staff invalidate it and generate it again. Confirming the correction alone does not republish the podium.
- **RES-AC-010:** Guild members can view an internal schedule, saved exchanges and final results without staff controls. The same information remains inaccessible to nonmembers at every stage.
- **RES-AC-011:** Viewers can see a sporting sanction without the private reason or staff history.
- **RES-AC-012:** A failed save leaves the last accepted score unchanged and shows a floating error toast within the match viewport. Keep the draft and provide a retry action. The toast remains visible while scrolling on desktop and phones until it is dismissed or saving succeeds. Dismissal preserves the draft, failed status and a control to reopen the retry action. A failed refresh tells viewers the information could not be updated.
- **RES-AC-013:** A public ranking can show club and active or inactive competition status alongside display name and placement. It reveals neither registration confirmation nor payment status.
- **RES-AC-014:** After publication, staff can replace an authorized video link and then remove it without reopening the result. When staff uncheck publication authorization, block a new or replacement link.

- **RES-AC-015:** Open a match from public viewing and staff management. Each navigates to its dedicated match URL without a dialog. Reloading that URL preserves the match and discipline. The return control opens the bracket in the selected discipline.

## Deferred questions

- **RES-Q4:** If external correction notices are introduced, who should receive them and through which channels? Current corrections update the results view without automatic email.

## Related specifications

[Catalog](catalog.md), [administration](administration.md), [competition](competition.md), [privacy](consent-and-privacy.md), [Monomachia 2027](events/monomachia-2027.md).
