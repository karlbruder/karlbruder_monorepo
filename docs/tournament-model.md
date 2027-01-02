# Tournament model and feature map

**Created**: 2026-12-23
**Last updated**: 2027-01-01

One registration covers the purchase. A discipline entry tracks a seat. A competitor records participation in one bracket. See the [competition requirements](../specs/tournaments/competition.md) and [implementation gaps](implementation-gaps.md) for outstanding workflows.

## Tournament hierarchy

A tournament is a kind of competition. The word *competition* describes the sporting activity. There is no separate competition record between the tournament and its disciplines. In the tournaments module, avoid `Competition` as a model prefix or suffix. Use `Round` for a group of matches and `MatchExchange` for an action inside one match.

```mermaid
flowchart TD
  T["Tournament"] --> L["Longsword"]
  T --> S["Sabre"]
  L --> B["Longsword bracket"]
  S --> SB["Sabre bracket"]
  B --> Q["Qualification phase"]
  B -.-> QT["Qualification tie-breaks if needed"]
  B --> F["Finals phase"]
  B -.-> FT["Final tie-breaks if needed"]
  B -.-> TT["Tag tie-breaks if needed"]
  Q --> R["Qualification round 1"]
  Q --> R2["Qualification round 2"]
  F --> FR["Finals round 1"]
  R --> M["Match A vs B"]
  R --> N["Match C vs D"]
  M --> E1["Exchange 1"]
  M --> E2["Exchange 2"]
```

In this example, four athletes fight two matches in qualification round one. A and B can record seven exchanges while C and D are still fighting. Both matches belong to the same round. A bye gives an athlete no match in that round.

One discipline has at most one bracket. Staff can choose Swiss qualification alone, round-robin finals alone, or both in that order. The current engine uses four finalists. It has no configurable third regular phase such as semifinals.

