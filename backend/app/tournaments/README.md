# Tournament module

**Created**: 2026-10-26
**Last updated**: 2027-01-01

This module manages tournament configuration, registration, participant documents,
payment review, and cancellation. It serves Monomachia and other tournaments
through the same models and routes. Guild staff can administer every tournament.
Supabase Auth owns account identity. Tournament records live in PostgreSQL `public`.

The [tournament specifications](../../../specs/README.md#capability-index) describe
the intended behavior. This README describes the current backend contracts and
ownership. [Karlmart](../karlmart/README.md) owns shared products, orders, payments,
and refunds.

## Catalog and access

`GET /api/tournaments` returns a paginated catalog with `items`, `total`, `limit`,
and `offset`. `GET /api/tournaments/{tournament_id}` returns one tournament.
Guests and regular users can see non-internal tournaments. Guild members and
admins can also see internal tournaments. An inaccessible tournament returns 404.
An invalid token returns 401, including on routes that allow guests.

The catalog accepts a case-insensitive `name` filter. `starts_from` and `starts_to`
filter the event start by inclusive calendar dates in UTC−03:00. A tournament slug
is unique. Staff may provide it or let the application derive it from the name
and event year. Duplicate slugs return 409.

`starts_at` and `ends_at` are event timestamps. The current backend accepts a missing end date. Registration uses inclusive
`registration_opens_on` and `registration_closes_on` dates in fixed UTC−03:00.
Staff may close registration independently with `is_registration_closed`.
Each discipline has a capacity. Null means unlimited on a discipline. The tournament-level field mirrors a single discipline and returns null for multiple disciplines. `payment_due_at` is a
timestamp.

## Staff tournament configuration

Only admins can use `/api/staff/tournaments`. Guests receive 401 and signed-in
non-admins receive 403.

- `GET /api/staff/tournaments` lists all tournaments with pagination.
- `POST /api/staff/tournaments` creates a tournament with at least one discipline.
- `GET /api/staff/tournaments/{tournament_id}` reads its configuration.
- `PATCH /api/staff/tournaments/{tournament_id}` changes the fields it sends.
  An omitted field keeps its stored value. A null `slug` derives a new one.
  The last staff save takes effect.
- `DELETE /api/staff/tournaments/{tournament_id}` returns 204 on success and
  409 if any registration exists, including a cancelled registration.

Staff projections include `pix_key`. Public catalog responses do not. A duplicate
slug or a capacity below either confirmed seats or the active roster returns 409. A failed database
transaction does not publish a partial configuration. Saving configuration sends no automatic notice.

Current gaps against [catalog](../../../specs/tournaments/catalog.md#rules) and
[ADM-015](../../../specs/tournaments/administration.md#rules) include optional
end dates, permitting public events to become internal and no explicit check for
generated brackets or results before deletion. The editor converts local dates
to UTC timestamps. Direct time-zone questions to the guild by email.

Only a staff IT administrator may exceptionally remove a protected tournament
directly in the database. Foreign keys may block deletion and cascading deletes
can remove related records. Review dependencies and the effect on registration
and competition history before any such intervention.

## Registration

`POST /api/tournaments/{tournament_id}/registrations` registers the verified
account owner. The submitted email must match the current account email under
the existing normalization rule. Ownership uses the verified Supabase UUID.
The client cannot choose the owner, status, registration number, or staff safety
note.

Creation requires an open registration window. Missing window configuration,
staff closure, or dates outside the window return 409. Active duplicate owners,
normalized emails, or normalized identity documents within a tournament return
409. A cancelled registration permits a replacement.

The request includes participant details and separate declarations. Required
declarations must be JSON `true`. Image permission is independent and may be
`false`. Invalid or missing choices return 422. The server records the acceptance
time and source IP. The current acceptance contract is described below.

A new registration starts as `awaiting_payment`. Creating it or submitting a
proof does not consume a seat, even when capacity is full. Staff payment review
can later set `confirmed` or `waitlist`. Other states are
`awaiting_payment_confirmation` and `cancelled`.

The registration number has the format `T<tournament id>-<six-digit serial>-<Luhn digit>`.
It is a reference, not a credential. The tournament row lock protects allocation
of its serial number.

### Registration offerings for staff

`POST /api/staff/tournaments` accepts optional `existing_product_ids` and
`new_products` arrays. Each new product has `name`, `description`, and `amount`.
Tournament creation, product creation, prices, and links share one transaction.
Omitting both arrays creates a tournament without offerings. The tournament PATCH
contract remains unchanged.

`GET /api/staff/products` lists shared catalog products and their current BRL prices.
`POST /api/staff/products` creates a product with `name`, `description`, and an
initial `amount`, without linking a tournament. It returns 201.
`GET /api/staff/products/{id}/prices` lists every price record, newest first.
`is_current` marks the price new registrations use.
`GET /api/staff/tournaments/products` adds linked tournament IDs and names,
including internal tournaments and inactive products.
`GET /api/staff/tournaments/{id}/products` lists products linked to that event.
`POST` to that path accepts the same two arrays and adds all links atomically.
A missing tournament or product returns 404. A repeated ID or invalid input
returns 422. A duplicate link or inactive product returns 409. Nothing is committed.

`PATCH /api/staff/products/{id}` replaces name and description. `POST
/api/staff/products/{id}/prices` accepts `amount` and creates a price when the
amount differs from the current price. An unchanged amount leaves the current
price in place. `POST /api/staff/products/{id}/deactivate` makes the product
unavailable for future registrations in every linked tournament. `POST
/api/staff/products/{id}/reactivate` makes it available again at its current
price. Reactivating an active product returns 409. An inactive product cannot be
edited, repriced, or reattached through these operations.
Names and descriptions must be nonblank. Names have at most 255 characters.
Amounts are finite, nonnegative BRL decimals with up to two fractional digits
and at most ten integer digits. Unknown properties are rejected. Existing
price records and order-item snapshots are unchanged. Staff must review all
linked tournaments before applying shared changes in the interface.

`GET /api/staff/tournaments/{id}/registration-totals` returns `total` and
`confirmed_count`. Total includes every registration
status. The confirmed count here counts registrations. Use the registration summary for occupied seats by discipline. The staff registration list includes `product_name` from the order-item
snapshot or null when no snapshot exists. Guests receive 401 and authenticated
non-admins receive 403 on these staff resources.

The staff athlete list requests `GET /api/staff/tournaments/{id}/registration-summary`
once per summary load, independently of list filters. Admin access is required.
The response includes tournament and offering counts, seat availability and BRL
totals. Discipline counts are grouped separately so one purchase contributes its amount once. Each monetary metric includes a decimal string with
two fractional digits, a completeness flag and a missing-registration count.

The latest upgrade price takes precedence over the original order item amount.
The current calculation sums upgrade discounts only. Individual guild subsidies
under [SUM-005](../../../specs/tournaments/registration-summary.md#rules) are
still unsupported. A verified zero payment counts when retaining a cancelled
entry’s price with application refunds disabled. Received includes verified
payments less refunds marked completed. Returns handled entirely outside the
application do not change it.

`PATCH /api/staff/tournaments/{id}/products/{offering_id}` changes
`consumes_capacity` only before the first purchase of that offering. A later
change returns 409. New offerings default to true. Existing events need [manual discipline setup](../../../docs/runbooks/tournament-product-setup.md#existing-tournaments).

### Reading and editing registrations

`GET /api/tournaments/registrations` lists the signed-in account's registrations
across tournaments, including cancelled ones. Admins also receive only their own
registrations on this route.

`GET /api/tournaments/{tournament_id}/registrations` returns the caller's
registrations for that tournament. Admins receive all registrations with the
staff projection. `GET .../registrations/{registration_number}` permits the
owner or an admin. Other callers receive 404. Owner responses omit the staff safety
note and acceptance IP address.

Owners and admins can replace editable personal, sporting, and emergency-contact
details with `PATCH .../registrations/{registration_number}`. An omitted field
keeps its stored value. A cancelled
registration is read-only for its owner. The update does not change ownership,
status, purchased options, or acceptance evidence. Duplicate email and identity
document checks still apply. Changing a birth date can make a parental consent
form necessary.

Identity uses `identity_document_type` and `identity_document_number`. Other
participant fields include `social_name`, `state_or_province`,
`club`, `instructor_name`, `hema_experience_description`,
`hema_started_year`, `previous_tournament_count`, `hema_ratings_reference`,
and `category_or_eligibility_note`. Experience may be free text or a start year.
A HEMA Ratings reference need not be a URL. Category notes are not staff approval.

### Declarations and policy versions

Tournament reads return `acceptance_content` and `acceptance_tokens` for
`pt` and `en`. Each language's `policies.rules` and
`policies.cancellation_policy` has a `document` field. It contains
`version_id`, `original_file_name`, and the validated `content_type` when a version has been published.
An absent upload has a null `document` field.

The token covers declarations, equipment requirements, and uploaded document
descriptors. Registration requires the displayed language and token. Publication
and registration creation share the tournament lock. If the terms have changed, the API returns 409 and
the athlete must review the updated terms and confirm their choices again.

`RegistrationAcceptance` records the choices, verified user UUID, language,
server time, source IP, and references to the uploaded policy versions shown
on the form. Earlier records keep null references. Owner and staff registration
reads return `rules_version_id` and `cancellation_policy_version_id`.
Athletes can open recorded versions from the read-only declarations panel.

The registration form displays uploaded policies and requests an authorized
download when an athlete opens one. The guild approves wording outside the application under
[PRIV-012](../../../specs/tournaments/consent-and-privacy.md#rules).

### Tags

Authenticated users can read definitions at
`GET /api/tournaments/{tournament_id}/tags`. Staff create, replace, and delete
definitions under `/api/staff/tournaments/{tournament_id}/tags`. A referenced
tag cannot be deleted.

Registration creation accepts `tag_ids`. Owners can read or replace their
selection at `.../registrations/{registration_number}/tags`. Owner changes
require an open registration window and are blocked by staff closure. Staff use
the equivalent `/api/staff/` routes and can update a selection after the window
closes. Duplicate IDs and tags belonging to another tournament are rejected.

`GET /api/staff/tournaments/{tournament_id}/registrations` gives staff a summary
of registrations, selected tags, and missing parental consent. It excludes
contact details, payment data, and safety notes.

## Documents and storage

[The tournament document service](configuration/services/tournament_documents.py) manages policy
and additional files, staff publication and anonymous downloads. Public searches
and guest downloads share the same current-version and visibility checks.
Registration uploads and the tournament cover have separate access rules.

The core files capability owns `StoredFile`, `ArchivedFile`, and storage
operations. Archives retain a SHA-256 digest, archival time and available source and final URLs. Tournament services decide each file's purpose, validation, access,
and retention. There is no generic endpoint that grants access from a file ID.
Production uses private S3 storage. Local development uses Ministack. See
[decision 0008](../../../specs/decisions/0008-shared-files-and-archives.md) for
the ownership boundary.

### Tournament policy documents

`TournamentDocument` identifies a tournament document and its purpose.
`TournamentDocumentVersion` links one published version to an `ArchivedFile`.
The latest version is current. Publishing a replacement retains earlier versions
and their archived files. A tournament can have one `rules` document and one
`cancellation_policy` document. The model also permits documents without a
policy purpose. These are the additional documents described below.

Staff publish a policy version in three steps:

1. Call `POST /api/staff/tournaments/{tournament_id}/policy-documents/{purpose}/upload-url`.
   The purpose is `rules` or `cancellation_policy`.
2. Upload the file to the returned URL with the required headers.
3. Call `POST /api/staff/tournaments/{tournament_id}/policy-documents/{purpose}`
   with the returned `storage_key` and an `original_file_name`.

The staging key is bound to the staff account, tournament, and purpose. The
service checks file type and size before archiving. It accepts PDF, JPEG, and
PNG files up to 10 MiB. Publishing makes the staff-selected upload current.
An empty file or invalid staging key returns 422. An oversized file returns 413,
and an unsupported type returns 415. Storage failures return 503. A rejected
replacement leaves the prior version current. If the commit outcome is unknown,
the service retains the candidate archive for reconciliation.

`GET /api/tournaments/{tournament_id}/policy-documents` returns current policy
versions. `GET /api/tournaments/{tournament_id}/policy-documents/{purpose}/{document_id}/download-url`
returns a short-lived signed GET URL for the specified **version ID**. Both
routes enforce catalog visibility. A hidden tournament or an ID outside the
requested tournament and purpose returns 404. The browser downloads the bytes
directly from object storage and offers a retry if that request fails.

Guests see a narrower view. Tournament reads omit private policy files for them. They list only policy documents that are current and
public, and they download only the current version of such a document. Anything
else returns an omitted entry or 404. Signed-in viewers keep the access above,
including earlier versions. See [public documents](#public-tournament-documents).

The staff form saves tournament facts separately from policy publication.
Staff can enable refunds on a saved tournament with a published cancellation
policy. Create the tournament first, then publish the policy before enabling
refunds.

### Additional tournament documents

Staff request a staged upload from
`POST /api/staff/tournaments/{tournament_id}/documents/upload-url`. They upload
the file to the signed URL and publish with
`POST /api/staff/tournaments/{tournament_id}/documents`. The request includes
`title`, `storage_key`, and `original_file_name`. File limits match policy
uploads. Additional documents do not participate in registration acceptance.

Signed-in viewers can list them at `GET /api/tournaments/{tournament_id}/documents`
and obtain a signed GET URL for an exact version from
`GET /api/tournaments/{tournament_id}/documents/{version_id}/download-url`.
Both routes enforce tournament visibility.
Guests get 401 from both routes, even for a public document. They use the
[public documents API](#public-tournament-documents) instead.

### Public tournament documents

Every `TournamentDocument` has `is_public`. It defaults to `false`, and the
migration leaves existing documents private. It applies to policy documents and
additional documents alike. Staff change it with the update route below.

`PATCH /api/staff/tournaments/{tournament_id}/documents/{document_id}` takes a
JSON body with `title`, `is_public`, or both. Unknown fields, `null` values, an
empty body, a blank title, a title over 200 characters, and a non-boolean
`is_public` return 422. Both changes apply together. A rejected request changes
neither. A non-admin gets 403, a guest gets 401, and a removed or unknown
document gets 404. The response is the document read, which includes
`is_public`. Replacing a file keeps `is_public`. Removing a document hides it and sets `is_public` to `false`.
Republishing a removed policy restores the same document, still private until
staff make it public again. Earlier versions and acceptance evidence are never deleted.

Two anonymous routes serve public documents. Guests and signed-in users get the
same results. Neither route needs a token.

`GET /api/tournament-documents` lists documents. Query parameters:

| Parameter | Rule |
| --- | --- |
| `name` | Optional, 1 to 200 characters. Case-insensitive substring match on the title. |
| `limit` | 1 to 100, default 20. |
| `offset` | 0 or more, default 0. |

The response mirrors the tournament list. It is ordered by tournament start,
tournament ID, then document ID. `total` counts every match, before paging.

```json
{
  "items": [
    {
      "document_id": 12,
      "tournament_id": 3,
      "tournament_name": "Monomachia 2027",
      "title": "Venue Map",
      "purpose": null,
      "original_file_name": "venue.pdf",
      "content_type": "application/pdf",
      "size_bytes": 48211
    }
  ],
  "total": 1,
  "limit": 20,
  "offset": 0
}
```

`purpose` is `rules`, `cancellation_policy`, or `null` for an additional
document. A list contains a document only when it is current, public, and in a
tournament that is not internal. Internal tournaments never appear, even for
staff, because this is a public API. Invalid parameters return 400.

`GET /api/tournament-documents/{document_id}/download-url` takes the
`document_id` from the list, not a version ID. It returns the signed GET URL of
the current version, in the same shape as other download routes:

```json
{ "download_url": "https://...", "content_type": "application/pdf", "expires_in_seconds": 900 }
```

An unknown, private, removed, or internal-tournament document returns 404.
Making a document private stops new links at once. A link already issued stays
valid until it expires. Landing builds the list from the first route and opens
files from the second.
Landing calls both routes cross-origin. The backend CORS list allows the
landing names from [DEP-004](../../../specs/platform/deployment.md#shared-rules).

These routes read only tournament documents and their archived files. They never
reach registration documents, payment proofs, or parental consent forms.

### Registration documents

`TournamentRegistrationDocument` associates a `StoredFile` with a registration.
Its types are `parental_consent_form` and `payment_proof`. A registration can
have one parental consent form and multiple retained payment proofs. Each
submission uses a separate stored file.

The upload policy in `services/document_uploads.py` accepts PDF, JPEG, and
PNG up to 10 MiB. The service validates the permanent copy before attaching it.
Registration changes, file metadata, and the document association commit
together. On database failure, the service removes the newly promoted object.
Authorized download routes return short-lived URLs. They do not stream file bytes.

For a minor, the owner requests
`POST /api/tournaments/{tournament_id}/registrations/parental-consent-form/upload-url`,
uploads the file, and supplies the staging key and original filename when
creating the registration. Adults do not submit this form.

An owner whose existing registration needs a form can use the same upload URL,
then call `POST .../registrations/{registration_number}/parental-consent-form`
with its staging key and filename. The service checks ownership, age, and existing
evidence. Submission does not change registration status. The owner or an admin
can request a download URL with `GET .../registrations/{registration_number}/parental-consent-form`.
Other participants receive 404.

## Payment and proof review

A registration selects a `TournamentProduct`. Its order item records the selected
product and price. Tournament payment settings optionally store a `pix_key`.
A blank key creates no settings row. The public catalog does not expose the key.

The owner reads `GET .../registrations/{registration_number}/payment` for the
purchased price, verified payment total, deadline, optional Pix key, latest proof
metadata and proof history. A signed-in user other than the owner receives
404, even with admin access. An absent key is returned as null.

The owner requests `POST .../payment-proof/upload-url`, uploads using its
required headers, then submits `storage_key` and `original_file_name` to
`POST .../payment-proof`. The optional filename supplied when requesting the URL
also determines the extension retained in storage keys. A first valid proof sets
`awaiting_payment_confirmation`. Replacement is allowed while awaiting payment
or confirmation. Confirmed and waitlisted owners can submit additional
proofs. Cancelled registrations reject new uploads. The owner download route
`GET .../payment-proof` defaults to the latest proof. Supply `document_id`
to open an earlier proof belonging to the same registration.

### Staff review

`GET /api/staff/tournaments/payment-reviews` lists pending reviews across
tournaments. It supports pagination and an exact `registration_number` filter.
Before the first approval, the queue includes only the newest proof if undecided.
After approval, every later undecided proof is listed individually. Pending
proofs remain reviewable after cancellation. The queue omits contact details,
identity document numbers, safety notes and storage fields.

`GET /api/staff/tournaments/payment-reviews/{registration_number}` returns the
staff registration projection, price, deadline, capacity, proof history,
parental form metadata, and review history. A staff member can request a
short-lived URL for a proof or parental form at
`GET .../payment-reviews/{registration_number}/documents/{document_id}/download-url`.
Mismatched documents return 404. Storage failures return 503. Staff routes
require admin access.

Staff submit a decision with
`POST /api/staff/tournaments/payment-reviews/{registration_number}/decisions`.
The request identifies the displayed `document_id`. Approval requires
`requirements_checked=true` and a nonnegative finite BRL `amount_received` with
at most two decimal places. Rejection requires a nonblank reason and no amount.
The amount received can differ from the purchased price. The server records the
actor and time.

Stale or repeated decisions return 409. Initial approval of an active minor’s
registration also requires a parental form, and returns 409 without one.
Payment deadlines and closed registration windows do not prevent review.

Approval records the review, payment, association, and participation outcome in
one transaction. For an active registration, initial approval confirms an
exempt offering or checks capacity for each selected discipline. A mixed result keeps the overall status on the waitlist until every selection is confirmed. Staff must identify the discipline when more than one entry is waiting.
Initial rejection returns it to `awaiting_payment`. Additional approvals add
receipts without changing participation. Additional rejections preserve the
original approval. Discounts come from complimentary upgrade decisions.
A new proof clears the current rejection projection while retaining its history.
A cancelled registration stays cancelled when its pending proof is reviewed.

The response includes the review, registration status, and notification result.
The service attempts applicable Portuguese notices after commit. A delivery failure
does not undo the decision. Templates live in
[`templates/email_notifications.py`](templates/email_notifications.py).
Supabase manages account email templates separately. See the
[Auth email runbook](../../../docs/runbooks/supabase-auth-email-ses.md).

## Cancellation and refunds

`POST .../registrations/{registration_number}/cancel` lets staff cancel a
registration. The owner can cancel when `refunds_allowed` is true. Repeated
cancellation or unavailable self-service returns 409. Cancellation releases an
occupied seat and preserves the order, proof, and payment evidence.

For an eligible tournament, a verified payment creates a refund obligation for
the full amount received. Its deadline is the tenth weekday after cancellation
in UTC−03:00, ignoring holidays. A receipt without the required approved proof
association must be reconciled before cancellation. A pending proof can still
be reviewed after cancellation. Approval records the payment without restoring
participation and creates a refund obligation when applicable.

The owner or staff can read `GET .../registrations/{registration_number}/refunds`.
The obligation list is empty when no refund is owed. Staff list outstanding obligations at
`GET /api/staff/tournaments/refunds`, with pagination and an optional exact
registration number.

After transferring the full amount outside the application, staff record the
actual offset-aware `completed_at` with
`POST /api/staff/tournaments/refunds/{refund_id}/complete`.
The service rejects a missing or completed obligation and a timestamp outside
the interval from cancellation to the current time. It records the actor and
attempts an email after commit. Turning refund eligibility off does not remove
existing obligations.

## Registration upgrades

Owners list eligible targets and create or read upgrade requests under their
registration. Staff applies a paid or complimentary upgrade with
`POST /api/staff/tournaments/{tournament_id}/registrations/{registration_number}/upgrade`.
The command takes the expected registration version. Repeated decisions are
rejected as stale. Paid decisions check verified order payments and prior discounts.
Complimentary decisions include `expected_price_amount` and `expected_received` from
the reviewed preview. A changed price or verified total rejects the decision.
See [decision 0012](../../../specs/decisions/0012-registration-upgrades-and-no-downgrades.md)
for target and financial rules.

## Bracket persistence

Follow the [tournament hierarchy](../../../docs/tournament-model.md#tournament-hierarchy) and [application vocabulary](../../../specs/taxonomy.md#application-vocabulary). A tournament is a competition. Keep `Competition` out of model prefixes and suffixes. A phase groups rounds. A round groups matches. A match records an ordered list of `exchanges` as `MatchExchange` rows.

The discipline defines `max_exchanges_per_match`. A value in `max_exchanges_per_match_by_phase` overrides it for that phase. Publication freezes the effective limit on the round. `Round.pairing_audit` holds the Swiss draw evidence and authorization history. Match rows identify the actual opponents.

Keep bracket and Arena error identifiers stable in English for translation. The shared exception handlers return 409 when the bracket state blocks a change
and 422 when the request content is wrong. A missing round, match, athlete, phase
or tie-break returns 404. They mark a rematch decision with `PAIRING_AUTHORIZATION_REQUIRED`. The application explains the conflict in the selected language.

Staff send and receive `bracket_settings` on the tournament API. The
shared `TournamentBracketSettings` stores `qualification_format` and
`finals_format`. A value of `none` skips the phase. Both club preferences
default to false and apply across disciplines. Each discipline carries its
own `competitor_capacity`. Its `TournamentDisciplineRules` stores scoring
and match limits. Payment review, the waitlist and registration summaries
report capacity and occupancy in `disciplines`.
Monomachia's four-finalist pairing schedule lives in
`brackets/services/pairing/monomachia.py`. Qualification and finals in every
tournament use its `FINALIST_COUNT` of four.
The bracket routes use `/brackets/{discipline}` and the nested JSON
projection used by the frontend.

Tournament settings and bracket responses use `disciplines` for the
collection and `discipline` for each slug. Staff filter
`/api/staff/tournaments/{tournament_id}/competitor-candidates` with the
`discipline` query parameter. The old `modality` filter returns 400.
Browser links also use `discipline`. The earlier names are not supported. A link
with only the old `modality` parameter falls back to the first discipline.

Each configured discipline has its own capacity and at most one bracket.
See the [model map](../../../docs/tournament-model.md) for registration and roster counts. A competitor is a snapshot of a
person entered in that bracket. The competitor `id` is the identifier used by
matches, byes, and first blood. The snapshot stores the event-local name,
club, experience, optional discipline entry link, optional account `user_id`,
and active flag. Saving bracket settings inserts
any missing catalog discipline slugs.
Matches use their integer primary key in staff actions and result views.
`display_order` preserves the draw order across pairing edits.
`round_arena_id` links the match to its optional assignment. The response
shows the assigned Arena number.

Reserved Swiss pairings live in `swiss_plan_pairings`. Those rows are not official matches.
A null opponent marks the reserved bye. An early qualification finish is
recorded with an actor and timestamp on the bracket.

Before the first draw, a null `qualification_round_count` keeps the
default responsive to capacity changes. The staff response previews that
default in `qualification_round_count`. It supplies `configured_round_count` for the reset
control when staff have entered an override. The first draw records the
effective target in both `qualification_planned_round_count` and
`qualification_round_count`. Later edits change only `qualification_round_count`.
Closed qualification rounds determine the completed count. The published ranking is
`competitors.final_position`. The pairing audit remains JSON on the
qualification round and is checked against `brackets/schemas/pairing_audit.py` before save.
Standings are calculated from confirmed results.

Sporting configuration and competitor entry stay editable until the tournament
is finished. A discipline that already has a bracket cannot be removed.
Published rounds freeze scoring, control points, exchange limits, policy version and duration,
including tie-break rounds. A competitor who has not appeared in a
published round stays off the public roster. Qualification-only results
keep withdrawn competitors readable after publication. Confirmed match
results stay locked.

## Competition routes

All paths start with `/api/staff/tournaments/{tournament_id}`. `B` is
`/brackets/{discipline}`.

| Route | Input besides `revision` | Result |
| --- | --- | --- |
| `GET B` | No body | Bracket |
| `PATCH B` | `qualification_round_count` | Bracket |
| `POST B/competitors` | `name`, `club`, `experience`, optional identity document | Bracket |
| `POST B/competitors/batch` | `competitors` | Bracket |
| `POST B/competitors/import-registrations` | `pass_ids`, `registration_ids` | Bracket |
| `PATCH /competitors/{competitor_id}` | `active` | Bracket |
| `POST B/qualification-rounds` | Arena selection, `pairing_seed`, `allow_rematches` | Bracket |
| `POST B/finish-qualification` | `confirm_early_finish` | Bracket |
| `POST B/finals` | Arena selection, `resolved_ids` | Bracket |
| `POST B/tie-breaks` | `phase` (`final_ties` or `tag_ties`), Arena selection | Bracket |
| `POST /tie-breaks/{tie_break_id}/resolve` | `competitor_ids`, `confirm_resolution` | Bracket |
| `POST /rounds/{round_id}/edit-pairings` | `pairs`, `bye`, `allow_rematches` | Bracket |
| `POST /rounds/{round_id}/publish` | `publication_authorized` | Bracket |
| `POST /rounds/{round_id}/close` | None | Bracket |
| `POST B/publish-results` | `resolved_ids` | Bracket |
| `POST B/phases/{phase}/invalidate` | None | Bracket |
| `GET /matches/{match_id}` | No body | Match |
| `POST /matches/{match_id}/start` | None | Match |
| `POST /matches/{match_id}/record-result` | `exchanges`, `outcome`, `confirmed`, `video`, `publication_authorized` | Match |
| `PATCH /matches/{match_id}` | `video`, `publication_authorized` | Match |
| `POST /matches/{match_id}/reopen` | None | Match |
| `POST /matches/{match_id}/restart` | None | Match |
| `POST /matches/{match_id}/penalties` | Card for one athlete | Match |
| `POST B/penalties` | Card outside a match, with its `phase` | Bracket |
| `PATCH /penalties/{penalty_id}` | `deduction`, `reason`, `issued_at` | Bracket |
| `DELETE /penalties/{penalty_id}` | None | Bracket |

Arena selection is `arena_count` or `arena_numbers`. Request bodies reject unknown fields. A manual or batch competitor may include `identity_document_type` and `identity_document_number`, both or neither. It only finds or creates the athlete and is never returned. A penalty update changes only the fields
it sends. Its athlete, card color, match and phase cannot change.

Every change locks the tournament and checks the revision. A retry with the old
revision returns 409, so it cannot apply twice. Read the resource again before
retrying.

## Code and persistence boundaries

`configuration/` owns event settings and documents. `offerings/` owns event product
options. `registrations/` owns participant registrations, discipline entries, and
upgrade records. `payments/` owns tournament payment review and proof-payment
associations. `brackets/` owns bracket workflows and records. The shared
`Tournament` model remains at the module root. The [model map](../../../docs/tournament-model.md#current-model)
shows the relationships and ownership boundaries.

Each area exports its own models. `models/__init__.py` also collects them so
Alembic can load all tournament tables.

Each area keeps its workflows in `services/`. Request and response contracts are
in `schemas.py` or `schemas/`.

Within `brackets/services/`:

- `roster/` prepares competitors, decides eligibility, and applies import and
  attendance actions.
- `pairing/` holds the Swiss and final pairing algorithms. They do not change
  bracket state.
- `phases/` changes state for qualification rounds, finals, and tie-breaks. It
  also discards later phases.
- `matches/` owns scoring, penalties, walkovers, and round and match actions.

`changes.py` keeps the tournament lock, revision check, and transaction around
the selected change. The `changes.py` modules in `phases/`, `matches/` and
`roster/` call it, as does `phases/round_changes.py`. `resources.py` finds the
discipline that owns a round, competitor, tie-break or penalty. Penalty writes
are the exception. `matches/penalties.py` owns its own lock, revision check, and
commit. `store.py` maps bracket state to
the database records. `publication.py` withdraws published results.

`routers/__init__.py` assembles the routes. `routers/anonymous.py` owns catalog
and policy-document reads available to guests, including public document
discovery and download routes. `routers/authenticated.py` owns
signed-in registration and participant-document routes. `routers/staff.py` owns
staff configuration, policy publication, and staff workflows. Each staff route
requires admin access. `routers/brackets/` exposes bracket workflows, split into
`anonymous.py` and `staff.py`. Services also enforce record-level rules.

Tournament services own registration, proof review, and their associations.
Karlmart owns shared payment and refund facts. Payment review and cancellation
lock the tournament and registration in the same order and commit related facts
in one transaction. See the [payment rules](../../../specs/tournaments/payments-and-confirmation.md#rules),
[decision 0009](../../../specs/decisions/0009-shared-payments-and-domain-associations.md),
and [decision 0010](../../../specs/decisions/0010-database-functions-trigger-and-procedures.md).

Alembic manages the application schema. The initial revision replaced an earlier
development schema and has no upgrade path from it. See the
[migration notes](../../../docs/database-migrations.md) before applying or resetting
migrations. Supabase-managed `auth` objects are outside this history.
