# Observed tournament workflow

**Created**: 2026-11-29
**Last updated**: 2026-11-29

## Scope and navigation

The event contains multiple tournaments. This investigation follows Longsword - Open in event 1262, tournament 5164. The main navigation distinguishes event information from tournament information. Within the selected tournament, Browse Tournament offers Tournament Roster, Pool Rosters, Pool Matches, Pool Standings, and Finals Bracket. Match links submit a form and navigate to a match detail page. The match page returns to the relevant pool list or bracket. Match IDs in the archive are the `m` URL parameter.

The event summary lists final placings per tournament. It initially shows the top four and offers Show All where results are available. Some other tournament results were marked as not finalized. The event roster showed 94 event participants, 72 event fighters, and 132 tournament registrations. These measure different things. The event schedule has day tabs and controls for tournament rings, classrooms, and staffing locations. A separate staff report displays confirmed match counts by role or by tournament, with search and sortable columns.

## Tournament roster and pools

The tournament roster displays 46 fighters with name and school. The table offers search, sorting, and a page-size selector. Pool Rosters groups fighters by pool, includes abbreviated school names, and shows a Kampfplatz (ring) for each pool. There are ten pools. Pools 1–5 and 9 have five fighters each. Pools 6–8 and 10 have four each. Ring assignments are reused across pools.

Pool Matches groups bouts by pool and ring. Each entry has a pool-local match number, both fighters, both scores, and a link to its detail. A jump-to-pool control and back-to-top links assist navigation. The list contains 84 bouts. The listed schedule is consistent with each pair meeting once within a pool: ten bouts for a five-person pool and six for a four-person pool. This is an inference from the displayed pairings, not proof that every event uses round robin.

## Standings and advancement

The overall standings show rank, name, wins, points for, points against, and points plus/minus. A toggle groups the same standings by pool while retaining overall rank. Another control displays school names. The site's explanation names the algorithm **Wins | Plus/Minus**: rank by wins, with indicator score as the first tiebreaker, where indicator is points for minus points against. It says the horizontal line marks bracket size and actual advancement may differ because of injuries, withdrawals, or organizer decisions.

Some values are fractional. For example, Vladimir Vladkov has four displayed wins despite three listed pool bouts. The 4/3 ratio is consistent with normalization from three fights to four, but the observed explanation does not state the normalization formula. Do not treat that inference as a confirmed rule. The roster has 46 fighters but standings list 45. Georg Mauerhofer appears in Pool 1 matches and the bracket but not in these standings. The reason was not established. The eventual bracket includes him and differs from a mechanical reading of the top 32 standings.

## Finals bracket

The bracket has Top 32, Top 16, Quarter-Finals, Semi-Finals, 3rd Place, and 1st Place columns. Each bout shows two names, scores when available, a ring abbreviation such as KP1, and a Go button opening the detail page. The 32 buttons include the bronze bout as well as the championship bout. Some displayed cases require more than comparing numeric totals: Pepin Marshall and Katharina Anna Putz show 2–2 in Top 16, and the subsequent quarter-final displays names without scores. Inspect those match records before inferring the outcome or cause. The bracket is a visualization of recorded outcomes, not evidence of the tournament's entire ruleset.

The championship match shows Muhammad Adam Ferdin defeating Max Kaser 13–3. The bronze match shows Pepin Marshall defeating Adrian Patzelt 12–7. The event summary also shows those top three placings.

## Match detail and staff

Each inspected match page identifies the tournament and pool or finals round, the red and blue fighters, schools, final scores, winner, and an ordered Match Exchanges table. Each exchange has a sequence number, an elapsed-time display, and marks under fighter-side columns. The records include numbers, parenthesized numbers, slash marks, and a Win entry. Their exact semantics, clock behavior, scoring rules, and whether every action was recorded cannot be established from the screen alone. Some timestamps in the final do not increase monotonically, so do not assume a single continuously increasing clock.

View Match Staff opens a modal with roles and names or an explicit no-staff-entered message. For pool match 527913 the panel lists a referee, an assistant referee, and a table lead. The championship match's panel reports no staff entered. Absence of staff on the site does not prove that no officials worked the fight. Other roles visible in the event staffing report include Judge, Table, and Unspecified. Staff and competitors can overlap.

## Open research questions

- What are the exact scoring, double-hit, afterblow, penalty, time-limit, and tie-resolution rules for this event? The event rules selector was empty in the captured public view.
- How are unequal pool sizes normalized, how are equal indicators resolved, and why was the fighter absent from the standings?
- How do withdrawals, byes, forfeits, incomplete matches, and manual advancement appear and affect rankings?
- Which tournament formats, scoring systems, configurations, reporting screens, and administrative workflows exist in other events or behind login?
- What do exchange marks mean, and how is staff checked in or corrected? Inspect documentation and source code before treating assumptions as requirements.

## Coverage and evidence

The `screenshots/` directory shows overview pages and representative states. The `fights/` directories contain one screenshot and one accessibility-text record for each of 84 pool fights and 32 bracket fights. Each record includes the visible match information and a staff-panel snapshot. The text records can be searched by fighter, role, or match ID. The event and tournament are public examples. This archive is not a full crawl of the entire website or a substitute for verifying the upstream software's implementation and license.
