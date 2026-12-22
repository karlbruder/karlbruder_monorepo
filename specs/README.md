# Specifications

**Created**: 2026-10-17
**Last updated**: 2026-12-22

These living specifications describe required product behavior, architecture, and platform constraints. [Documentation](../docs/README.md) explains current implementation and operational procedures. [Decisions](decisions/README.md) retain significant choices and their rationale. Read only the relevant sections and decisions.

## Start here

| Document | Purpose |
| --- | --- |
| [Product](product.md) | Users, application boundaries, initial scope, and future capabilities |
| [Taxonomy](taxonomy.md) | Application vocabulary, shared-capability ownership, modes, and cloud environments |
| [Architecture](architecture.md) | Service responsibilities, data flow, integrations, and observed implementation gaps |
| [Open-question index](open-questions.md) | Deduplicated current-scope questions, deferred questions, and technical follow-up owners |
| [Decisions](decisions/README.md) | Significant choices and superseded directions |
| [Web and application design](design/README.md) | Shared foundations, components, public-site experience and reviewable application wireframes linked to owning rules |
| [Specification template](templates/spec.md) | Starting point for a capability or platform specification |

## Capability index

| Area | Specifications | Applications |
| --- | --- | --- |
| Public website | [Presentation and navigation](public-website/presentation-and-navigation.md) | landing |
| Application Easter egg | [Jogo do Esgriminho (Little Swordsman Game)](esgriminho.md) | frontend, backend |
| Identity | [Authentication and access](identity/authentication-and-access.md) | frontend, backend |
| Tournaments | [Catalog](tournaments/catalog.md), [registration](tournaments/registration.md) | frontend, backend |
| Tournament operations | [Payments and confirmation](tournaments/payments-and-confirmation.md), [capacity and waitlist](tournaments/capacity-and-waitlist.md), [administration](tournaments/administration.md), [registration summary](tournaments/registration-summary.md), [conduction](tournaments/conduction.md) | frontend, backend |
| Tournament outputs | [Results](tournaments/results.md), [consent and privacy](tournaments/consent-and-privacy.md), [communications](tournaments/communications.md) | frontend, backend |
| First major event | [Monomachia 2027](tournaments/events/monomachia-2027.md) | landing, frontend, backend |
| Future association features | [Membership](membership/overview.md), [equipment inventory](inventory/overview.md) | frontend, backend |
| Platform | [Local development](platform/local-development.md), [concurrency testing](platform/testing.md), [data storage](platform/data-storage.md), [team access](platform/team-access.md), [deployment](platform/deployment.md) | all |

## How to read status and rules

The specifications describe intended behavior. Use the [product scope](product.md#product-scope) to distinguish current and future capabilities. Decisions record durable boundaries. Verify implementation separately against current code and tests.

Rule IDs such as `REG-001` identify intended behavior. Acceptance IDs such as `REG-AC-001` identify observable outcomes. Keep IDs stable when editing. Update a rule's wording and explain significant changes in the PR. Avoid reusing an old ID for a different requirement.

Open questions are unresolved. An illustrative status or implementation option must not be treated as a complete contract. Resolve questions that affect a task before implementing the dependent behavior.

The [wireframes](design/app-wireframes/README.md) illustrate these contracts with stable screen IDs and selectable states. They are draft design artifacts: example values and proposed layouts do not resolve open questions or establish implemented behavior. Reference both the screen/state and the owning rule when scoping a UI issue.

[Tournament conduction](tournaments/conduction.md) defines roster preparation, Arenas, exchanges and match scoring. [Monomachia](tournaments/events/monomachia-2027.md#conduction-rules) owns the adopted event-specific sporting policies. [Results](tournaments/results.md) owns the shared live consultation and final-publication boundary. The [validation record](../docs/tournament-conduction-validation.md) separates source adoption from later prototype review.

The [conduction model](../docs/tournament-conduction-model.md) describes the proposed configurable policy boundaries and reference configuration. It links the persistence and calculation models and the [unpublished implementation drafts](../docs/tournament-conduction-implementation-drafts.md). These are technical proposals, not evidence of production implementation.

## Question ownership and terminology

Each unresolved product question is defined in one owning spec as `<PREFIX>-Q1`, with a stable ID. Other specs link to that entry instead of repeating it. `Open questions` contains current-scope product decisions. Routine event values such as fee, dates, venue, and regulation belong in Tournament configuration and are not additional product-policy questions. `Deferred questions` preserves later capability decisions. `Implementation decisions` and `Implementation and operations decisions` preserve engineering work and live-state verification without requiring another product answer for route naming, ports, or already selected services.

When an answer arrives, fold it into rules and acceptance criteria, remove the resolved question, and update dependent specs plus the [question index](open-questions.md). Never silently discard an unresolved topic to reduce the count. Do not reuse a retired question ID for a different decision. Counts are question entries rather than individual subchoices, and not every open entry blocks all implementation work.

Use **guild staff (admin)** for the administrative role. In legacy material, "organizer" means guild staff, not an additional role. Staff have global application access, while AWS operational access remains a separate policy.

## Working with issues and code

1. Read the assigned issue, relevant specs, and linked decisions.
2. Identify conflicts and questions that affect the change. The latest explicit product-owner direction governs earlier assumptions. Specs should be updated to reflect that direction.
3. Implement the issue's scope against the applicable acceptance criteria.
4. Verify the criteria and update affected specs in the same PR when behavior changes.
5. Report gaps honestly. Code inspection, board status, and a successful runtime test are different forms of evidence.

Code establishes observed implementation, not required behavior. READMEs own setup. [Guides and runbooks](../docs/README.md) own current mechanics and procedures. Keep only a brief implementation gap when it helps interpret a requirement. Link to the owning guide instead of copying commands or configuration inventories.
