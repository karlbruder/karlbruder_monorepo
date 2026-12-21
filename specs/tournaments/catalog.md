# Tournament catalog

**Created**: 2026-10-17
**Last updated**: 2026-12-21

| Field | Value |
| --- | --- |
| Status | Draft |
| Scope | Initial tournament platform |
| Applications | frontend, backend |
| Sources | Product-owner overview; [#20](https://github.com/karlbruder/karlbruder_monorepo/issues/20); Monomachia source requirements, sections 1 and 8 |

## Goal

Let application users discover the tournaments Karlbrüder hosts, review participation conditions, and find registration and published results.

## Rules

- **CAT-001:** The catalog supports multiple tournaments with stable identifiers. Each tournament has a required unique slug. When staff omit the slug, it is derived from the display name and the year of `starts_at`. The list is paginated and can be filtered by display name and by the event start date. `starts_at` and `ends_at` are the event dates. The registration window is separate. Selecting an event scopes its information, registration, and results to that event.
- **CAT-002:** A tournament can describe name, description, start/end dates, location, schedule, registration window, payment deadline, capacity, rules, equipment requirements, and cancellation policy. Contested disciplines are configured separately for each tournament. Staff select those disciplines when creating a tournament and on the tournament settings screen. Bracket formats, scoring method, and arenas appear after at least one discipline is selected.
- **CAT-010:** The initial date-only editor interprets event and payment dates in the staff member's browser time zone. Event starts use 00:00:00 and event ends and payment deadlines use 23:59:59 in that zone. This is an intentional simplification. Different staff time zones can produce different instants for the same selected date. The athlete interface displays event and registration boundaries in the browser time zone. Event-specific time zones and configurable times remain future work.
- **CAT-003:** Event details communicate the registration date range and capacity status. When capacity is full, the registration page warns that approved payment will lead to the waitlist unless a seat becomes available. Being full does not itself prevent submission or proof upload. Staff may explicitly close new registrations; the backend enforces that closure. Submission never guarantees a seat.
- **CAT-004:** Published information must distinguish confirmed facts from unknown details. Unknown prices, dates, policies, or locations are not presented as final values.
- **CAT-005:** Guests and regular users can browse public, non-internal tournaments. Internal tournaments are excluded from public listings and restricted to guild members, including guild staff (admins), for viewing and participation. The backend enforces these rules on direct requests as well as listings.
- **CAT-006:** Catalog display does not replace server-side checks of registration windows, eligibility, duplicates, and capacity.
- **CAT-007:** Monomachia 2027 uses the same tournament capability as later events. Its contested discipline is `longsword`.
- **CAT-008:** Guild staff may edit any tournament facts at any time, including after registrations begin, subject to domain constraints such as the confirmed-capacity minimum. Participant notifications about tournament fact changes are deferred. Future notification work covers event dates, registration dates, payment deadline, schedule, location, regulation, equipment requirements, and cancellation policy. Preserve earlier policy acceptances when documents change.
- **CAT-009:** The tournament catalog lists and describes `Tournament` resources. Staff configure event facts and the products offered for each tournament. Each registration product has a name, description of included benefits, and a price in BRL. A tournament may offer multiple products. Staff can create products or reuse existing active products during tournament creation and for existing tournaments. Reusable products appear after staff search for them. Selected products stay visible so staff can remove them. A shared product remains one product across its linked tournaments. Staff can see every linked tournament before changing it. Pix destination and receiving-account details are payment configuration.
- **CAT-010:** Staff may change a product name, description, or price for future registrations, or deactivate the product. The change affects every linked tournament. The staff interface shows those tournaments and the shared effect before confirmation. Deactivation makes the product unavailable for new registrations in all linked tournaments. An existing order retains the selected product name, description, and agreed amount. Price terms are fixed when the price record is created. A new amount uses a new price record, even before a purchase.
- **CAT-011:** Staff manage shared products from a standalone screen, separate from any tournament. Staff can list and search all products, including inactive products and products no tournament offers. Staff can create a product with a name, description and initial BRL price without attaching it to a tournament. Staff can edit details, change the price, deactivate, reactivate and view price history. Before an edit, price change, deactivation or reactivation takes effect, the screen shows the product's known uses and requires confirmation, even when there are none. Linked tournaments are the known uses today. A price change shows the current and new amounts in the review and adds a new price record. It is rejected before review when the amount equals the current price. The tournament workflow can still change the same price.
- **CAT-012:** Reactivation makes an inactive product available again for new registrations in every linked tournament, at its current price. Reactivating an active product is rejected. An inactive product cannot be edited or repriced until it is reactivated. Existing orders keep their recorded terms.

Each tournament offering declares whether confirmed registrations consume competitor capacity under [CAP-011](capacity-and-waitlist.md#rules). Staff may change this classification only before the first purchase of that offering. After its first purchase, the classification is immutable for that tournament. Create a new product for a different classification. The same product may have a different classification in another tournament. Product quantities and inventory are separate future capabilities.

Registration uses catalog products and order items. Staff configure tournament offerings in the application. Each registration uses its order item price.

When refreshing an existing tournament's offerings after an attachment conflict,
exclude products already linked to that tournament from the pending selection.
Preserve other selected products and new product drafts so staff can retry.

Unsupported competition formats, scoring methods and control point settings return stable validation identifiers. The application translates these identifiers into Portuguese or English without displaying backend diagnostic text.

## Tournament documents

In staff settings, place documents in a separate section after tournament details and tags. Staff can choose cover, rules, cancellation policy, additional documents, and tags while creating a tournament. Those files and tags are stored after the tournament is saved. Once a tournament has been saved, staff can upload or replace the rules and cancellation policy independently. Each is optional. Show the current file and reveal the uploader when staff choose to publish or replace a file. Accept PDF, JPEG, or PNG up to 10 MiB per policy. Publishing makes the staff-selected file current. Show progress, success, or failure on the affected document, and keep the current file available until its replacement succeeds. Preserve earlier versions and their acceptance references. See [WF-12](../design/app-wireframes/index.html#WF-12/edit).

The tournament cover is a dedicated tournament image, not a tournament document. Staff can upload, replace, or remove it independently. Accept PNG or JPEG up to 10 MiB. The cover uses the same private storage and archive path as other uploaded files. It appears on tournament cards and competition pages. It does not appear in the registration document list and it is not part of registration acceptance.

Staff can rename, replace, or remove each current policy or additional document. A title is trimmed and contains 1 to 200 characters. Rename keeps the file and its version unchanged. Replacement keeps the document identity and title. Removal hides the document from current lists. Keep archived files and acceptance evidence after replacement or removal. A failed change leaves the current title, file, and visibility unchanged. Republishing a removed policy restores its document identity. Changing a title does not change registration acceptance terms.

Below the registration policies, staff can add additional tournament documents. Each document has a staff-entered title and a PDF, JPEG, or PNG file up to 10 MiB. Publishing an additional document leaves policy versions and registration acceptance terms unchanged. Schedule, equipment, terms, visitor guides, and other files use this additional-document list. They do not have dedicated staff slots. See [WF-12](../design/app-wireframes/index.html#WF-12/policyadditional).

The signed-in tournament view and registration form show a document section when there is at least one file the viewer can open. Each tile shows the document title, file format, and new-tab icon. In a visible section, show “conteúdo ainda não disponível” for missing rules and cancellation policies. Signed-in viewers can open additional documents using the tournament's catalog visibility rules. Open files in a new tab on demand through an authorized download. The separate tournament details screen in [WF-02](../design/app-wireframes/index.html#WF-02/athlete) remains a design proposal.

Registration records the policy versions displayed at acceptance. Staff can enable refunds after publishing a cancellation policy that permits them.

## User flow

The catalog opens at `/tournaments`. The list shows every visible tournament together. Each card can show more than one tournament status. Future means the start is more than three months away. Coming soon means the start is within three months, registration is not open, and the event has not started. Registrations open replaces Coming soon when the start is within three months. Future and Registrations open appear together when registration is open more than three months before the start. Up next and Registrations closed appear together after registration closes and before the event starts. Live means the event is running. Concluded means the event has ended. Staff closure counts as registration closed. The public list and the staff tournament list use the same statuses. Selecting an event opens `/tournaments/:tournamentId` for its details and results. The user enters registration at `/tournaments/:tournamentId/registration`. The signed-in home shortcut for Monomachia opens that event's registration route. Signing in is required to register, and a user registers only themselves. In the later results capability, non-internal results may be public; internal results require guild membership, including the inherited access of guild staff.

Guild staff (admins) can create and manage all tournaments. API naming and display ordering are implementation choices. Staff can delete a tournament only when it has no registrations. This applies even after registrations close. A future tournament with match results must also be protected from deletion. This specification does not introduce a draft/published/archived lifecycle absent from the agreed Tournament model.

## Acceptance criteria

- **CAT-AC-001:** At least two configured tournaments can be listed and opened without duplicating event-specific application code.
- **CAT-AC-002:** Selecting one tournament never displays another tournament's prices, rules, registration, or results by mistake.
- **CAT-AC-003:** A closed registration window prevents registration through the API even if a stale page displays an active button.
- **CAT-AC-004:** Unknown event facts remain visibly unconfirmed until configured.
- **CAT-AC-005:** A guest can view public tournament listings and details, while a guest or non-member regular user cannot list or retrieve internal tournaments.
- **CAT-AC-006:** A guild member or guild staff user can view internal tournaments. Administrative event changes require the admin role.
- **CAT-AC-007:** Staff can rename, replace, and remove each current tournament document. Failed changes preserve its previous state. Tournament edits preserve prior acceptance evidence. Notifications about changed tournament facts remain future work.
- **CAT-AC-009:** Staff can configure multiple registration products with distinct prices and descriptions during tournament creation and for an existing tournament. Staff can reuse a product and see each linked tournament before a shared change.
- **CAT-AC-010:** Changing or deactivating a shared product affects future availability or terms across its linked tournaments. Existing registrations retain the agreed product name, description, and amount. A new amount creates a new price record.
- **CAT-AC-011:** An admin can create, find, edit, change the price of, deactivate, reactivate and view the price history of a product that no tournament offers, without database access. Cancelling a confirmation leaves the product unchanged. A confirmed price change adds a price record, keeps the earlier record in the history and leaves existing registrations at their agreed amount. Guests and non-admin users cannot perform these operations through direct API requests.
- **CAT-AC-012:** After reactivation, the product is offered again in every linked tournament at its current price. Existing registrations still keep the product name, description and amount captured when they were created.
- **CAT-AC-008:** Explicitly closing new registrations rejects new submissions even within the date window. A full event that remains open displays a waitlist warning without claiming that form submission itself assigns waitlist status.

## Open questions

None. Tournament listing uses the existing resource, and editing rules and the notification deferral are defined above. Actual event values are configuration inputs, not unanswered product decisions.

## Deferred questions

- **CAT-Q3:** Beyond the initial single-discipline model, how should tournament categories and multi-discipline participation work?

Future category-specific capacity belongs in [CAP-Q5](capacity-and-waitlist.md#deferred-questions). Internal-event eligibility and guest visibility are already decided.

## Related specifications

[Registration](registration.md), [capacity](capacity-and-waitlist.md), [results](results.md), [Monomachia 2027](events/monomachia-2027.md).
