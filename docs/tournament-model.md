# Tournament model and feature map

**Created**: 2026-12-23
**Last updated**: 2026-12-23

Source review of `c42f54e`. The first three graphs describe the branch. The last graph is a design proposal. The [specifications](../specs/tournaments/competition.md) own behavior and the [gap register](implementation-gaps.md) tracks follow-up work.

**Keep the split between buying a place and entering a bracket. Change how the engine saves a match first.** A score edit currently replaces the rows for every phase of that bracket. Stable match and round identities would give cards, corrections and publications a reliable record to refer to.

## Current model

The graphs cover all 25 [tournament models](../backend/app/tournaments/models). Solid arrows point from a referenced record to a record that references it. Repeated nodes connect the graphs. Dotted arrows show application relationships without a foreign key. Karlmart owns commerce records and core owns stored and archived files.

### Event, registration and evidence

```mermaid
flowchart TD
  StoredFile --> ArchivedFile
  ArchivedFile -->|cover| Tournament
  Tournament --> TournamentDocument
  TournamentDocument --> TournamentDocumentVersion
  ArchivedFile --> TournamentDocumentVersion
  TournamentDocumentVersion -->|rules or cancellation policy| RegistrationAcceptance
  Tournament --> TournamentProduct
  Tournament --> TournamentRegistration
  TournamentProduct -->|current offering| TournamentRegistration
  TournamentRegistration --> RegistrationAcceptance
  TournamentRegistration --> TournamentRegistrationDocument
  StoredFile --> TournamentRegistrationDocument
  Tournament --> TournamentTag
  TournamentTag --> RegistrationTag
  TournamentRegistration --> RegistrationTag
  Tournament --> TournamentPaymentSettings
```

An offering links a product to one event and says whether it consumes capacity. Registration holds the participant's details and status. The waitlist is a registration status. Tags are scoped to the same tournament through both references. An event document has archived versions. A participant upload is a guardian form or payment proof. The two kinds of document have different owners and audiences.

### Purchases, upgrades and receipts

```mermaid
flowchart LR
  Product --> TournamentProduct
  Product --> Price
  Price --> OrderItem
  Order --> OrderItem
  OrderItem --> TournamentRegistration
  TournamentRegistration --> RegistrationUpgradeRequest
  TournamentRegistration --> RegistrationUpgradeEvent
  RegistrationUpgradeRequest -->|optional| RegistrationUpgradeEvent
  TournamentProduct -->|source and target| RegistrationUpgradeRequest
  TournamentProduct -->|source and target| RegistrationUpgradeEvent
  Price --> RegistrationUpgradeRequest
  Price --> RegistrationUpgradeEvent
  TournamentRegistration --> TournamentRegistrationDocument
  TournamentRegistrationDocument --> PaymentProofReview
  PaymentProofReview --> PaymentProofPayment
  Payment --> PaymentProofPayment
  Order --> Payment
  Payment --> Refund
```

The original purchase, current offering and upgrade history answer different questions. A review decides one proof. A payment records money received. An upgrade event can record a discount. Registration cancellation, financial refund and withdrawal during a match are three separate actions.

### Competition

```mermaid
flowchart TD
  Tournament --> TournamentDiscipline
  Discipline --> TournamentDiscipline
  TournamentDiscipline -->|zero or one| Bracket
  Bracket --> Competitor
  TournamentRegistration -->|optional source| Competitor
  Bracket --> Phase
  Phase --> CompetitionRound
  Bracket --> SwissPlanPairing
  Competitor -->|A and optional B| SwissPlanPairing
  Competitor -->|optional bye| CompetitionRound
  CompetitionRound --> Match
  Competitor -->|A, B and optional first blood| Match
  Match --> MatchExchange
  Tournament --> TournamentArena
  TournamentArena -. selected details .-> RoundArena
  CompetitionRound --> RoundArena
  RoundArena -. number within round .-> Match
```

- **Discipline** identifies a sport. **TournamentDiscipline** configures it for an event. **Bracket** is its sporting run. A tournament may have multiple disciplines. A configured discipline can exist before anyone prepares its bracket.
- **Competitor** captures the name, club and experience used in one bracket. A confirmed registration is one source. Manual and CSV competitors can have neither an account nor a registration. The same registration can enter different brackets. There is no shared tournament identity for an external athlete across brackets.
- **Phase** groups qualification, finals or the tie-breaks for either. A phase row appears when it has rounds. A **SwissPlanPairing** is evidence of a possible remaining schedule. It never reserves a published match for spectators.
- **CompetitionRound** holds the draw audit, optional bye, publication and closure flags, and some scoring settings. **RoundArena** retains selected judge details. A match refers to an Arena by number within the round. Its competitors and the bye are separate references. Those foreign keys alone cannot guarantee that every athlete belongs to the same bracket.
- **MatchExchange** records each action. **Match** stores scores, first blood, confirmation, outcome and combined deductions by side and color. Standings are calculated. Final publication writes positions on competitors.

