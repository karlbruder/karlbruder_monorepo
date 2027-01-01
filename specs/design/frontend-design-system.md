# Frontend design system and component catalog

**Created**: 2027-01-01
**Last updated**: 2027-01-01

| Field | Value |
| --- | --- |
| Status | Accepted direction. Component catalog implementation partial |
| Scope | The React application in `frontend/` |
| Source | Product-owner approval on 1 January 2027 |
| Rule prefix | `KBDS` |

## Goal

People and agents can find, inspect and reuse the actual application components
without visiting every application page. Visible examples, usage guidance and
focused checks make differences explicit and help prevent unintended drift.

## Ownership

| Owner | Contract |
| --- | --- |
| [Web design foundations](web-design-foundations.md) (`KBWD`) | Brand, typography, semantic visual roles, themes, accessibility and responsive constraints |
| [Shared UI components](shared-ui-components.md) (`KBUI`) | Component presentation, interaction states and shared composition patterns |
| This specification (`KBDS`) | Catalog structure, source reuse, story coverage and agent verification |
| Production component and stylesheet | Executable implementation and supported props |
| Colocated story and usage documentation | Reproducible examples and guidance for that implementation |
| Owning product specification | Domain behavior, permissions, routes and state transitions |

An existing implementation or screenshot is evidence to review. It does not
override the design or product contracts. Intentional visual differences need a
documented purpose. Do not encode every existing inconsistency as a new variant.

## Rules

### One implementation, two viewers

- **KBDS-001:** Storybook configuration lives in `frontend/.storybook/`. Its dependencies, scripts and lockfile belong to `frontend/`. Do not create a root `storybook/` or `storyboard/` project, a separate UI package, or an application catalog route for this work.
- **KBDS-002:** Stories directly import production components through the existing `@/` alias. They must not copy production markup, fork component CSS, or use catalog-only appearance overrides to make a component match the design.
- **KBDS-003:** The application and catalog consume the same semantic tokens, global styles and licensed font assets. CSS custom properties remain the initial token implementation. Token values have one executable owner. A foundations story renders those values rather than maintaining a second palette. Shared style dependencies must work without relying on route import order.
- **KBDS-004:** Shared components remain in `src/components/`. Feature components remain with their feature, including staff ownership. Put `*.stories.tsx` beside the component. Put catalog configuration and decorators in `.storybook/`, and reusable fixture or mock helpers in `src/testing/`. Production modules import neither stories, catalog configuration nor test helpers. Preserve existing feature and staff import boundaries.

### Reproducible examples

- **KBDS-005:** Organize the catalog into Foundations, Components, Patterns and feature groups. Each covered component documents its purpose, supported props and variants, when to use it, accessibility expectations and applicable KBWD/KBUI rules. Use stable descriptive story identifiers and link directly to examples.
- **KBDS-006:** Cover relevant normal, hover, keyboard-focus, disabled, pending, invalid, empty, error and success states. A state is required only when the component supports it. Loading must remain distinguishable from disabled. Include interaction-driven examples when a static prop cannot represent the state faithfully.
- **KBDS-007:** Provide light/dark and Portuguese/English controls using the application's actual theme rules and translation resources. Check representative phone and desktop widths, long labels, large text and reduced motion where relevant. Avoid generating every possible combination when representative examples cover the risk.
- **KBDS-008:** Stories use deterministic synthetic fixtures and mocked callbacks or requests. Rendering and testing a story must not require a running backend, hosted Supabase account, real credentials, private uploads or production data. Use only the providers a story needs. Do not mount the application entry point or full authenticated provider tree by default. Reset fixture state, caches and preferences between isolated examples.
- **KBDS-009:** Pattern examples compose production components for recurring arrangements such as form actions, filter toolbars and empty tables. Features retain domain validation, requests, permissions and workflow state. Do not build a universal form or table framework solely to populate the catalog.

### Adoption and verification

