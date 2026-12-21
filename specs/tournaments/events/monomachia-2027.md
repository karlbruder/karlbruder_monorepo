# Monomachia Karlbrüder 2027

**Created**: 2026-10-17
**Last updated**: 2026-12-21

| Field | Value |
| --- | --- |
| Status | Draft |
| Scope | First major event using the generic tournament platform |
| Applications | landing for public presentation; frontend and backend for tournament workflows |
| Sources | Product-owner overview and Monomachia source notes, [#20](https://github.com/karlbruder/karlbruder_monorepo/issues/20), [#21](https://github.com/karlbruder/karlbruder_monorepo/issues/21), [#24](https://github.com/karlbruder/karlbruder_monorepo/issues/24), and the [conduction decisions adopted on 19 November 2026](../../../docs/tournament-conduction-validation.md) for [#91](https://github.com/karlbruder/karlbruder_monorepo/issues/91) |

## Event facts from the source

| Fact | Value or status |
| --- | --- |
| Name | Monomachia Karlbrüder 2027 |
| Event date | Saturday and Sunday, 16–17 January 2027; daily times and schedule remain unconfirmed |
| Discipline | Longsword (`longsword` in the initial tournament model) |
| Internal event | `false` in issue #20's initial setup example |
| Instagram | [monomachia.karlbruder](https://www.instagram.com/monomachia.karlbruder) |
| Public presentation | Existing `/monomachia` page in `landing/` |
| Registration | Authenticated application flow under the latest product direction |
| Application entry | `app.karlbruder.com/tournaments` from `karlbruder.com` or event links. Registration then uses `/tournaments/:tournamentId/registration` |
| Registration date convention | Opening day through closing day, inclusive, UTC−03:00 |
| Seat assignment | Staff confirmation occupies a seat, during payment approval or later selection from the waitlist; registration/proof review does not |

## Rules

- **MONO-001:** Public presentation uses Monomachia visual identity and keeps event information and the application entry point readable on phone and desktop.
- **MONO-002:** The event uses shared tournament registration, payment review, capacity, privacy, communications, and results capabilities. Its configuration and branding must not create a second backend.
- **MONO-003:** Event facts include fee, registration deadline, capacity, regulation, mandatory equipment, cancellation/refund policy, location/schedule, and prizes/categories once confirmed. Unknown facts remain unconfirmed rather than receiving invented defaults.
- **MONO-004:** Beginner/special-category eligibility is confirmed by guild staff (admins) against the final regulation. A participant's self-selection is not sufficient.
- **MONO-005:** Required declarations and versioned regulation acceptance follow the shared consent specification. The versioned rules set out official live coverage and named results. Before registration opens, publish the applicable coverage channels and youth participation terms.

## Tournament configuration

Event values are staff-managed Tournament configuration, not product questions. Use the generic resource supplied by the owner:

| Configuration | Tournament fields or policy |
| --- | --- |
| Identity and description | `id`, `name`, `description`, `is_internal` |
| Event dates | `starts_at`, `ends_at` |
| Registration window | `registration_opens_on`, `registration_closes_on`. Inclusive UTC−03:00 calendar days |
| Payment deadline and prices | `payment_due_at` and tournament registration products with prices in BRL |
| Capacity | `competitor_capacity`. Null means unlimited. No waitlist-size limit |
| Venue and schedule | `location`, `schedule` |
| Regulation | Publish a versioned rules document in tournament settings. Retain the version recorded at acceptance. |
| Equipment and cancellation | `equipment_requirements` and a versioned cancellation policy document. Monomachia is non-refundable and uses `refunds_allowed = false`. |
| Record creation | `created_at` |
| Pix destination | Receiving account and Pix key are payment configuration, not fixed product-spec values |

Registration prices are listed below. Pix destination, registration dates, capacity, venue, schedule, and final regulation remain unconfirmed. Populate these values for event rollout. Do not block generic platform design on them. Eligibility, minimum age, and any prizes/category criteria belong in the configured event regulation rather than hardcoded Monomachia logic. This does not introduce automated category eligibility beyond the shared staff-review rules.

The minimum age for Monomachia participation is 14 years. Publish this requirement with the event conditions. The applicable age assessment date and enforcement mechanism are not specified by this decision.

The intended registration experience presents the supplementary participation conditions as an attached PDF and obtains acceptance through a registration checkbox. The current additional-document mechanism does not record the attachment's version in registration acceptance evidence. Aligning that mechanism and its wording with this event requirement is future work.

The table lists event configuration, not the full schema. `Tournament.is_registration_closed` and `RegistrationAcceptance` already support staff closure and versioned acceptance evidence. Monomachia omits the athlete cancellation control under [ADR 0011](../../decisions/0011-tournament-refund-eligibility.md).

An athlete may withdraw at any time, including on the event day, by notifying the guild administration in person or at `suporte@karlbruder.com`. Withdrawal does not entitle the athlete to a refund, including when they withdraw from the waitlist. The event policy also states that no refund is due for postponement, cancellation, disqualification, refusal after late payment, or remaining on the waitlist without a seat. An extraordinary refund request may be sent to the guild administration at the same email for review, including after refusal of a late payment or when a waitlisted athlete receives no seat. The administration may grant a refund, but a request does not guarantee one. This review is separate from the application's ordinary refund flow.

## Registration options

Monomachia offers four priced products. The selection is part of the
registration and follows [REG-019](../registration.md#rules). Social, Full and Plus
include official competitive participation and consume capacity when confirmed.
Royalty Pass does not include official competitive participation and never
consumes competitor capacity under CAP-011.

| Option | Price | Included benefits |
| --- | --- | --- |
| Social Registration | R$ 50 | Participation and a trophy if the athlete wins one. No other winner prizes or sponsor coupons and giveaways. |
| Full Registration | R$ 100 | Participation, winner prizes, and participation in the distribution of sponsor coupons and giveaways. |
| Plus Registration | R$ 200 | All Full Registration benefits, a competitor kit in preparation, gifts and extra amenities such as snacks and drinks during the event. The complete package is not yet defined. |
| Royalty Pass | R$ 100 | Gift kit, participation in drawings, access to exclusive areas and non-competitive free bouts on Sunday with mandatory equipment. Does not include official competitive participation. |

Social is intended as a lower-cost option that contributes to the event's costs.
The product description identifies the benefits of each option. This specification
does not define a separate perk inventory or fulfillment workflow.

The R$ 100 Royalty Pass is a separate spectator offering, not an official tournament entry. It includes a gift kit, participation in drawings, access to exclusive areas and non-competitive free bouts on Sunday with mandatory equipment. Spectator admission remains free. The pass does not consume tournament competitor capacity. Its platform offering follows CAP-011 and appears separately in the [staff registration summary](../registration-summary.md). The pass remains a spectator purchase, not official competitive participation. Before rollout, identify the existing Royalty Pass offering by stable tournament and product identity. Reconcile its classification and occupied-seat totals as a one-time migration correction. Existing offerings remain capacity-consuming until explicitly corrected. Do not identify purchases by a translated display name.

After 30 November 2026, shirts included with Plus and Royalty Pass depend on the availability of sizes in the 60 shirts already ordered.

### Royalty Pass description in Portuguese

Não inclui participação no campeonato oficial. A entrada para espectadores permanece gratuita. Com o Passe da Realeza, você terá acesso ao kit de brindes, participação em sorteios, acesso às áreas exclusivas e direito aos combates livres não competitivos de domingo, mediante uso dos equipamentos obrigatórios. Após o dia 30/11/2026 as camisetas dependerão da disponibilidade dos tamanhos já pedidos nas 60 camisetas que foram encomendadas.

Mandatory longsword equipment comprises a fencing mask with rear head and neck protection, rigid gorget, HEMA jacket or suitable gambeson, heavy longsword HEMA gloves, rigid elbow and forearm protection, rigid knee and shin protection, rigid groin protection, chest protector, HEMA pants, closed athletic shoes and a steel feder suitable for sporting combat. No skin may be exposed during bouts. Organizers inspect and approve equipment and weapons. Detailed specifications, including weight, flexibility and pre-approved brands, and the full prize details are planned for publication by the end of December 2026.

Official YouTube live coverage is not confirmed. If offered, the intended live audience must sign in, subject to confirmation of the YouTube access mechanism. Registration authorizes the organizer and its authorized photographers and videographers to photograph and record athletes at the event even without live coverage. The disclosed uses include subsequent publication and promotion, replays, highlights, bout analysis and promotion of the next tournament. Photographs, promotional material and highlights may be publicly accessible. Named results may be public. The same legal guardian who signs a minor's term must accompany the athlete at the event. Requests concerning images and results go to `suporte@karlbruder.com` and are assessed under applicable rights and policy.

## Open questions

The full Plus package contents are not yet provided. Shared unresolved policies remain in the [question index](../../open-questions.md). The sporting rules below reconcile the user-selected v2 regulation. Open sporting decisions are recorded as MONO-Q1–Q8. Coverage disclosures and youth publication safeguards remain separate requirements. External correction notifications and exports remain deferred in their owning specifications.

## Conduction rules

The user-selected current source is [the v2 regulation](../../../docs/monomachia-2027/Regulamento%20do%20Torneio%20-%20Momomachia%202027%20(v2).pdf), internally dated 16 December 2026 and marked work in progress. Chapters 2, 3 and 5 govern the rules below. They supersede conflicting November prototype policies. Platform publication snapshots and external participant entry are explicit product-owner decisions. These requirements are not evidence of implementation.

- **MONO-006:** Qualification uses Swiss pairings with `⌈log₂ N⌉` rounds based on the initial field. Four eligible athletes advance to a six-match round-robin final over three rounds. The platform supports staff round targets and early completion under TC-011. A departure from the regulation must be visible as event configuration.
- **MONO-007:** Each confirmed bound has one scoring side or neither. Ponto Membros gives 1 point, Ponto Alvo gives 3 and Ponto Controle gives 3. Each counts as one valid bound. Sem Pontuação gives 0 and counts as valid. Inconclusivo gives 0 and does not count toward the limit. Scoring types require exactly one scoring side. Sem Pontuação and Inconclusivo require neither. Warnings can independently apply to either athlete, both or neither.
- **MONO-008:** Monomachia matches end after seven valid bounds or 120 seconds of running time. Ordinary ALTO between bounds does not stop the clock. Judge-controlled interruptions for leaving the combat area, equipment failure, falls, injury, illness, withdrawal or safety pause time. Ringout restarts the same bound without scoring or consuming another bound.
- **MONO-009:** For an ordinary ending, compare net match scores after yellow-card deductions. The higher score wins and equal scores remain a draw. Negative scores are valid. A judge-declared absence decides the winner independently of the score. Inability-to-continue outcomes remain MONO-Q6. Cancellation alone creates no sporting outcome. Result confirmation remains a separate staff action under TC-017.
- **MONO-010:** Verbal warnings address minor, unintentional, non-recurring faults without point loss. Record their history. There is no automatic numerical promotion chain in the current regulation.
- **MONO-011:** A yellow card deducts up to 3 match points at the judge’s discretion. A red card deducts up to 3 ranking points. Repetition and severity guide the judge. Neither card automatically produces a WO, another card, or expulsion. Preserve each occurrence and its deduction separately.
- **MONO-012:** A black card immediately disqualifies the athlete by a definitive organizer decision. Exclude disqualified athletes from new participation and awards. Remove the athlete from sporting rankings regardless of earned points. Retain the records. The owner confirms that earlier results remain, including opponent results. Already published future matches receive explicit WO decisions. Do not erase earlier sporting history. Organizers may sanction conduct outside the Arena. The outside-match penalty flow supports red and black cards only. Organizers enter yellow-card deductions in the athlete’s next match. The platform does not apply a standalone outside-match yellow deduction. Record it as a normal yellow in that match, without outside-origin metadata. Red-card phase attribution remains MONO-Q9.
- **MONO-013:** A normal victory earns 1 ranking point plus a margin bonus capped at 2, calculated as `(winner score - loser score) / 10.5`. A 0–0 draw gives both athletes zero ranking points. Any other equal score gives each 0.5. Defeat gives zero. Keep exact values for comparisons. For the bonus calculation only, replace each negative match score with zero. Preserve actual negative scores for the result and statistics. This is an explicit product-owner decision.
- **MONO-014:** Ranking points determine sporting placement. Accumulated first blood breaks equality only for Swiss pairing. First blood is the first scoring attack in a match. The regulation does not establish three-point-bound count or age as placement tie-breakers. Qualification cut and final seeding equality remain MONO-Q1/Q2.
- **MONO-015:** A confirmed bye gives 1 ranking point without bonus or a fictional match. Absence declared by the judge gives the present opponent 1 point without bonus. If both athletes are absent, neither receives credit. Check-in and call status alone do not declare absence. Withdrawal or inability to continue preserves earned points and ranking position, with a withdrawal note. If one athlete withdraws during a match, preserve the partial score and award the opponent a win worth exactly 1 ranking point without bonus. The withdrawing athlete gets zero ranking credit for that match. Both athletes being unable to continue remains MONO-Q6.
- **MONO-016:** Review Swiss pairings before publication. Never repeat opponents under the Monomachia policy. If the field permits, avoid same-club pairings in every round. Round one uses declared practice experience. Later rounds pair athletes with equal or similar accumulated ranking points and use first blood for pairing ties. Unknown experience remains distinct from zero. The platform accepts optional integer practice years from 0 to 100 for manual and CSV entries. The regulation does not specify a repeat exception. An impossible repeat-free schedule remains MONO-Q4.
- **MONO-017:** After the main phase, confirm four eligible qualifiers when cut and seeding decisions are settled. Final entries A, B, C and D follow qualification positions. Final ranking starts at zero. Each finalist faces the other three once under MONO-021. Tags filter main-phase standings. Show the highest-ranked eligible athlete within the selected tag without a separate award record or event-specific prize model. Athletes may hold multiple tags and may also qualify for the final. Preserve unresolved equality rather than inventing a unique winner.
- **MONO-018:** For a final or tag tie between two athletes, conduct an extra match. For three or more, conduct a points-based round robin using the final’s scoring model. No sudden-death or age fallback is established. A remaining tie is MONO-Q3. These rules do not settle a qualification-cut tie.
- **MONO-019:** Keep tie-break sporting records separate from the original phase. Do not silently add their points to the main phase or final. Determine the tied group using ranking points. Required unresolved ties block dependent awards and final publication.
- **MONO-020:** Corrections preserve occurrence and sanction history and recalculate affected scores and standings under the applicable published settings. Reconcile dependent sporting decisions under TC-019/020. Do not rebuild the superseded automatic warning-promotion chain.
- **MONO-021:** The four final entries use the three-round schedule below. Pairings remain attached to the confirmed qualifiers and any later correction follows TC-020. Tournament completion and final publication must not conceal an unresolved impact on the final or podium.
- **MONO-022:** Exceptional outcomes and unresolved ties remain visible decisions. Do not use age, display name, entry order or random selection to invent a sporting winner. Block affected progression pending an agreed rule.

### Regular bound outcomes

| Display result | Scoring side | Points | Consumes one valid bound |
| --- | --- | --- | --- |
| Ponto Membros | A or B | 1 to that side | Yes |
| Ponto Alvo | A or B | 3 to that side | Yes |
| Ponto Controle | A or B | 3 to that side | Yes |
| Sem Pontuação | Neither | 0 | Yes |
| Inconclusivo | Neither | 0 | No |

### Ranking and discipline examples

| Situation | Expected result |
| --- | --- |
| Normal 7 × 4 victory | Winner gets `1 + 3/10.5 = 9/7`. Loser gets 0 |
| Regular 0 × 0 draw | Both get 0 |
| Regular 5 × 5 draw | Each gets 0.5 |
| Bye | 1 ranking point without bonus or a fictional match |
| Verbal warning | No deduction or automatic card |
| Yellow card with a 2-point deduction | Subtract 2 match points |
| Red card with a 3-point deduction | Subtract 3 ranking points without automatically changing the match winner |
| Normal 10 × −1 victory | Bonus uses 10 × 0. Actual result stays 10 × −1 |

### Final schedule

| Round | Match 1 | Match 2 |
| --- | --- | --- |
| 1 | A × D | B × C |
| 2 | A × C | D × B |
| 3 | A × B | C × D |

## Acceptance criteria

- **MONO-AC-001:** The public event page presents confirmed event facts and directs registration into the application.
- **MONO-AC-002:** A signed-in user registers for Monomachia through the same domain capabilities used by another configured tournament.
- **MONO-AC-003:** Submission produces a registration number and the correct non-confirmed initial status.
- **MONO-AC-004:** Event-specific eligibility and terms use the final configured versions and preserve acceptance evidence.
- **MONO-AC-005:** For the regulation’s initial field, use `⌈log₂ N⌉` regular rounds. Explicit platform overrides remain identifiable.
- **MONO-AC-006:** Given each bound result type, when staff confirm it, then the side, points and valid-bound count follow MONO-007. Inconclusive occurrences remain in history and an eighth valid bound is rejected.
- **MONO-AC-007:** Combat ends for review at 120 seconds or seven valid bounds. Ordinary stops keep time running. Judge-controlled interruptions pause it.
- **MONO-AC-008:** Given equal or negative net scores, when confirming an ordinary result, then equality is a draw and the greater score wins without truncating negatives or inventing first blood.
- **MONO-AC-009:** Verbal warnings preserve history without a deduction or automatic promotion.
- **MONO-AC-010:** Yellow and red sanctions deduct the judge-selected amount up to 3 in the correct score or ranking, without automatic WO or expulsion.
- **MONO-AC-011:** Byes and declared absence award exactly the credits in MONO-015 without a fictional match or bonus.
- **MONO-AC-012:** Scoreless draws give zero credit, other equal scores give 0.5 each, and positive-score victory examples use exact capped bonuses.
- **MONO-AC-013:** Avoid same-club pairings in every Swiss round when feasible. Never silently authorize a repeated opponent. An impossible schedule exposes MONO-Q4.
- **MONO-AC-014:** Given four confirmed finalists, when starting the final, then phase-local sporting statistics restart at zero, existing cards remain, and six unique matches are scheduled with three matches per athlete.
- **MONO-AC-015:** Two tied final or tag athletes use an extra match. Larger groups use points-based round robin. No first-hit or age fallback applies.
- **MONO-AC-016:** A tie remaining after extra competition blocks the affected award pending MONO-Q3.
- **MONO-AC-017:** Corrections retain history and recalculate deductions once under the published settings, with dependent decisions flagged for review.
- **MONO-AC-018:** Black-card disqualification prevents new participation and awards. Earlier results remain. Already published future matches receive explicit WO decisions.
- **MONO-AC-019:** Unresolved sporting exceptions remain visible and block dependent progression without inventing winners.

## Open sporting decisions

These questions block only dependent behavior. Current code and old prototype examples do not answer them.

- **MONO-Q1:** How is a tie at the qualification cut resolved? The owner withdrew the proposed victories and accumulated-match-points chain. The regulation explicitly scopes its extra-match and round-robin tie-break rules to finals and tags.
- **MONO-Q2:** How are equal qualifiers ordered for final seeding?
- **MONO-Q3:** What happens if an extra match or tie-break round robin remains tied?
- **MONO-Q4:** What happens when no repeat-free Swiss round can be produced?

MONO-Q5 is resolved by the owner: retain earlier results and add WO decisions for already published future matches. The ID is retired.

- **MONO-Q6:** What outcome and ranking credit apply if both athletes become unable to continue during a match? A single athlete’s withdrawal is settled: preserve the partial score, award the opponent exactly 1 ranking point without bonus, and give the withdrawing athlete zero credit for that match. Earlier results remain.

MONO-Q7 is resolved by the owner: negative match scores become zero only for bonus calculation. The ID is retired.

MONO-Q8 is resolved by the owner. Tags filter standings without separate award management or event-specific prize names. Recording penalties outside a match is required feature work. The ID is retired.

- **MONO-Q9:** For a red card issued outside a match, which phase receives the ranking deduction? The regulation permits penalties outside the Arena but does not define phase attribution. The outside-match flow supports only red and black cards. Organizers apply yellow deductions in the next match. Record it as a normal match yellow without tracking its outside origin.

## Source conflicts and baseline

Issue #21 originally placed the form in `landing/`. [Decision 0001](../../decisions/0001-public-website-and-application.md) supersedes that placement. Issue #24's visual direction remains relevant, but its form-submission references must follow the application boundary.

The broader source requirements include more administration, exports, communications, and privacy work than #20/#21. Their presence here does not mean those features are implemented. The inspected landing page is a presentation and Instagram entry point.

## Related specifications

[Catalog](../catalog.md), [registration](../registration.md), [payments](../payments-and-confirmation.md), [capacity](../capacity-and-waitlist.md), [administration](../administration.md), [conduction](../conduction.md), [results](../results.md), [privacy](../consent-and-privacy.md), [communications](../communications.md).
