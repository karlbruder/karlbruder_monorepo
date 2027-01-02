# Frontend design system implementation handoff

**Created**: 2027-01-01
**Last updated**: 2027-01-01

## Current state

The `feature/frontend-design-system` branch contains the documentation preparation.
The preparation preceded implementation. Storybook and a first sign-in migration
are now present. See the [implementation guide](frontend-design-system-guide.md)
for actual coverage and verification. This handoff remains the full implementation
brief, not evidence of completion.

The [catalog specification](../specs/design/frontend-design-system.md) owns KBDS
requirements. [KBWD](../specs/design/web-design-foundations.md) and
[KBUI](../specs/design/shared-ui-components.md) retain visual and interaction
ownership. [Frontend instructions](../frontend/AGENTS.md) retain code boundaries.

## Prompt for the implementation agent

Copy the following prompt into the implementation agent's chat:

```text
Implement Karlbrüder's frontend design system and Storybook catalog on the
existing feature/frontend-design-system branch. This is direct implementation
work, not an invocation of an issue lifecycle skill. Inspect the current branch
and worktree first. Preserve the documentation preparation and other edits.
Do not stage, commit, push, publish or create an issue or PR.

Read root AGENTS.md and applicable child instructions. Start with:
- specs/design/frontend-design-system.md (KBDS, catalog and reuse contract)
- specs/design/web-design-foundations.md (KBWD, visual foundations)
- specs/design/shared-ui-components.md (KBUI, presentation and interactions)
- specs/decisions/0006-frontend-application-structure.md
- frontend/README.md and frontend/AGENTS.md
Read owning product specs only for the workflows you touch. The design index
marks historical wireframes as outdated. They are not the implementation target.

Deliver a useful working catalog and adoption in real application screens.
Do not stop after scaffolding Storybook or generating demonstration components.

1. Inspect the current React/Vite toolchain, shared components, global and route
   styles, providers, translations, appearance hook and isolated test setup.
   Inspect representative rendered application screens at phone and desktop
   widths. Choose a form and a data/feedback screen for the first migrations.
   Inventory recurring implementations, proposed baselines, intentional variants
   and consumers that will remain to migrate. Keep this inventory in an
   implementation guide under docs/, linked from frontend/README.md.

2. Install a compatible stable Storybook React/Vite setup within frontend/.
   Keep all packages and lockfile changes there, with .storybook/ configuration.
   Add documented commands to start, build and check it. Preserve the existing
   application ports, production build and deployment. Do not create a root
   storybook/storyboard app, a separate UI package or an application catalog route.

3. Render the actual application styles, tokens and licensed fonts. Use focused
   decorators and deterministic synthetic fixtures, without mounting main.tsx or
   the full authenticated AppProvider. Provide theme and Portuguese/English
   controls and viewport examples. Reuse actual translation resources and theme
   mechanics without leaking preferences or query state between examples.
   Prevent live Auth, backend, storage and telemetry requests. No real credentials
   or personal records may be required. Retain production environment validation.

4. Consolidate shared production components and colocate their *.stories.tsx.
   Start with buttons, labeled controls, validation feedback and form actions.
   Cover the recurring controls actually used: input, select, textarea, checkbox
   and radio where present. Then cover recurring surfaces, alerts/status badges,
   dialogs/toasts, page headers, table presentation and navigation, reusing the
   existing implementations. Keep feature-owned components in their features.
   Do not introduce a component kit, styling framework or universal form/table
   abstraction merely to populate the catalog. New dependencies need a concrete
   need and compatibility check. Storybook itself is the selected catalog tool.

5. Document purpose, variants, usage, accessibility and applicable KBWD/KBUI rules
   with the examples. Include supported interactive and feedback states, long
   labels and representative light/dark, pt/en and phone/desktop coverage.
   Add pattern stories for real recurring compositions. Use stable direct story
   links. Examples import production components, never copied markup or
   catalog-only CSS that makes them appear compliant.

6. Migrate the selected real form and data/feedback screen, plus consumers of
   consolidated components where needed for a coherent replacement. Preserve
   routes, permissions, validation, payloads, state, copy and translations.
   Remove unused superseded styles after finding all consumers. Keep a precise
   remaining-consumer inventory instead of claiming every page is migrated.
   Extract shared style dependencies when required so a story and a screen do
   not depend on route stylesheet import order. Update source links if files move.

7. Preserve feature, staff and test-helper import boundaries. Configure lint and
   type checking deliberately for story/decorator files. Production code must
   not import stories or testing helpers. Inspect the normal application's build
   graph and assets to verify catalog code, fixtures and output are excluded.

8. Add meaningful browser interaction and automated accessibility checks and a
   reproducible screenshot comparison path for representative stories. Inspect
   initial baselines against the approved design. Do not bless all current
   appearances automatically. Do not require a hosted or paid service or an MCP
   connection. Run application tests through compose.test.yml with a unique
   project name and down -v cleanup. Use an appropriate isolated browser runner
   for catalog checks. If the runner needs Compose/Docker changes, make the
   minimum test-only integration required and document it. Do not change existing
   application ports or production topology. Run relevant lint, type/build,
   translation parity, catalog build and focused checks. Inspect migrated screens
   in the browser. Report unavailable checks and their concrete blockers.

9. Update setup docs with commands that actually work, direct story references,
   how to add/change a component and how to review a visual difference. Maintain
   Created and Last updated dates as required. Keep requirements in their owning
   specs and operational details in guides. Replace pending status only when
   implementation and verification justify it.

Work incrementally and keep progress updates concise. Do not silently invent
business rules or resolve instruction conflicts. Continue independent work if
a particular verification environment is unavailable. Do not spawn sub-agents
unless separately authorized by the user or applicable instructions.

Finish with implemented components/patterns, migrated consumers, remaining
coverage, checks actually run, manual visual evidence, blockers and deviations,
and a suggested Conventional Commit message. Leave all changes unstaged.
```

## Completion evidence

Evaluate delivery against KBDS-AC-001 through KBDS-AC-009. The inventory, direct
story references and verification report should make partial coverage explicit.
A successful catalog build alone does not establish adoption or visual fidelity.
