# Tournament catalog

**Created**: 2026-10-17
**Last updated**: 2026-12-30

## Goal

Visitors and participants need to find an event, understand its conditions and know when to register. Staff maintain the event information and shared products that applicants rely on.

## Rules

- **CAT-018:** The signed-in home highlights the earliest visible tournament whose scheduled end has not passed, including an event already in progress. If its end is absent, use its start. Show any of the viewer's registrations for that tournament with their statuses and links. Show other registrations only when present. Show other visible tournaments only when present, excluding the highlighted tournament. Keep registration details and tournament visibility governed by their existing rules. Show loading, retry and empty states without claiming unavailable data is empty.

- **CAT-001:** List visible tournaments in pages. Public and staff catalogs share display-name search, existing status filters and an inclusive start-date range. Search ignores case and accents and includes the displayed edition year. Combine active filters across every accessible tournament before showing pages of 20 results. Reset to page one when a filter changes or is cleared. Show the filtered result count. Date bounds use the same UTC−03:00 calendar dates as catalog metadata. Status filtering uses the existing displayed statuses without redefining them. Each tournament has a stable identity and a unique slug. If staff omit the slug, derive it from the name and start year. Keep details, registration and results specific to the selected tournament.
- **CAT-002:** Staff configure the event name, description, dates, location, schedule, registration window, payment deadline, discipline capacities, rules, equipment requirements and cancellation policy. Creation requires at least one discipline. Staff may accept the default sporting settings. Show bracket formats, scoring and arenas once a discipline is selected.
- **CAT-013:** Require both event dates when creating or editing a tournament. The end date cannot precede the start date. Equal dates mean one full day. The staff editor uses the browser’s time zone, from midnight on the start date through 23:59:59 on the end date. Payment deadlines use 23:59:59. The registration window is independent.
- **CAT-003:** Event details communicate the registration date range and availability per discipline. Warn applicants which selected disciplines will be waitlisted on payment approval unless space opens. Being full does not itself prevent submission or proof upload. Staff may close new registrations. Closed events reject new submissions. Submission never guarantees a seat.
- **CAT-014:** Give every tournament a prominent registration entry below its competition shortcuts on the overview. Show the description, accessible documents, registration dates and availability. Collapse descriptions longer than 400 characters by default and allow visitors to expand or collapse them. Before opening, show when registration begins if known. For an active registration, show its current status and link to that registration with a follow-up action. If there is no active registration, including after cancellation, show Register even when competitor seats are full and registration is open. While account registration status is unavailable, use a neutral registration label. Preserve the selected event and language through sign-in. When closed, explain that new registrations are unavailable.
- **CAT-015:** Competition navigation opens on the scheduled start date for public and internal tournaments. Guild staff may select **Start now** for an internal tournament before that date. This changes the tournament start date to the current date. Until competition opens, visitors with event access can see the description, permitted documents and registration information. The overview may show empty bracket and podium sections explaining that competition and results are not yet available. Keep qualification, finals, standings, actual results and the management shortcut unavailable. Staff can prepare brackets through administration.
- **CAT-016:** Show **Concluded** for either tournament type as soon as all configured disciplines have published final results or the scheduled last day has passed, whichever happens first. No separate finish action is required. Preserve both scheduled dates. Elapsed time alone never publishes results or prevents staff from finishing outstanding matches and publishing results. Configuration locking follows CAT-008.
- **CAT-004:** Published information must distinguish confirmed facts from unknown details. Unknown prices, dates, policies, or locations are not presented as final values.
- **CAT-005:** Everyone can browse public tournaments. Only guild members, including admins, can view or enter internal events. Enforce access on listings and direct requests. Once public, a tournament cannot become internal, even before anyone registers.
- **CAT-006:** Catalog display does not replace server-side checks of registration windows, eligibility, duplicates, and capacity.
- **CAT-007:** The same catalog and registration rules apply across tournaments. Each event specifies its own disciplines and offerings.
- **CAT-008:** Staff may edit event details after registration opens, subject to visibility, capacity and [competition constraints](competition.md#rules). Configuration locks when all configured disciplines have completed brackets. Explain this restriction when an edit is rejected. A calendar end date alone does not lock editing. Preserve earlier acceptances. Changes send no email. Staff can [announce them manually](communications.md#staff-announcements).
- **CAT-009:** Staff can create products or search for active products to reuse when creating or editing an event. Each product has a name, a description of benefits and a BRL price. Keep selections visible and removable before saving. If another admin has already linked a selection, refresh the offerings and retain other selections and drafts for retry.
- **CAT-010:** Before staff change a shared product, show every linked tournament and require confirmation, even when none are linked. Name, description and price changes apply across those tournaments. Existing orders retain the agreed name, description and price. Show both prices before a price change. Reject an unchanged price before review. Keep previous prices even when nobody bought at that price.
- **CAT-011:** Staff can search and manage all products independently of a tournament, including inactive and unlinked products. They can create products, edit details, change prices, view price history, deactivate and reactivate products. Price changes are also available within tournament management.
- **CAT-012:** Apply the same review to deactivation and reactivation. Deactivation stops new sales across all linked tournaments. Inactive products cannot be edited or repriced. Reactivation restores availability everywhere the product is linked at its current price. Reject reactivation of an active product.

A shared product can occupy a seat in one tournament and be exempt in another. [CAP-011](capacity-and-waitlist.md#rules) governs classification. Product quantities and inventory are separate future capabilities.

Explain unsupported competition formats, scoring methods and control point settings in Portuguese or English. Keep validation identifiers stable and hide technical diagnostic text. A discipline that omits its control point value uses the shared one. Reject a discipline that sends an empty value.

## Tournament documents

Staff can choose a cover, tags, rules, cancellation policy and additional documents during creation. Show the outcome of each upload after saving the event. Keep the current file available until replacement succeeds.

- Rules and cancellation policy are independently optional. Application refunds require a published policy that permits them.
- Additional documents such as schedules and visitor guides have their own titles. They do not change registration declarations or policy versions.
- Accept PDF, JPEG or PNG up to 10 MiB per document. Titles must contain 1 to 200 characters after trimming. Renaming preserves the file and version. Replacement preserves the title and document identity. Removal hides the document. Republishing a policy restores its identity. Preserve archived files and [acceptance evidence](consent-and-privacy.md#rules). A failed change leaves the previous state intact.
- **CAT-017:** When no uploaded cover is available, show a built-in neutral fencing illustration on tournament cards, the overview and registration entry. Choose its variation consistently from the tournament identity. Show the tournament name and a known edition year. Names longer than 48 characters are shortened to 47 characters followed by an ellipsis. Allow up to two lines and truncate further if needed on narrow cards. Keep the full name in the adjacent tournament heading. The cover is decorative artwork, not an official event logo. Uploaded artwork takes priority. If that image fails to load, show the default cover. Removing an upload restores the default without creating a stored document.
- Staff can independently upload, replace or remove a JPEG or PNG cover up to 10 MiB. Use the shared [private archive](../decisions/0008-shared-files-and-archives.md). Display the cover on tournament cards and bracket pages. Exclude it from declarations and registration documents.

Signed-in viewers see the document section on the event and registration screens only when they can open at least one file. Identify each file by title and format. Indicate that it opens in a new tab and check access when opened. In a visible section mark missing policies “conteúdo ainda não disponível”. Opening additional files through the tournament requires sign-in and event access. Guests can open only current public policies there.

### Public document access

Only guild staff can make a current policy or additional document public. All documents start private. Explain before selection that anyone can open a public file without signing in. Staff can change visibility alone or with the title. A failed change preserves both. Replacing a file keeps its visibility. Removing it clears visibility, even if staff later restore the policy.

Visitors can search public documents across tournaments by title and see the tournament, title, file name, format and size. Only the current file is available. Revoking access stops new download links immediately. Existing links work until expiry. Internal tournament files, registration uploads, payment proofs and guardian forms remain private regardless of the selection.

## User flow

Public and staff catalogs use the same status rules. Concluded takes precedence over Live. Before competition opens, show the applicable registration information.

| Event timing | Labels |
| --- | --- |
| More than three months away | Future, plus Registrations open when applicable |
| Within three months, before registration | Coming soon |
| Within three months, registration open | Registrations open |
| Registration closed before the event, including manual closure | Up next and Registrations closed, regardless of distance |
| Competition open under CAT-015 and neither conclusion condition met | Live |
| Final results published for every discipline or scheduled end passed | Concluded |

Visitors can open event details and [permitted results](results.md#confirmed-direction). Participants sign in to register themselves. [Administration](administration.md#staff-tournament-configuration) governs saving and deletion.

## Acceptance criteria

- **CAT-AC-001:** Visitors can find two visible tournaments by name or start date and open each separately.
- **CAT-AC-002:** Selecting one tournament never displays another tournament's prices, rules, registration, or results by mistake.
- **CAT-AC-003:** A stale registration button cannot bypass a closed window.
- **CAT-AC-004:** Unknown event facts remain visibly unconfirmed until configured.
- **CAT-AC-005:** A guest can view public tournament listings and details, while a guest or non-member regular user cannot list or retrieve internal tournaments.
- **CAT-AC-006:** A guild member or guild staff user can view internal tournaments. Administrative event changes require the admin role.
- **CAT-AC-007:** Staff can rename, replace, and remove each current tournament document. Failed changes preserve its previous state. Tournament edits preserve prior acceptance evidence. Saving the change sends no automatic email.
- **CAT-AC-008:** Explicitly closing new registrations rejects new submissions even within the date window. A full event that remains open displays a waitlist warning without claiming that form submission itself assigns waitlist status.
- **CAT-AC-009:** Staff can configure multiple registration products with distinct prices and descriptions during tournament creation and for an existing tournament. Staff can reuse a product and see each linked tournament before a shared change.
- **CAT-AC-010:** Changing or deactivating a shared product affects future availability or terms across its linked tournaments. Existing registrations retain the agreed product name, description, and amount. A new amount creates a new price record.
- **CAT-AC-011:** An admin can create, find, edit, change the price of, deactivate, reactivate and view the price history of a product that no tournament offers, without database access. Cancelling a confirmation leaves the product unchanged. A confirmed price change adds a price record, keeps the earlier record in the history and leaves existing registrations at their agreed amount. Guests and non-admin users cannot perform these operations through direct API requests.
- **CAT-AC-012:** After reactivation, the product is offered again in every linked tournament at its current price. Existing registrations still keep the product name, description and amount captured when they were created.
- **CAT-AC-013:** Reject a missing date or an end before the start. A public event scheduled for 15 May only stays Live that day if final results remain outstanding. On 16 May it shows Concluded.
- **CAT-AC-014:** An admin cannot make a public event internal through the editor or a direct request. The event stays public with zero registrations and with existing registrations.
- **CAT-AC-015:** With all configured brackets completed, an edit fails even before the calendar end. Passing the end date alone leaves an unfinished tournament editable.
- **CAT-AC-016:** Open a tournament from the catalog while registration is open. Register leads to that tournament’s form after sign-in. Repeat for a different tournament without using a homepage shortcut.
- **CAT-AC-017:** Before registration opens or after it closes, the visitor can read the event description and permitted documents without starting a new registration. While registration is open but full, Register remains available under CAT-003.
- **CAT-AC-018:** Registration closes on 10 January and the public tournament begins on 16 January. On 11 January the overview shows registration closed and no competition menus. On 16 January viewers can open competition sections. Only staff see the management shortcut.
- **CAT-AC-019:** On the scheduled start day of an internal event, a guild member can open the competition without staff action. Before that day, staff may start it early by changing its start date to today. Members cannot change the date. Public events have no start button.
- **CAT-AC-020:** An event runs 16–17 January. Publishing one of two disciplines on the 16th leaves it Live. Publishing the second that day immediately shows Concluded. Both dates remain unchanged.
- **CAT-AC-021:** If results are outstanding on 18 January, the same event shows Concluded. Staff can still finish matches and publish results. No unpublished podium appears.
- **CAT-AC-022:** A guest cannot find or open a private document. After staff make it public, the guest can find it by title and open its current file. Replacement offers only the new file. Revocation or removal prevents new links. Repeat with an internal tournament and verify that the document stays unavailable to guests.

## Deferred questions

- **CAT-Q3:** For future multi-discipline selection, how should upgrades that change the selected disciplines handle existing seats and waitlists?

Future category-specific capacity belongs in [CAP-Q5](capacity-and-waitlist.md#deferred-questions). Internal-event eligibility and guest visibility are already decided.

## Related specifications

[Registration](registration.md), [capacity](capacity-and-waitlist.md), [results](results.md), [Monomachia 2027](events/monomachia-2027.md).
