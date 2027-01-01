# Karlbrüder shared UI components

**Created**: 2026-11-04
**Last updated**: 2027-01-01

| Field | Value |
| --- | --- |
| Status | Draft — current application patterns documented; screen-by-screen verification remains open |
| Scope | Platform foundation: reusable visual and interaction components |
| Applications | landing, frontend |
| Sources | [Web design foundations](web-design-foundations.md) (`KBWD`); Karlbrüder Identity Manual; [application wireframe review](app-wireframes/README.md) and supplied `wireframes.css` and `wireframes.js` (2026-11-04); approved web UI decisions (2026-11-04) |

## Goal

Visitors, participants and staff need consistent, readable and accessible interface components, while Karlbrüder's angular geometry, visible Schwager/Grenze Gotisch typography and restrained metal-toned palette distinguish the product from a generic admin system.

Developers and agents must be able to build new forms, tournament cards, menus, status messages and administrative layouts without redeciding the visual rules for every feature. **This capability specifies presentation and generic interactions, not domain behavior.**

## Scope and boundaries

**Owns:** shared component design contracts (navigation shell, buttons, links, surfaces, cards, form presentation, messages, statuses, dialogs, tabs, tables, responsive containers, spacing/typographic roles, ornaments and focus/hover/disabled/loading states); reuse between public and operational layouts.

**Does not own:** authorization, registration state machines, payment/proof business rules, staff permissions, tournament capacity, data contracts, endpoint paths, business wording, final site navigation items, or whether future modules exist. Those remain in their owning product specifications.

**Delivery boundary:** the current application establishes the visual patterns below. An implemented pattern does not establish that every screen or state conforms. The owning feature specs govern behavior. The existing wireframes are historical examples only.

The [frontend catalog contract](frontend-design-system.md) (`KBDS`) defines how
these rules become discoverable production components, colocated Storybook
examples and verification. KBUI remains the owner of presentation and generic
interaction requirements. The catalog is not a second design specification.

## Rules

### Geometry, typography and shared layout

- **KBUI-001:** Regular buttons, input outlines, panels and cards must use a **square-cornered/angular** geometry; pill and circular shapes are restricted to functional exceptions such as badges, avatars and indicators.
- **KBUI-002:** Components must consume the semantic tokens and theme rules of `KBWD`, preserving the approximately 80% neutrals / 15% steel / 5% wine-and-gold color balance as a **nonbinding visual guide**.
- **KBUI-003:** Components must not use primitive accent colors as arbitrary body-text or state colors when those combinations fail contrast; accessible semantic variants are permitted.
- **KBUI-004:** Short prominent action labels and featured card headings may use **Schwager W04 Black**; historical/editorial headings and selected application headings may frequently use **Grenze Gotisch**; dense controls, user-entered values and help/validation text must use **Source Sans 3** when necessary for reliable reading.
- **KBUI-005:** Responsive containers must size according to content purpose: forms and reading blocks should have comfortable maximum widths, while tables and dense admin lists may use more horizontal space. Layouts must not stretch a single text column across an ultrawide screen.
- **KBUI-006:** The application shell and site shell may have different compositions, but repeated tokens, brand geometry and basic control behavior must remain coherent.

### Buttons, links and interaction states

- **KBUI-007:** Buttons must have identifiable **primary**, **secondary** and **tertiary/text** variants, plus **destructive** treatment where an owning feature permits a destructive action. A variant indicates action hierarchy, not a new business permission.
- **KBUI-008:** Primary-action color must be **contextual** to theme and surface. Vinho/Ouro are sparing accents, not a requirement that every button use gold/wine fills. Text and icon contrast must remain accessible in all states.
- **KBUI-009:** Interactive controls must support visually and programmatically distinguishable hover (where applicable), keyboard focus, disabled and pending/loading states without depending solely on color.
- **KBUI-010:** Disabled actions must not be visually confused with actions currently processing. A loading/pending state must not show an unsupported success outcome.
- **KBUI-011:** Text links must remain distinguishable from nearby static copy by more than a subtle color difference, including keyboard focus states. Reserve text underlines for actual text links. Buttons, menu options, navigation tabs, back navigation, dashboard shortcuts and card actions must not underline their labels, including on hover. This applies to action and navigation controls rendered as anchors as well as buttons. Use surface, border and focus treatments appropriate to the control.
- **KBUI-012:** Action labels must communicate what the control does. Short ornamental/type-driven labels cannot replace clear accessible names.