A bracket can have up to five [phase records](../backend/app/tournaments/brackets/models/phase.py): qualification, finals, qualification ties, final ties and tag ties. A phase appears when staff generate its first round. Monomachia does not generate qualification tie-break matches. See the [shared vocabulary](../specs/taxonomy.md#application-vocabulary).

Only Swiss qualification uses the configurable round target. Suppose staff start with seven rounds, revise the target to six and end qualification after five.

| Bracket value | Meaning | Example |
| --- | --- | --- |
| `qualification_planned_round_count` | Target when staff generated round one | 7 |
| `qualification_round_count` | Latest target, retained even after an early finish | 6 |
| Completed rounds | Count of closed qualification rounds | 5 |

Before the first draw the planned count is empty. The current target is also empty while staff use the capacity default. Resetting an override restores that behavior. An unlimited discipline needs an explicit plan. Tie-breaks and finals have their own round numbers.

## Current model

The graphs cover the tournament models. They live in [tournaments](../backend/app/tournaments/models), [configuration](../backend/app/tournaments/configuration/models), [brackets](../backend/app/tournaments/brackets/models), [offerings](../backend/app/tournaments/offerings/models), [payments](../backend/app/tournaments/payments/models), and [registrations](../backend/app/tournaments/registrations/models). Dashed boundaries show model ownership, not database schemas. Karlmart owns commerce records and core owns stored and archived files.

Solid arrows point from a referenced record to a record that references it. Repeated nodes connect the graphs. Dotted arrows show application relationships without a foreign key.

### Event, registration and evidence

```mermaid
flowchart TD
  subgraph core1["Core files"]
    StoredFile
    ArchivedFile
  end
  subgraph root1["Tournament root"]
    Tournament
  end
  subgraph configuration1["Configuration"]
    TournamentDocument
    TournamentDocumentVersion
    TournamentDiscipline
    TournamentTag
  end
  subgraph offerings1["Offerings"]
    TournamentProduct
    TournamentProductDiscipline
  end
  subgraph registrations1["Registrations"]
    TournamentRegistration
    TournamentDisciplineEntry
    RegistrationAcceptance
    TournamentRegistrationDocument
    RegistrationTag
  end
  subgraph payments1["Tournament payments"]
    TournamentPaymentSettings
  end
  style core1 stroke-dasharray: 5 5
  style root1 stroke-dasharray: 5 5
  style configuration1 stroke-dasharray: 5 5
  style offerings1 stroke-dasharray: 5 5
  style registrations1 stroke-dasharray: 5 5
  style payments1 stroke-dasharray: 5 5

  StoredFile --> ArchivedFile
  ArchivedFile -->|cover| Tournament
  Tournament --> TournamentDocument
  TournamentDocument --> TournamentDocumentVersion
  ArchivedFile --> TournamentDocumentVersion
  TournamentDocumentVersion -->|rules or cancellation policy| RegistrationAcceptance
  Tournament --> TournamentProduct
  Tournament --> TournamentRegistration
  TournamentProduct --> TournamentProductDiscipline
  TournamentDiscipline --> TournamentProductDiscipline
  TournamentRegistration --> TournamentDisciplineEntry
  TournamentDiscipline --> TournamentDisciplineEntry
  TournamentProduct -->|current offering| TournamentRegistration
  TournamentRegistration --> RegistrationAcceptance
  TournamentRegistration --> TournamentRegistrationDocument
  StoredFile --> TournamentRegistrationDocument
  Tournament --> TournamentTag
  TournamentTag --> RegistrationTag
  TournamentRegistration --> RegistrationTag
  Tournament --> TournamentPaymentSettings
```

An offering links a product to one event and says whether it consumes capacity. Registration holds the participant's details and status. Each discipline entry has its own status. A registration with any waitlisted entry shows waitlist in the overall summary. Registration tags use composite foreign keys to keep the registration and tag in the same tournament. An event document has archived versions. A participant upload is a guardian form or payment proof. The two kinds of document have different owners and audiences.

### Purchases, upgrades and receipts

```mermaid
flowchart LR
  subgraph karlmart2["Karlmart"]
    Product
    Price
    Order
    OrderItem
    Payment
    Refund
  end
  subgraph offerings2["Offerings"]
    TournamentProduct
  end
  subgraph registrations2["Registrations"]
    TournamentRegistration
    RegistrationUpgradeRequest
    RegistrationUpgradeEvent
    TournamentRegistrationDocument
  end
  subgraph payments2["Tournament payments"]
    PaymentProofReview
    PaymentProofPayment
  end
  style karlmart2 stroke-dasharray: 5 5
  style offerings2 stroke-dasharray: 5 5
  style registrations2 stroke-dasharray: 5 5
  style payments2 stroke-dasharray: 5 5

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

### Bracket

```mermaid
flowchart TD
  subgraph root3["Tournament root"]
    Tournament
  end
  subgraph configuration3["Configuration"]
    TournamentBracketSettings
    TournamentDiscipline
    TournamentDisciplineRules
    Discipline
    TournamentTag
    TournamentArena
  end
  subgraph registrations3["Registrations"]
    TournamentDisciplineEntry
  end
  subgraph athletes3["Athletes"]
    Athlete
  end
  subgraph brackets3["Brackets"]
    Bracket
    Competitor
    Phase
    Round
    SwissPlanPairing
    Match
    MatchExchange
    Penalty
    TieBreak
    TieBreakMatch
    TieBreakPlacement
    RoundArena
  end
  style root3 stroke-dasharray: 5 5
  style configuration3 stroke-dasharray: 5 5
  style registrations3 stroke-dasharray: 5 5
  style brackets3 stroke-dasharray: 5 5

  Tournament --> TournamentBracketSettings
  Tournament --> TournamentDiscipline
  TournamentDiscipline --> TournamentDisciplineRules
  Discipline --> TournamentDiscipline
  TournamentDiscipline -->|zero or one| Bracket
  Bracket --> Competitor
  TournamentDisciplineEntry -->|optional source| Competitor
  Athlete --> Competitor
  Bracket --> Phase
  Phase --> Round
  Bracket --> SwissPlanPairing
  Competitor -->|A and optional B| SwissPlanPairing
  Competitor -->|optional bye| Round
  Round --> Match
  Competitor -->|A and B| Match
  Match --> MatchExchange
  Competitor --> Penalty
  Match -->|optional| Penalty
  Phase -->|optional| Penalty
  Bracket --> TieBreak
  Phase --> TieBreak
  TournamentTag -->|optional| TieBreak
  TieBreak -->|optional previous set| TieBreak
  TieBreak --> TieBreakMatch
  Match --> TieBreakMatch
  TieBreak --> TieBreakPlacement
  Competitor --> TieBreakPlacement
  Tournament --> TournamentArena
  TournamentArena -. selected details .-> RoundArena
  Round --> RoundArena
  RoundArena -->|optional assignment| Match
```

- **Discipline** identifies a sport. **TournamentDiscipline** configures it for an event. **Bracket** is its sporting run. A tournament may have multiple disciplines. A configured discipline can exist before anyone prepares its bracket.
- **Competitor** captures the name, club and experience used in one bracket. A confirmed registration is one source. Manual and CSV competitors can have neither an account nor a registration. The same registration can enter different brackets. Each new competitor links to an **Athlete**, the same person across brackets. The account matches first, then the identity document. Names never match, so a manual or CSV entry creates a new athlete.
- **Phase** groups qualification, finals or their tie-breaks, including tag ties. A phase row appears when it has rounds. A **SwissPlanPairing** is evidence of a possible remaining schedule. It never reserves a published match for spectators.
- **Round** holds the draw audit, optional bye, publication and closure flags, and published scoring settings. The service selects competitors from the bracket for matches and byes.
- **RoundArena** preserves the selected Arena and judge for that round. An assigned match references it through `round_arena_id`. Staff see the Arena number. Unassigned matches have no Arena reference.
- **Match** uses its integer ID for scoring. Its `display_order` keeps a replacement pairing in its intended slot even when it has a newer ID than the next match.
- **MatchExchange** records each action. The match stores scores, confirmation and outcome. First blood is derived from the exchanges. Standings are calculated. Final publication writes positions on competitors.
- **Penalty** records one warning or card for a competitor. A match penalty references its match. An outside-match red card references its phase. An outside-match black card has neither reference. Yellow and red cards have a deduction from one to three. Staff can edit the deduction and optional penalty reason or delete the record. Each penalty stores the time it was issued, filled in at creation when none is given. The issuing user ID is stored without a foreign key.
- **TieBreak** records a deciding set for a bracket and phase. A tag reference identifies a tag award. A previous set reference and set number link repeated rounds. **TieBreakMatch** associates existing matches with a set without adding a tie-break reference to Match. **TieBreakPlacement** stores each competitor and position in a confirmed staff order. The model can support qualification ties in future formats. Monomachia qualification cuts use score difference, first bloods and age instead of extra matches.

Each tie-break set is ranked separately from regular standings and earlier sets. If a final or tag tie remains, staff can generate another set or confirm an order. A correction can invalidate the affected decision. Staff explicitly invalidate and regenerate a later phase when its fixtures no longer match the current ranking.

## Registration and roster

- **Available choices.** Keep `TournamentProduct.consumes_capacity` explicit. `TournamentProductDiscipline` lists allowed disciplines for a competitive offering. The offering sets `max_disciplines_per_registration`. This limits selections in one purchase. Each discipline sets its own competitor capacity. Staff set a package price using Karlmart. No pricing formula or discipline logic belongs on the shared product.
- **Actual choices.** Keep one registration, payment history and set of tags. Each selected discipline has one `TournamentDisciplineEntry` for that registration. It belongs to the same tournament and tracks its own place. A waitlisted entry cannot supply a competitor. Do not count the package price again when joining to a second entry.
- **One path.** A single-discipline competitive offering has one association and a selection limit of one. The service selects it automatically when the form omits a choice. An exempt pass has no competitive choices or entries. Unlimited capacity removes the ceiling on a discipline. Its competitors still need entries when they register.
- **Sporting participation.** Every competitor belongs to a bracket. A registration import must reference the matching confirmed entry for that bracket’s discipline. A manual or CSV entrant can exist without a registration, so only that source link is optional. Use the entry to reach the registration instead of keeping a second independent registration reference on the competitor.

### Examples of the agreed behavior

| Case | Expected result |
| --- | --- |
| One discipline | One registration and one discipline entry. The same seat checks run when the form selects the discipline automatically. |
| Longsword has space and sabre is full | One payment approval confirms longsword and waitlists sabre. Only longsword can import the athlete. A later sabre confirmation needs no second payment. |
| A black card in longsword | Preserve the partial score and history. Disqualify the athlete in longsword only. Sabre participation and shared registration tags remain intact. |
| Royalty Pass | The offering is explicitly exempt. It creates no discipline entry, even when the discipline has unlimited capacity. A successful competitive upgrade requires eligibility and space. |
| A manual entrant at another event | Staff can add the competitor without a purchase or registration. The competitor has no inherited tags. Monomachia organizers plan to import registered athletes only. |

A guild can price one, two and three disciplines at R$ 50, R$ 200 and R$ 500 by offering three packages. The example illustrates independent prices. It sets no platform or Monomachia rates.

### Sporting responsibilities

[Staff changes](../backend/app/tournaments/brackets/services/changes.py) share one lock and revision check. [Roster](../backend/app/tournaments/brackets/services/roster), [pairing](../backend/app/tournaments/brackets/services/pairing), [phases](../backend/app/tournaments/brackets/services/phases), and [matches](../backend/app/tournaments/brackets/services/matches) own their respective workflows. [Viewer projections](../backend/app/tournaments/brackets/services/views.py) control what each audience sees. [Scoring](../backend/app/tournaments/brackets/services/matches/scoring.py) and [standings](../backend/app/tournaments/brackets/services/standings.py) apply sporting rules. The [store](../backend/app/tournaments/brackets/services/store.py) reuses existing phases, rounds, matches and exchange positions. Editing a video preserves their identifiers.

| Owner | Responsibility |
| --- | --- |
| Tournament | Shared event details, registration window and Arena defaults. |
| Tournament bracket settings | One set of phase formats and club preferences for all disciplines. Both club preferences start disabled. The planned tournament-wide repeat-free pairing switch defaults to on. It is still missing from the model. See [TC-031](../specs/tournaments/competition.md#swiss-pairings-and-club-preferences). |
| Tournament discipline rules | Scoring, duration and exchange limits for one discipline, including phase overrides. |
| Tournament discipline | Capacity for one discipline. A finite positive capacity supplies the Swiss default. Unlimited capacity requires an explicit round target. |
| Bracket and roster | One sporting run per configured discipline. Keep registration, eligibility for a seat and actual participation distinct. Preserve the original qualification target when staff change it. |
| Phase and draw | Apply phase exchange overrides. Separate pairing, rematch authorization and Arena allocation from score entry. A Swiss plan is evidence of possible future pairings. |
| Published round | Freeze the effective rules, policy identity, Arena and judge details together. A later settings edit must leave the published values available for corrections. |
| Match, exchanges and penalties | Preserve match identity when saving other work. Store individual cards and derive their current effects. Yellow cards affect match points. Red cards affect phase ranking points and impose a loss during a match. |
| Standings, tie-breaks and results | Calculate standings from official outcomes and applicable adjustments. Keep tie-break sets separate. Publication stores final positions. Staff can correct records and explicitly invalidate affected later phases. |

### Attendance and capacity

Each new tournament needs at least one discipline. Its capacity limits both confirmed seats and the active roster. Count them separately. Staff decide who attended. For 60 places and 55 confirmed registrations, selecting 40 athletes leaves room for 20 external competitors. Selecting all 55 leaves room for five. Deactivating a competitor leaves their registration and match history intact.

### Migration boundary

Moving the models into their owning packages did not change the database schema.
The [cleanup revision](../backend/alembic/versions/20261226_002708_f868c4083fb3_drop_unused_tournament_competition_.py)
drops the unused `tournaments.competition_started_at` column.

The earlier [bracket revision](../backend/alembic/versions/20261223_160342_2d355ecd192f_add_tournament_brackets.py) follows revision `7413b618a82b`. It replaced the unpublished engine revision. Use a fresh disposable database for local branch testing under the [migration rules](database-migrations.md).

**Events affected by that bracket revision require manual setup.** The revision drops the old discipline text and tournament capacity. It does not infer discipline configuration, offering choices, entries or attendance. Before resuming registrations, the operator must configure Monomachia longsword, its capacity and competitive offerings, restore entries with their existing seat outcomes and verify totals. Leave exempt passes without entries. No automatic data migration is included.

Participant selection of multiple disciplines, mixed waitlist outcomes in the UI, package administration and [changes to selected disciplines on upgrade](../specs/tournaments/catalog.md#deferred-questions) remain deferred. The single-discipline path uses the same associations and seat checks.
