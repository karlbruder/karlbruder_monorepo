# Frontend review checklist and examples

Use this as a search and reasoning aid. Read `frontend/AGENTS.md` first. Check
its current wording and exceptions before calling an example a violation. These
examples are illustrative fragments, not additional requirements. Do not
assume a search match is sufficient evidence.

For each touched module, classify it as production, story, test or setup.
Follow the steps below where applicable. Record which checks you covered.

## 1. Translation and catalog

- Inspect added JSX text, accessible names, placeholders, error messages, and
  strings passed to components **and to stories**. Trace props to where they
  are rendered. For authored interface copy, `title="Participantes em espera"`
  in a story stays Portuguese when the language changes. A suitable example is
  `const { t } = useTranslation("registration"); return <h2>{t("participantsOnWaitlist")}</h2>`.
  A name or product description from a synthetic API fixture represents domain
  data and need not change with the toolbar. Brand names, icons, technical
  identifiers and catalog documentation are not automatically interface copy.
  (Internationalization. Design system and component catalog.)
- For a new key, locate both `pt` and `en` entries in `src/locales/`
  (for example `registration.ts`). Follow the namespace in `src/lib/i18n.ts`.
  `t("Welcome, {{name}}", { name })` uses a sentence as a key;
  `t("greeting", { name })` with matching resource entries uses a descriptive
  key. For numbers or plurals, check locale formatting and plural keys. For
  backend errors, trace the identifier-to-key mapping rather than displaying the
  server message. Existing server-provided content is data, not a translation key.
  (Internationalization.)
- For each added or changed visual component, locate the colocated story at the
  reviewed revision. A new `alert.tsx` with no `alert.stories.tsx` is a candidate;
  check for the documented isolation blocker and recorded remaining coverage.
  A route-only composition, provider or hook does not require its own story.
  A story that copies a component's markup or depends on live authentication
  violates the catalog contract. A synthetic fixture with the real production
  component and appropriate providers is the intended pattern. Inspect actual
  consumers when a shared replacement is introduced, not just the story.
  (Design system and component catalog.)

## 2. Ownership and dependencies

- Trace changed imports from the importing file. A production
  `features/tournament/...` import from `features/auth/...` or `src/app/...`
  crosses a feature boundary. A route composing both features is permitted.
  A production import from `@/testing/...` is prohibited. A story-only import
  of synthetic helpers is permitted. Check staff-only imports against the staff
  table: the public side of a feature cannot import its `staff/` subtree, but
  that feature's staff code may import its public side. Test exceptions differ.
  (Files and imports. Dependency direction.)
- A request function placed in `features/tournament/components/` belongs in the
  feature's `api/`, and a query hook belongs in `hooks/`. A component prop type
  may stay beside its component. An API response shape belongs in `api/schemas.ts`.
  A small one-off response may stay inline in the call. A request scope
  never sent to the backend can stay with its function.
  (Design and ownership. Where types live. Feature requests and forms.)
- For source modules, a new relative `../../...` source import is a candidate
  for the direct `@/` alias rule. Inspect the whole edited file for relative
  source imports and check
  for PascalCase filenames. The cleanup rules also cover existing violations
  in edited files. Leave untouched files alone. A
  colocated Vitest file named `widget.spec.tsx` violates the `.test.tsx` naming
  rule and is not included by the current Vitest configuration. The separate
  Playwright catalog suite is not a colocated component test. (Files and imports;
  Tests and review.)

- Trace a form from its route to the feature hook and request function.
  A route may use a query hook. A route implementing the domain request
  bypasses feature ownership. Check for `apiFetch` in domain APIs and the
  Supabase client in auth APIs. Inspect submitted payload and error tests.
  (Routes, providers, and UI. Feature requests and forms. Tests and review.)
- Trace client state and server records separately. Storing a selected ID
  in Zustand can be valid. Copying Query records into Zustand violates
  Libraries and state. Inspect dependency additions against that section.

## 3. Evidence and reporting

- For UI changes, consult the current design index and applicable vocabulary.
  Check available desktop and phone evidence for relevant states, focus,
  localization and overflow. State which views were unavailable. Source or
  Storybook alone cannot establish a screen match. Exclude obsolete wireframes
  unless explicitly requested. (Visual design.)
- Check that the relevant story, translations, actual consumer, and test are in
  the selected revision, including unchanged files where appropriate. A missing
  file in the diff alone proves nothing. Do not infer that visual checks, Compose
  tests, or parity checks were skipped merely because results are not committed.
  Report missing evidence as unverified. (Visual design. Internationalization;
  root Implement and verify.)
- Record which changed visual components, user-facing strings, dependency edges,
  stories, and verification evidence were inspected. Identify unchecked paths.
