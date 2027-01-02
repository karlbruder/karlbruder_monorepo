# Future plans

**Created**: 2026-12-27
**Last updated**: 2027-01-01

Planned, not implemented. Current rules stay in their owning specifications. Terms follow the [application vocabulary](taxonomy.md#application-vocabulary).

## Goals

- Head-to-head leagues, played in seasons.
- Duels between two athletes, official or unofficial, without matchmaking.
- A ranking of athletes across tournaments, leagues and official duels.

## Decisions

- Athletes can record unofficial matches. These never count toward ranking.
- Only staff can create an athlete without an account. Such athletes can appear in rankings.
- Leagues are head-to-head. A ladder or circuit is not planned.
- `Tournament`, *Phase* and *Arena* keep their names.

## Target modules

Dependencies point downward only.

```mermaid
flowchart TD
  T["tournaments"] --> R["rankings"]
  L["leagues"] --> R
  R --> M["matches"]
  T --> M
  L --> M
  D["duels"] --> M
  M --> A["athletes"]
  M --> C["disciplines"]
```

| Module | Owns | Models |
| --- | --- | --- |
| `athletes` | Who competes | `Athlete` |
| `disciplines` | The discipline catalog | `Discipline` |
| `matches` | One match from start to result | `Match`, `MatchRules`, `MatchExchange`, `MatchCard` |
| `duels` | Matches outside a competition | `Duel` |
| `leagues` | Members, schedule and table | `League`, `Season`, `SeasonEntry`, `Fixture` |
| `tournaments/brackets` | Draws, phases and tournament sanctions | Existing models, plus `BracketMatch` and `Sanction` |
| `rankings` | Ordering across competitions | `RankingList`, published placements |

New modules follow the [backend module rules](../backend/AGENTS.md#module-layout).

## Target rules

### Matches

- Each match has exactly one context: a bracket, a fixture or a duel.
- The context links to the match. `Match` holds no round, fixture or duel reference.
- `Match` records its context kind, which never changes. Link tables use constraints so a match cannot have two contexts.
- A service rule and a test stop a match from having no context.
- Each match keeps its own copy of the rules.
- A context never deletes a match on its own. It voids the match through `matches`, in the same transaction. Rankings skip void matches.
- `matches` exposes read routes only. Context services check permission and then call its write functions. A test stops other callers.
- Arenas stay with tournaments.

### Athletes

- `Athlete` has an optional unique account reference. It is not a local user table.
- Every competitor links to one athlete.
- Adding a competitor gets or creates the athlete. This covers registration import, manual entry and CSV. An account has at most one.
- `Athlete` has an optional identity document (type and normalized number). It is unique when present.
- The lookup uses the account first, then the identity document. Otherwise it creates a new athlete.
- A document match never links an account. If the athlete has no account, reuse it and leave the account empty.
- If the account and the document point to different athletes, use the account match. Staff merge them later.
- Accounts do not claim athletes. Staff link them when needed.
- Manual and CSV entries accept an optional identity document. The backend comes first. The CSV parser and screens follow later.
- A new athlete copies the competitor snapshot fields. After that the two are separate. The account holder or staff edit the athlete.
- Later, the application will ask users whether they want to create their athlete profile.
- A separate script backfills existing competitors. Migrations do not.
- Names never merge athletes automatically. Staff merge them explicitly, and the merge is recorded.
- A merge moves the duplicate's competitors and matches to the athlete staff keep.
- A merge is refused when both athletes compete in the same bracket.
- Identity documents are visible to staff only, as in [PRIV-004](tournaments/consent-and-privacy.md#rules).

### Cards and sanctions

- Cards given in a match belong to `matches`.
- Phase and discipline sanctions stay with `tournaments/brackets`.

### Rankings

- Each discipline has its own ranking.
- Only athletes with a counted result appear.
- Ratings use confirmed official matches.
- Points, if added, use placements that tournaments and leagues publish to `rankings`. Matches alone cannot give placements, because sanctions and tie-breaks also change them.
- A corrected match or placement updates the ranking. A corrected placement needs republication, as in [RES-009](tournaments/results.md#confirmed-direction).
- `rankings` never imports a context module.

## Change map

| Today | Change |
| --- | --- |
| `brackets/models/match.py`, which requires a round and two competitors | Move to `matches`. Replace competitor and round references with athletes. Add discipline, official flag, context kind and void status |
| `brackets/models/match_exchange.py` | Move to `matches` |
| `brackets/models/penalty.py` | Split into `MatchCard` and `Sanction` |
| `brackets/models/round.py` scoring columns | Copy into `MatchRules` for each match |
| `brackets/models/competitor.py` | Add the athlete link |
| `brackets/models/tie_break_match.py` | Keep in brackets. It references the moved match |
| `brackets/services/matches/scoring.py`, `penalty_effects.py` | Work from one match, its rules and its cards |
| `brackets/services/matches/changes.py` | Move match lifecycle to `matches` |
| `brackets/services/store.py` | Stop loading and saving match details as part of bracket state |
| `configuration/models/discipline.py` | Move to `disciplines`. Tournament discipline settings stay |
| Match scoring, clock, action log and cards in `frontend/src/features/brackets` | Move to `features/matches` |
| New frontend features | `duels`, `leagues`, `rankings` |

Existing match URLs and tournament behavior must not change.

## Order of work

1. Make scoring work from one match. No schema change.
2. Add athletes and link existing competitors.
3. Move matches into their own module and migrate the data.
4. Add duels.
5. Add rankings.
6. Add leagues.

Each schema step follows the [migration guide](../docs/database-migrations.md).

## Specification changes needed first

- [RES-005](tournaments/results.md#confirmed-direction) lets only staff enter results. Athletes recording unofficial matches needs an amendment.
- Leagues, duels and rankings each need their own specification.
- [Consent and privacy](tournaments/consent-and-privacy.md) must cover lasting rankings, including athletes without accounts and minors. It must also say why athletes keep identity documents beyond one tournament.

## Deferred questions

- **FUT-Q1:** Do rankings use ratings, points or both? The recommendation is to start with one rating for each discipline.
- **FUT-Q2:** When an athlete records an unofficial match, must the other athlete accept it?
- **FUT-Q3:** What safeguards apply to minors in a lasting ranking?