- **KBDS-010:** Inventory current implementations and inspect representative rendered screens before consolidating a component. Record the chosen baseline, intentional variants and remaining consumers. Update real consumers when introducing a shared replacement. Remove superseded styles when no consumers remain. A catalog-only replacement does not complete migration.
- **KBDS-011:** Before creating or changing a visual component, inspect Storybook, the migration inventory, applicable design guidance and related examples. Reuse supported production components. Add a colocated story for every new shared or feature-owned visual component. When changing an existing visual component without a story, add one in the same change. Update stories, guidance and real consumers with the implementation. Route-only composition, providers, hooks and nonvisual modules do not need their own stories solely because they render or support components. Do not extract components only to make stories. Record and report a concrete isolation or environment blocker if a required story cannot be completed. Inspect affected stories and the affected application screen at desktop and phone widths before claiming visual compliance.
- **KBDS-012:** Verify meaningful keyboard and interaction behavior and run automated accessibility checks for covered components. Use deterministic screenshot comparisons for representative approved appearances. Review the initial baseline against the design contract and review later differences before accepting new baselines. Passing automated checks does not establish full accessibility or page fidelity.
- **KBDS-013:** Keep the catalog development-only. Its entry points, fixtures, documentation and output must stay outside the production application's reachable module graph and deployed static assets. The normal application build must remain independent of the Storybook build. Published previews, hosted visual services and MCP connections are separate integration choices. The initial catalog must work without them.
- **KBDS-014:** Keep application tests on the isolated `compose.test.yml` path with a unique project name and cleanup. Browser-based catalog checks need an appropriate isolated runner and browser dependencies. Report unavailable checks explicitly. Keep existing development ports and production deployment boundaries.

## Proposed source layout

```text
frontend/
  .storybook/
    main.ts
    preview.tsx
  src/
    app/
      global.css
      routes/
    components/
      button.tsx
      button.css
      button.stories.tsx
    features/
      tournament/
        components/
          tournament-card.tsx
          tournament-card.stories.tsx
    testing/
```

Names illustrate ownership. Do not create unused folders or rename an existing
component only to match this example. If shared styles move, both viewers must
import the same replacement and affected source links must be updated.

```mermaid
flowchart TB
    Rules["KBWD and KBUI contracts"] -.-> Shared
    subgraph Frontend["frontend/"]
        Styles["Shared tokens, styles and fonts"] --> Shared["Production components"]
        Shared --> App["Application screens"]
        Shared --> Stories["Colocated stories"]
        Styles --> Catalog["Storybook viewer"]
        Stories --> Catalog
        Fixtures["Synthetic fixtures and focused decorators"] --> Catalog
    end
    Agent["Agent: discover and inspect"] --> Catalog
    Agent --> Reuse["Reuse components or update their contract"]
    Reuse --> Verify["Check stories, tests and affected app screens"]
```

## Acceptance criteria

- **KBDS-AC-001:** A contributor can start and build the catalog using documented frontend commands. There is no separate root catalog application.
- **KBDS-AC-002:** Changing a covered production component updates its application consumers and catalog examples through the same source import. Catalog styling does not conceal differences.
- **KBDS-AC-003:** Foundations examples render the actual tokens and fonts. Theme and language controls update representative examples with no external service access.
- **KBDS-AC-004:** A covered component has usage guidance and reproducible examples for its supported states, including keyboard behavior and long translated content where relevant.
- **KBDS-AC-005:** A real application form and a representative data or feedback surface use the documented shared components. Migrated consumers have no unused superseded implementations or styles.
- **KBDS-AC-006:** Existing dependency and staff boundaries still reject forbidden production imports. Stories and fixtures cannot enter the production application build.
- **KBDS-AC-007:** Meaningful interaction and automated accessibility checks run, and representative screenshots have a reviewed baseline. Reports distinguish automated evidence from manual visual and accessibility review.
- **KBDS-AC-008:** The normal frontend build and isolated application tests still pass. The production assets contain no catalog output or private fixtures.
- **KBDS-AC-009:** An agent can find a component's source, guidance and direct story reference, run documented focused checks, and identify outstanding migration or verification work.

## Delivery and deferred integrations

Implement the catalog and migrate recurring shared controls incrementally. Start
with buttons, labeled fields, validation feedback and form actions. Continue with
surfaces, status messages, dialogs, page headers, tables and navigation as actual
reuse warrants. Keep a clear inventory of covered and remaining consumers.

The [implementation handoff](../../docs/frontend-design-system-handoff.md) defines
the initial delivery scope. It does not activate an issue lifecycle skill.

Landing migration, a distributed UI package, Figma synchronization, a token
transformation pipeline, paid visual services and an MCP connection are deferred.
They are not prerequisites for a useful local catalog.

## Open questions

None blocking this direction. Package versions, runner configuration and
component measurements are implementation decisions after checking the installed
toolchain and current rendered application.