## How the features use the model

| Feature | Current path through the system |
| --- | --- |
| Event setup and discovery | [Tournament UI](../frontend/src/features/tournament/api) and [bracket UI](../frontend/src/features/brackets/api) use catalog, administration, cover, documents, products, tags, Pix and [bracket settings](../backend/app/tournaments/services/bracket_settings.py). Date visibility and sporting completion are different checks. |
| Registration and communication | [Registration services](../backend/app/tournaments/services) check windows, capacity and identity, assign numbers and record acceptances and uploads. Proof review, waitlist, upgrades, cancellation and summaries use registration and Karlmart facts. Recipient selection and notifications connect to [messaging](../backend/app/messaging). No messaging table owns the roster. |
| Prepare competitors | [Roster UI](../frontend/src/features/brackets/components/competition-roster.tsx) offers manual, CSV and [registration import](../backend/app/tournaments/services/competition_registrations.py). Import checks confirmation, tournament and selected offering. It misses the capacity-consuming flag. Known registrations are skipped on reimport. |
| Draw and publish | [Swiss pairing](../backend/app/tournaments/services/swiss_pairing.py) considers prior opponents and produces a draw and feasibility evidence. [Arena allocation](../backend/app/tournaments/services/arena_allocation.py) assigns matches. Publishing exposes the schedule. Closing requires confirmed matches and counts the bye in standings. |
| Score and advance | [Match editor](../frontend/src/features/brackets/components/match-detail.tsx) sends ordered exchanges. [Sporting calculations](../backend/app/tournaments/services/bracket_competition.py) recompute scores and first blood. Saved provisional scores are visible in published rounds. Only confirmed matches count for ranking. Qualification can feed tie-breaks and a four-person final. Qualification-only publication also exists. |
| Consult results | The [competition router](../backend/app/tournaments/routers/bracket_competition.py) builds staff and viewer responses. Viewers receive published rounds and participating athletes without pairing audits or judge details. The [query hook](../frontend/src/features/brackets/hooks/use-competition.ts) refreshes the viewer response every ten seconds. |

### What happens when staff change a video

1. The client sends the bracket revision. The router locks the tournament, loads its discipline settings and bracket state, then checks the revision.
2. The video action changes one match. Like a scoring action, it calls [save_competition_state](../backend/app/tournaments/services/competition_store.py). The store refreshes the Swiss plan and roster, saves final positions and calls `_replace_phases`.
3. The store deletes exchanges, matches, round Arenas, rounds and phases for that bracket and inserts them again. The match's public ID survives this edit. Its database ID can change. An unrelated match can also get a new ID.
4. The router increments the bracket revision and reloads the state. That revision detects stale edits. It cannot recover a previous score or identify who changed it.

A regression check for a different save strategy is simple. Edit one video, then compare the database IDs and values of every untouched round, match and exchange. Keep them stable. A stale staff submission must still fail without losing the accepted change.

## Which gaps affect storage?

These are design estimates for the [recorded gaps](implementation-gaps.md), with additional findings marked below. A durable fact needs to survive reload. That does not imply a separate table for every fact.

