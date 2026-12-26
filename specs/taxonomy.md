# Taxonomy

**Created**: 2026-11-01
**Last updated**: 2026-12-25

These names are the shared vocabulary for the rest of the specifications.

## Application vocabulary

| Term | Meaning |
| --- | --- |
| Account sign-up | Creating an account to sign in. It grants no tournament place or guild membership. |
| Guild | The organization is the guild. Its administrative area is the guild panel. Staff refers to people with administrative access |
| Competition | General term for organized sporting contests. A tournament is one kind of competition. |
| Tournament | The event people register for. It can host several disciplines. |
| Tournament registration | A participant’s entry for one event and offering, identified by a registration number. Participation may be competitive or noncompetitive. |
| Product | A reusable registration option with a name, benefits and price. |
| Offering | A product available for a specific tournament. |
| Confirmed place | A confirmed seat in one discipline. |
| Waitlisted | Payment is approved but the participant has no confirmed seat in that discipline. |
| Discipline | An activity contested at a tournament, such as longsword. An event can include several disciplines. |
| Tournament discipline entry | A registration’s selection of one discipline, with its own seat status. |
| Competitor | A person entered in a discipline’s bracket. Staff can enter competitors without accounts or registrations. A noncompetitive registration alone cannot supply a competitor. |
| Club | The athlete’s sporting group, also called a school or team. |
| Phase | A part of a discipline’s bracket, such as qualification or finals. Each can have a separate tie-break phase. |
| Round | One numbered group of matches in a phase, possibly with a bye. Numbering starts again in each phase. |
| Match | One contest between two competitors. Use *match* in English and *luta* in Portuguese. A source may call a match a *bout*. |
| Exchange | One recorded action within a match. Use *exchange* in English and *assalto* in Portuguese. Every recorded exchange counts toward the limit, including doubles, afterblows, inconclusive actions and ringouts. |
| Ruleset | Scoring, duration, and ending conditions for matches in a tournament discipline |
| Bracket | The arrangement of phases, rounds, pairing, standings, and advancement for one tournament discipline. Use *bracket* in English and *chave* in Portuguese. Do not name parts of a tournament *competition*, because the tournament is itself a competition |
| Arena | A competition area with a required number and optional name. Use Arena in product copy. Matches are balanced across selected Arenas under [TC-008/009](tournaments/competition.md#arenas-organization-and-calls) |
| Check-in | Staff verify who will compete while preparing the first-round roster. No separate attendance mark is required. |
| Organizer / match staff | Operational functions of guild staff (admins). They do not introduce authorization roles or event-specific or match-specific grants |
| Parental consent form | The guardian form signed by a minor competitor’s legal guardian. See [PRIV-010](tournaments/consent-and-privacy.md#rules). |
| Stored file | A file held by the application. Its purpose determines who can access it. |
| Archived file | A preserved version of a file, such as the rules a participant accepted. |
| Registration document | A document submitted for a particular registration and purpose. |
| Acceptance | The participant’s recorded agreement to the applicable declarations and documents. See [PRIV-003](tournaments/consent-and-privacy.md#rules). |
| Payment and refund | Money received and money returned. Withdrawal changes participation independently of refund eligibility. |
| Awaiting payment | The participant still needs to pay. Generating a future gateway QR code leaves payment in this state |
| Awaiting payment confirmation | Proof has been submitted and awaits staff review. |
| Payment confirmed | Staff verified receipt. A competitor may still be waitlisted. |
| Payment verification | The staff workflow. Staff approve payment or reject the uploaded proof. Use payment proof review for the staff record and its history |
| New proof needed | The participant-facing label when staff reject the current proof and a replacement can be uploaded |
| Processing | Reserve this payment label for a future gateway that explicitly reports processing |

See the [tournament hierarchy](../docs/tournament-model.md#tournament-hierarchy) for a worked example and model names.

Use *registration* for entering a tournament and *sign-up* for creating an account. Keep historical names when quoting earlier records. See [file ownership](decisions/0008-shared-files-and-archives.md), [payment ownership](decisions/0009-shared-payments-and-domain-associations.md) and [database boundaries](decisions/0010-database-functions-trigger-and-procedures.md) for architectural constraints.

## Local and cloud

Local development runs on a developer’s computer. Both cloud environments, `dev` and `prod`, use production builds. See [architecture](architecture.md#application-boundaries) for hostnames and stack details.

## What production means

*Production* alone means `prod`. Use *production build* or *production mode* when describing how software runs in either cloud environment.