### Navigation and shell components

- **KBUI-013:** The public website header must support a **minimalist** composition: official logo on the left, navigation and theme control on the right at sufficiently wide viewports. Exact menu entries are owned by the public-site product/navigation specs.
- **KBUI-014:** The application uses a dark guild-branded shell with global destinations. Regular desktop pages use the sidebar in KBUI-043. Business workflows remain in the content area. The compact match workspace keeps its focused controls.
- **KBUI-015:** On narrow application viewports, primary navigation must collapse into an accessible **hamburger menu** rather than relying on multiple compressed horizontal links.
- **KBUI-016:** Administration and tournament workspaces must use the contextual sidebar pattern in KBUI-043–049, while maintaining brand identity, shared controls and existing access boundaries.
- **KBUI-017:** Navigation controls must announce their labels, current location and expanded/collapsed state where appropriate; mobile menus must be operable and dismissible via keyboard.
- **KBUI-018:** The shared theme control must have an accessible name and a state perceivable without interpreting a sun/moon icon alone.

### Contextual workspace navigation

Approved on 2026-12-27 and refined in the application. See [implementation gaps](../../docs/implementation-gaps.md#contextual-sidebar-navigation) for remaining verification.

- **KBUI-043:** Signed-in regular desktop pages and the guest tournament catalog use one sidebar beside the content. Guest account entry and recovery use a focused split layout with direct access to tournament browsing, appearance and language. Guest tournament workspaces retain their contextual sidebar. Place the guild brand and global destinations above any contextual navigation and account controls at the bottom. For signed-in users, put appearance and language in the account menu on desktop, phones and the focused match workspace. Keep them directly accessible to guests. Identify tournament context by type and name. Use a visible steel boundary in dark mode. Keep the existing palette, typography, square geometry and theme behavior. The public tournament catalog stays a browsing page without a tournament-specific menu.
- **KBUI-044:** The administration sidebar exposes the existing tournament catalog, products, payment reviews, registration changes, refunds and user accounts. Inside a staff tournament, replace that list with the selected tournament's configuration, athletes, waitlist, communication and match-management destinations. Show the tournament name and explicit paths to the administration menu, all tournaments and the public tournament page. Guild-wide queues remain clearly guild-wide unless an owning spec defines tournament filtering.
- **KBUI-045:** Public tournament details and registration share a tournament context with overview, registration and the existing competition phases and results when available under the catalog and access rules. The overview shows empty bracket and podium placeholders before release. When competition is available, it offers shortcuts to its sections and a staff-only management shortcut. A staff-only action may open administration for the same tournament. Preserve sign-in return destinations. A menu entry never grants access or exposes competition before its authorized release.
- **KBUI-046:** On narrow viewports, use one modal drawer sliding in from the left, opened by one accessible hamburger control in the header. This drawer replaces both global and contextual navigation. Its main-menu view contains the existing application destinations with expandable administration sections for staff. Its tournament view contains the current tournament's sections and an explicit Main menu action. Keep a clear path to all tournaments. Keep account, appearance and language controls separate from navigation.
- **KBUI-047:** Use shared sidebar items, active indicators, context labels, breadcrumbs and drawer behavior for staff and public workspaces. Route layouts provide destinations and visibility. Indicate the current destination with text weight and a surface or boundary treatment, plus programmatic current-page state. Preserve keyboard focus and the no-underline policy for navigation. Use tabs only for closely related views inside a section. Keep discipline selection a labeled selector rather than another navigation level. Desktop breadcrumbs and mobile context labels must identify the tournament and current section.
- **KBUI-048:** The drawer has an accessible name, expanded state, a visible close control and a scrollable destination list. Move focus inside on opening, contain focus while modal and make background content inert. Escape, the platform back action and a backdrop tap dismiss it. Restore focus to the trigger on dismissal. After destination selection, close the drawer and move focus to the destination heading. Opening or closing navigation must not reset form values. Preserve a usable layout with long translated labels, large text, short screens and reduced motion.
- **KBUI-049:** Keep stable URLs, reloadable deep links and browser Back/Forward behavior. Switching sections preserves the selected tournament and relevant discipline. Returning to a catalog restores its search, filters and page. A match returns to its originating phase, discipline and round where known. Keep the existing compact match workspace rather than adding persistent navigation around scoring controls. Navigation changes must not submit or silently discard edited form data. Keep domain authorization and status rules unchanged.

  Public competition URLs may include a `round` query parameter alongside `view` and `discipline` to restore the selected round after a reload or match visit. Catalog filters and pagination are retained for the current browser session. Public and staff catalogs retain their state separately.

- **KBUI-050:** On desktop, provide a labeled control to collapse and restore the sidebar. The collapsed sidebar keeps labeled, icon-only global destinations, the account control and the restore control. Expose the expanded state to assistive technology. On mobile, show a visible menu label beside the drawer icon and keep the control large enough for touch.

### Application page headers and account entry

- **KBUI-051:** Use the shared application page header for regular pages. Its context row contains either an eyebrow or a breadcrumb trail. Use the same uppercase, small, weighted and letter-spaced treatment for both so the title starts at a consistent vertical position. Breadcrumb ancestors are links, the current page is text, and separators are decorative. Do not style breadcrumbs as buttons or underline them on hover. A contextual breadcrumb provides parent navigation without a duplicate back link. Place the title, optional concise description and optional action above a thin divider. Wrap long labels and stack the action on narrow screens.
- **KBUI-052:** Guest sign-in, sign-up, email verification and password recovery use the full-width split account frame. On desktop, the charcoal identity panel holds the guild logo and Latin motto, with a smaller localized translation. The other panel holds a constrained form. Keep appearance and language controls at the top edge and provide a direct link to public tournaments. On phones, stack the compact identity panel above the form. Use the same frame for the recovery-link password form. The signed-in change-password page uses the regular application shell and page header with a constrained form and no identity cover. Preserve the authentication flow and return destination under AUTH.
- **KBUI-053:** The account identity panel displays “Per ferrum, veritas. Per dolorem, doctrina.” in Latin, followed by the localized Portuguese or English text in smaller type. Mark the Latin text with its language. Use the existing guild logo asset. The Google sign-in action includes the multicolor Google mark alongside its label. The mark is decorative to assistive technology.

### Application dashboard and tournament details

- **KBUI-054:** The signed-in home uses the shared page header and three ordered sections: next competition, other personal registrations and tournament discovery. Give section headings an icon and separate sections with steel dividers and vertical space. Show the next event in a bordered feature surface. Present other registrations and tournaments as compact bordered rows. Show up to three other tournaments with a link to the catalog. Apply the visibility, loading, error and empty rules in CAT-018.
- **KBUI-055:** On the tournament overview, place the prominent full-width registration action after the competition shortcuts, with extra separation above it. Use an imperative label such as “Inscrever-me” or “Register”. On the registration page, show the tournament cover across the available content width when event data is available. Place the event type and name in the tournament details card beside the registration flow on wide screens and in the stacked layout on narrow screens. Keep guest sign-in, loading, invalid-link and access states distinct under REG and AUTH.
- **KBUI-056:** Tournament settings use the shared header and independently collapsible, icon-labeled sections with expand-all and collapse-all controls. Separate the destructive action in a clearly identified danger zone with its explanation, confirmation and cancel controls. Keep saving and section controls visually distinct from deletion. Preserve draft values and reveal invalid sections under ADM.

### Surfaces, cards and information density

- **KBUI-019:** **Flat surfaces with thin, legible boundaries** are the default for forms, administrative lists and ordinary informational cards.
- **KBUI-020:** **Subtle elevation** may distinguish featured tournament cards or selected promotional modules; shadows are not required for every surface and must not replace borders as the only structural cue.
- **KBUI-021:** Event cards may display event-specific marks, imagery and controlled accent colors, but their common action, status and metadata components must keep KB semantics and accessibility.
- **KBUI-022:** Secondary steel-toned structure should remain visible without treating the base Cinza Aço value as universally accessible small text or low-contrast border against every background.
- **KBUI-023:** Cards must preserve readable titles, metadata and actions when optional images, location, prices or schedule values are missing. Unknown values must not be invented or shown as confirmed.

### Forms and operational data

- **KBUI-024:** Form labels must be persistently identifiable, associated with their fields and legible even when the field contains input; placeholders must not be the sole source of a field label.
- **KBUI-025:** Form values, field instructions, privacy disclosures, validation and error explanations must favor Source Sans 3 and readable layouts; brand display type must not override functional clarity.
- **KBUI-026:** Required/optional state, input constraints and errors must be explained through accessible text or equivalent programmatic association, not color alone.
- **KBUI-027:** Validation feedback must identify the specific affected field or section; focus/error summary behavior must not imply submission success when validation fails.
- **KBUI-028:** Input, select, checkbox, radio, textarea, upload and date controls must have coherent focus, disabled, invalid and completed presentations. The permitted values, file limits and required steps come **only** from the owning feature spec.
- **KBUI-029:** Tables and dense operational data must use readable headings, clear row/column relations and practical narrow-width strategies. If an inner table scroller is needed, it must not create unintended horizontal overflow for the whole page or hide essential actions without discoverability.
- **KBUI-030:** Dialogs and overlays must expose a clear title, closing path and appropriate keyboard/focus behavior; they must not become a substitute for workflow or permission checks specified in backend/domain requirements.

### Statuses, feedback and motion

- **KBUI-031:** Success, error, warning, informational and pending notices must include **text plus a suitable icon/label**, with accessible semantic colors as a secondary cue.
- **KBUI-032:** The interface must distinguish **business statuses that are materially different** under the owning specs, including “lotado mas inscrições abertas”, “encerrado”, “pagamento em análise”, “pagamento aprovado, em espera” and “inscrição confirmada” where applicable. This rule governs clear presentation, not state transitions.
- **KBUI-033:** A displayed confirmation, success notice, progress step or badge must reflect the actual state supplied by the owning workflow; visual feedback may not preempt backend verification.
- **KBUI-034:** Empty, loading, unavailable, error and not-configured views must be distinguishable, preserve relevant context and offer only actions supported by the owning feature.
- **KBUI-035:** Motion and feedback animations must be restrained and functional; hover-only or scroll-triggered effects must not block completion and nonessential movement must respect reduced-motion preference.

### Assets and exceptions

- **KBUI-036:** Historical flourishes in reusable components should be minimal: occasional separators, title treatments or background textures, not ornamental borders on each form field, table or action.
- **KBUI-037:** Components serving event registration, proof upload, payments or staff decisions must remain standard Karlbrüder components even when adjacent event headers/covers have their own visual brand.
- **KBUI-038:** New component variants must not silently introduce additional domain statuses, permissions, navigation destinations or routes absent from an owning feature spec.

### Tournament administration presentation

- **KBUI-039:** Tournament administration follows the approved light/dark preview of 2026-12-27. Use a compact page heading and action row instead of a large wine banner. Use square cards with shallow covers, restrained dividers and aligned metadata. At desktop widths the staff catalog uses two columns. At phone widths it uses one column. Preserve the existing action labels, statuses and pagination.
- **KBUI-040:** Use the shared charcoal/ivory canvas and surface tokens. Light cards are subtly lighter than the ivory canvas. Dark cards use a neutral charcoal surface without a green cast. Primary actions use charcoal on light surfaces and ivory on dark surfaces. Links use accessible wine in light mode and antique gold in dark mode. Steel supports the structure. Avoid repeating gold section borders, gradients, inset ornamental frames and lift animations.
- **KBUI-041:** Ordinary cards, panels and controls use zero corner radius and one-pixel boundaries where needed. Group settings through spacing and headings rather than repeated accent decoration. Use 24px between desktop catalog cards and 20px on phones. Form controls retain at least 44px interaction height. Preserve visible keyboard focus and responsive form groups.

- **KBUI-042:** The public tournament catalog shares the staff catalog's square cards, shallow covers, theme tokens and metadata hierarchy. Both catalogs share a compact header with a Grenze Gotisch title, the subtitle “Eventos, inscrições e competições.” and a status dropdown on the left with a search field on the right. Stack the controls on phones. Keep date-range fields in a disclosure below the main toolbar, alongside clear filters and the result count. Staff retain the create action and Administration eyebrow. Public browsing uses the Explore eyebrow (“Explorar” in Portuguese). Keep public visibility rules and tournament links. Both catalogs use a two-pixel hover boundary in Vinho Profundo `#782A36` in light mode and Ouro Antigo `#B49A61` in dark mode, without shifting card content or changing card dimensions. Keyboard focus remains a separate visible outline.

## User flow or contract

### Component selection by context

| Context | Default presentation | Supported exceptions |
| --- | --- | --- |
| Public site navigation | Minimal logo-left/navigation-right header | Collapsed mobile navigation; theme control |
| Application navigation | Branded sidebar with global and contextual navigation, collapsible to global icons | One contextual modal drawer on narrow screens, focused match workspace |
| Form page | Constrained content width, flat panels, persistent labels | Wider forms only when structurally justified |
| Administrative table | Readable compact rows and access to available width | Inner scroll or responsive row view where necessary |
| Tournament card | Flat or subtly elevated card with event artwork | Event-specific accent/mark; standard KB actions |
| Primary action | Context-aware fill/contrast with square corners | Prominent Schwager short label where legible |
| Historical/editorial heading | Frequent contextual Grenze Gotisch | Schwager for prominent brand/sport heading |
| Field/error/status explanation | Source Sans 3, text + meaningful icon where appropriate | No ornamental font for dense/critical information |

### Existing wireframes: design review mapping

The following are **presentational references**, not new product policies or evidence of implementation:

| Wireframe | Component emphasis | Owning behavior remains in |
| --- | --- | --- |
| `WF-01/public`, `WF-02/open/full/unknown` | Catalog cards, event marks, event details, unknown facts | `CAT`, `CAP`, `MONO` |
| `WF-03/login`, `WF-03/unavailable` | Authentication form, field help, service error | `AUTH` |
| `WF-04/adult/minor/invalid/duplicate` | Form groups, field validation, consent presentation | `REG`, `PRIV` |
| `WF-05/initial/rejected/fileerror` | Upload presentation, validation, resubmission cues | `PAY` |
| `WF-06/review/confirmed/waitlist` | Distinct status notices and step indicators | `REG`, `PAY`, `CAP` |
| `WF-09/queue`, `WF-10/available/full/race` | Staff table, review controls, safeguards and conflict feedback | `ADM`, `PAY`, `CAP` |
| `WF-11`–`WF-16` | Future or later-capability shell patterns | Respective owning specifications; not first-release delivery commitments |
| `WF-17/current/currentadmin` | Existing home actions in a proposed layout | `AUTH`, `REG` |
| `WF-17/list/empty/loading/error/admin`, `WF-18`–`WF-22` | Proposed home and staff workspace states | `AUTH`, `REG`, `ADM`, `CAT`; not evidence of delivery |

### Functional boundaries

- Styling a button “Confirmar inscrição” does not establish that an enrollment is complete or a seat reserved.
- Rendering a payment proof upload does not establish that the payment succeeded; the existing `PAY` rules govern verification.
- Showing an internal tournament or staff action is controlled by `CAT`/`AUTH`/`ADM`, not a CSS visibility rule.
- A custom event theme must not change shared controls so much that their meaning or interaction becomes inconsistent across events.

## Acceptance criteria

- **KBUI-AC-001:** Given regular controls in both applications, when their geometry is inspected, then buttons, fields and ordinary panels use the approved angular visual language without default rounded-card/pill styling.
- **KBUI-AC-002:** Given a button in primary, secondary and tertiary variants, when rendered on each supported theme, then the action hierarchy is distinguishable and label/icon/focus contrast remains accessible.
- **KBUI-AC-003:** Given a disabled action and a pending action, when both states are presented, then the user can distinguish them without color-only clues and no false success is announced.
- **KBUI-AC-004:** Given keyboard-only navigation, when moving through buttons, links, forms and menus, then focus is visible, semantic labels are available, and controls can be used without a mouse.
- **KBUI-AC-005:** Given a narrow regular application viewport, when the header is rendered, then navigation is accessible through a hamburger control and the interface does not depend on squeezed horizontal links. Focused account entry instead provides its direct tournament link and preference controls.
- **KBUI-AC-006:** Given an opened mobile navigation menu, when the user activates its close control or an appropriate keyboard dismissal, then it closes while preserving understandable focus/navigation behavior.
- **KBUI-AC-007:** Given a normal data-entry form, when the field receives a value or focus, then its label stays identifiable and field instructions remain available.
- **KBUI-AC-008:** Given an invalid form state such as `WF-04/invalid`, when the errors appear, then the affected inputs and explanations are identifiable and the UI does not report the action as successful.
- **KBUI-AC-009:** Given proof rejection in `WF-05/rejected`, when the user reads the notice, then the reason and supported next step are communicated in text with an icon/semantic cue, without claiming the registration was cancelled.
- **KBUI-AC-010:** Given `WF-02/full` and `WF-02/closed`, when the event states are displayed, then the UI visibly distinguishes a full-but-still-open event from a closed event.
- **KBUI-AC-011:** Given `WF-06/waitlist` and `WF-06/confirmed`, when their panels render, then the paid-waiting state never visually claims that a place has been confirmed.
- **KBUI-AC-012:** Given `WF-02/unknown`, when event configuration is missing, then the component identifies the missing/unknown information without replacing it with example dates, fees or venue claims.
- **KBUI-AC-013:** Given an ultrawide viewport and a narrow side-by-side browser window, when rendering a form, then the reading/form width remains practical and essential controls fit without page-level clipping.
- **KBUI-AC-014:** Given a dense staff list on a narrow viewport, when the user accesses its rows/actions, then the table or alternate representation remains operable and document-level horizontal overflow is avoided.
- **KBUI-AC-015:** Given a featured event card and an ordinary administrative card, when compared, then the featured card may use restrained elevation while the administrative card remains primarily flat and bordered.
- **KBUI-AC-016:** Given a tournament with a custom visual identity, when opening its registration with event data available, then its cover and event name remain recognizable without changing the structure or meaning of the KB form controls.
- **KBUI-AC-017:** Given a dialog opened by a supported workflow, when using keyboard navigation, then the title, actions and dismissal behavior are accessible and focus is managed appropriately.
- **KBUI-AC-018:** Given a page in either theme, when the theme preference changes, then form labels, controls, statuses and focus styles adopt valid semantic tokens without losing entered values.
- **KBUI-AC-019:** Given a user requesting reduced motion, when interactive transitions run, then nonessential animation is reduced or omitted without hiding information.
- **KBUI-AC-020:** Given a staff payment-review state such as `WF-10/race`, when conflicting capacity information is displayed, then the UI communicates the backend outcome accurately and does not represent a successful confirmation that was not granted.
- **KBUI-AC-021:** Given an admin entering a tournament on desktop, when moving between configuration, athletes, waitlist, communication and match management, then one sidebar retains the tournament context and identifies the current section. The main menu and all-tournaments paths remain available.
- **KBUI-AC-022:** Given a public tournament or registration deep link, when opened by a guest, participant or staff member, then navigation reflects that viewer's permitted destinations and preserves the tournament through any required sign-in. Unreleased competition stays inaccessible.
- **KBUI-AC-023:** Given a phone viewport, when opening navigation from a staff or public tournament, then one modal drawer shows that context. Switching to Main menu exposes the appropriate global destinations without a second navigation bar or bottom tabs.
- **KBUI-AC-024:** Given an open drawer, when using keyboard navigation, Escape, platform back, backdrop dismissal or a destination link, then modal focus, background inertness, closing and subsequent focus match KBUI-048. Verify long Portuguese and English labels, both themes, large text and short screens.
- **KBUI-AC-025:** Given filtered catalog results or a selected competition phase, discipline and round, when opening a destination and returning through navigation or browser history, then the relevant context is restored. Opening and dismissing the drawer leaves entered form data intact. Leaving an edited form never silently discards changes. The focused match workspace remains usable.
- **KBUI-AC-026:** Given a root page and a nested page using the shared header, when their context fits on one line, then their titles share the same vertical alignment. Parent breadcrumbs are usable links and do not look like buttons or gain underlines on hover.
- **KBUI-AC-027:** Given a guest account screen at desktop and phone widths, when it renders, then the identity, localized motto, form, preferences and public tournament link remain readable and usable. Signed-in password change omits the cover.
- **KBUI-AC-028:** Given a home with a next event, other registrations and other events, when it renders, then the sections appear in that order with icon headings and separators. When a conditional section has no items, it is omitted under CAT-018.
- **KBUI-AC-029:** Given a tournament overview and registration page with available event data, when viewed on desktop or phone, then the registration action follows the competition shortcuts and the cover and details remain readable without horizontal page overflow.
- **KBUI-AC-030:** Given tournament settings with multiple sections, when expanding, collapsing or submitting invalid data, then section controls and the danger zone remain distinct and draft and validation behavior follows ADM.

## Implementation baseline

The application implementation is the current visual reference for this revision. See [global tokens](../../frontend/src/app/global.css), [page header](../../frontend/src/components/page-header.tsx), [application shell](../../frontend/src/app/routes/application-layout.tsx), [account frame](../../frontend/src/features/auth/components/auth-page-frame.tsx), [home](../../frontend/src/app/routes/home-route.tsx), and [tournament settings](../../frontend/src/app/routes/staff/staff-tournament-detail-route.tsx). This source review does not establish visual or accessibility compliance for every page and state.

- The supplied wireframe review described a static HTML/CSS/JS artifact with 16 screens and 57 states on 2026-11-04. The [repository wireframe review](app-wireframes/README.md#design-verification) records 22 screens and 103 states checked on 2026-11-05. It separates illustrative layout from product rules.
- `wireframes.css` contains example `.app-header`, `.button`, `.panel`, `.event-card`, `.field`, `.notice`, `.tag`, `.table-wrap`, `.auth-layout` and responsive container-query rules; values include `--radius:8px`, Arial and Georgia, which do **not** constitute approved final geometry or typography.
- `wireframes.js` contains state-specific screen renderers and event-driven demo navigation, but states, forms, uploads, payments and authentication are simulations, not tested production flows.

## Open questions

None blocking this shared component contract. Detailed component measurements and implementation mechanics are engineering/design decisions after inspecting the actual frontend codebase.

## Implementation decisions

- The frontend component catalog uses Storybook inside `frontend/` under KBDS. Inspect existing components and route composition before consolidating implementations. Keep CSS custom properties as the initial token implementation. A shared package, styling framework, component kit or landing migration is not part of the selected catalog direction.
- Implement primitive colors and semantic colors separately; account for theme and component context. Test actual contrast, not just token names.
- Avoid hard-coded event colors inside generic form fields; event identity should enter through explicit banner/accent/cover slots without overriding universal form/status controls.
- Keep state vocabulary and access rights sourced from `CAT`, `AUTH`, `REG`, `PAY`, `CAP`, `ADM` and `PRIV`. Design fixtures must not be treated as live tournament facts.
- Use direct component story references and owning rule IDs for current review. Historical wireframe IDs may supplement an explicit historical comparison. They do not define required appearance or replace product acceptance criteria.
- Maintain accessible component states, focus, semantics, readable widths, keyboard navigation and reduced motion across both themes before considering the visual treatment done.

## Related specifications

- [Web design foundations](web-design-foundations.md) — shared tokens, themes, type and brand (`KBWD`).
- [Frontend design system and component catalog](frontend-design-system.md) (`KBDS`), production reuse, story coverage and agent verification.
- [Institutional website experience](institutional-site-experience.md) — public-page application of components (`KBWEB`).
- [Application wireframe review](app-wireframes/README.md) — WF-01 through WF-22, illustrative states.
- Owning behavior specs: [public website](../public-website/presentation-and-navigation.md) (`WEB`), [catalog](../tournaments/catalog.md) (`CAT`), [registration](../tournaments/registration.md) (`REG`), [payments and confirmation](../tournaments/payments-and-confirmation.md) (`PAY`), [capacity and waitlist](../tournaments/capacity-and-waitlist.md) (`CAP`), [administration](../tournaments/administration.md) (`ADM`), [consent and privacy](../tournaments/consent-and-privacy.md) (`PRIV`), and [authentication and access](../identity/authentication-and-access.md) (`AUTH`).
