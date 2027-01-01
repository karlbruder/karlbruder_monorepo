# Web and application design

**Created**: 2026-10-18
**Last updated**: 2027-01-01

> **Outdated wireframes.** Do not use these screens as the default reference for design, behavior or acceptance. Use the current product requirements and inspect the running application. See [known differences](../../docs/implementation-gaps.md#outdated-wireframes).

Use the following design guidance for branding, components, typography, spacing and responsive presentation.

- [Web design foundations](web-design-foundations.md) (`KBWD`, draft): shared brand, color, typography, theme, imagery, motion, accessibility and responsive constraints for landing and frontend.
- [Shared UI components](shared-ui-components.md) (`KBUI`, draft): reusable controls, surfaces, navigation, forms, statuses and operational presentation. Functional states remain with their owning specs. Includes the approved [contextual navigation contract](shared-ui-components.md#contextual-workspace-navigation).
- [Frontend design system and component catalog](frontend-design-system.md) (`KBDS`, accepted direction, partial implementation): Storybook inside `frontend/`, rendering production components with colocated stories, usage guidance and verification.
- [Institutional website experience](institutional-site-experience.md) (`KBWEB`, draft): public site composition, community imagery, classes discovery and visual handoff to the application. [WEB](../public-website/presentation-and-navigation.md) owns routes, event facts and the handoff behavior.

## Working reference

KBWD and KBUI own the design contract. KBDS defines how the production components
become a browsable and verifiable reference. Start a UI change with those rules,
then inspect applicable live component examples and affected application screens.
The catalog is partial. Consult its [implementation guide](../../docs/frontend-design-system-guide.md) and inspect the application directly.
Do not interpret the current source or future screenshot baselines as approval
of every existing visual difference.

The [implementation handoff](../../docs/frontend-design-system-handoff.md) defines
the initial catalog and consumer migration work.

## Historical examples

Consult the [application wireframes](app-wireframes/README.md) or [competition prototype](tournament-conduction/README.md) only for explicit historical review. Neither is required for a UI change.