| Area | Model impact | What to retain or reuse |
| --- | --- | --- |
| [Catalog](../specs/tournaments/catalog.md) and administration | Change | Record an internal start independently of scheduled dates. Require an end date after checking existing nulls. Derive conclusion from dates or all configured brackets publishing. Visibility restrictions, deletion guards and club/city search use existing data. |
| Roster and Swiss target, TC-004–007/011/027 | Mostly logic | Use capacity and offering eligibility already stored. Remove the roster ceiling separately from the valid 60-Arena limit. Keep the initial target when staff change it. Current target fields can be overwritten. Explicit local name overrides need provenance if refresh is supported. |
| Pairing and judges, TC-028–031 | Change | Store two independent tournament preferences. Keep rematch authorization in draw evidence. Same-club minimization is calculation logic. TC-008 also allows an Arena name, absent from both Arena models. |
| Scoring and publication, TC-014/024–026 | Change | Store a discipline exchange limit and phase override. Freeze effective limit, control points and policy identity alongside duration and target values. Control settings exist, but settings read shared scoring from the first discipline and write it to all. Both editor and scorer hardcode three and seven. |
| Cards and interruptions, TC-033/034 | Change | Record individual decisions with athlete, effect and applicable phase or match. Distinguish a pending deduction from its application. Extend the outcome constraint beyond normal and absence. Separate future eligibility from the match decision. An 8–5 leader can lose by black card while the score remains 8–5. |
| [Ties and tags](../specs/tournaments/events/monomachia-2027.md), MONO-017–019 | Mixed | Overtime can reuse ordered exchanges and seconds. Persist tag membership for external entrants and the purpose, affected group and manual resolution of decisive ties. One phase per bracket and kind cannot by itself distinguish overlapping tag contests. Derive tag standings without an award table. |
| [Corrections](../specs/tournaments/results.md), TC-019/020 and RES-010 | Change | Retain prior confirmed results and exchanges, actor, reason and time. Track affected decisions under review and distinguish superseded final publications. One current position per competitor cannot preserve a prior podium. |
| Clock, TC-032, deferred | Change when implemented | Exchange seconds and an expiry flag cannot restore a running or paused clock. Persist elapsed time and a running start instant or equivalent. |
| [Initial subsidy](../specs/tournaments/payments-and-confirmation.md), PAY-018 | Change | Keep the approved amount and staff decision separately from cash and upgrade discounts. [Upgrades](../backend/app/tournaments/services/registration_upgrades.py) and [summaries](../backend/app/tournaments/services/registration_summary.py) must count the grant once. |
| Proofs, cancellations and waitlist | Mostly logic | Use existing proofs, reviews, receipts, refunds and registration status for separate views, cancellation without refund and confirmation notices. Persist replacement explicitly only if ordering and review history cannot identify it. |
| [Consent](../specs/tournaments/consent-and-privacy.md) and pass upgrades | Mostly logic | Birth date, offering, guardian upload and document references exist. Apply entry checks on upgrade. Under PRIV-003 the [declaration text](../backend/app/tournaments/services/registration_acceptances.py) comes from current content. Retaining exact earlier wording needs durable evidence if wording changes. No new participant acceptance step is implied. |
| Navigation, sign-in, disclosure copy, errors, wording, wireframes and simpler forms | No tournament schema change identified | Use existing event identification and permissions plus the start signal above. Diagnostics and the mascot switch belong outside sporting records. |

### Differences from the earlier gap review

[Late addition tests](../backend/tests/tournaments/test_competition_external_roster.py) and [lifecycle tests](../backend/tests/tournaments/test_competition_lifecycle.py) cover adding after round generation, hiding late entrants until publication, retaining published scoring and duration, and protecting started disciplines. The router restricts **changing activity** separately from **adding** a competitor. The remaining roster and settings gaps are narrower than a blanket lock or missing snapshot.

## Proposed boundaries

Keep one application and one tournament domain. These are responsibilities for local modules, not new services to deploy. Dashed links describe proposed additions.

```mermaid
flowchart TD
  Registration -->|optional import| Roster
  External[Manual or CSV] --> Roster
  Setup[Discipline and phase settings] --> Draw[Pairing and Arena allocation]
  Roster --> Draw
  Draw --> Round[Published round]
  Setup -. effective rules .-> Round
  Round --> Scoring[Match and exchanges]
  Roster -. athlete .-> Sanctions[Individual sanctions]
  Sanctions -. match effect .-> Scoring
  Sanctions -. phase effect .-> Standings
  Scoring -->|confirmed outcome| Standings
  Standings --> Decisions[Qualification and ties]
  Decisions -. approved order .-> Publication[Final publication history]
  Scoring -. prior result and reason .-> Review[Correction review]
  Review -. affected decisions .-> Decisions
```

1. **Stabilize writes before adding history.** Move action orchestration and transaction ownership out of the router. Separate audience projection from mutation. Keep the existing revision check and lock while moving video and scoring to targeted writes. Ensure subsequent draw and roster saves also preserve existing records before attaching history. Keep whole-bracket reads for calculations where useful.
2. **Give settings a clear lifetime.** Separate tournament preferences, discipline defaults, phase overrides and published round values. A phase override must exist before its first draw. The current phase rows only exist with rounds. Let the draft preview and publication use the same effective rules. Use the published values during corrections.
3. **Separate scoring from ranking and progression.** Scoring answers what happened in the match. Ranking applies the confirmed outcome, byes and phase deductions. Progression resolves who advances. Keep [Monomachia policy](../backend/app/tournaments/services/monomachia.py) explicit. The four-finalist schedule and the ranking formula in the shared engine should not silently define every event. The model permits formats the router cannot run, including elimination.
4. **Name separate decisions separately.** A round is published when its draw is released. Bracket `published` currently signals round publication. Bracket `completed` signals final results publication. Prefer explicit concepts such as “has published rounds” and “final results published”. Keep catalog conclusion separate. Use discipline and exchange in new domain code. Preserve existing `modality` and `assaults` contracts until callers move together.
5. **Decide identity scope before adding another athlete model.** If the same external athlete must share tags, capacity or a disqualification across disciplines, introduce a tournament participant with one entry per bracket. Otherwise keep the current competitor and optional registration link. Matching names and clubs cannot establish identity.

The next design question is whether an external athlete entered in two disciplines occupies one tournament place and shares disciplinary eligibility across both. The current model only knows two bracket entries. This question does not block safer saves or published scoring settings.
