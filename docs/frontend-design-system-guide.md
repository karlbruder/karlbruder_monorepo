# Frontend design system implementation guide

**Created**: 2027-01-01
**Last updated**: 2027-01-01

This is a partial implementation of [KBDS](../specs/design/frontend-design-system.md).
The catalog uses production components, global tokens and local font files. Run it
from `frontend/` with `npm run storybook`. Build it with `npm run build-storybook`.
Type-check catalog configuration and stories with `npm run check-storybook`.
The default local catalog address is `http://localhost:6006`. The build output is
ignored and is not part of the application build. Storybook telemetry is disabled
in both commands.

## Catalog and migration inventory

Direct links below use the local Storybook server. Each story is colocated with its
production component. The first baseline is the existing account field and submit
presentation. It has not been approved as a visual baseline for all forms.

| Example | Production source and adoption | Remaining work |
| --- | --- | --- |
| [Text field](http://localhost:6006/?path=/story/components-text-field--default) | [TextField](../frontend/src/components/text-field.tsx) is used by sign-in, sign-up, recovery, verification and password update. It retains the account input styling. | Select, textarea, checkbox, radio and other feature fields are not consolidated. |
| [Primary button](http://localhost:6006/?path=/story/components-primary-button--default) | [PrimaryButton](../frontend/src/components/primary-button.tsx) is used by sign-in, sign-up, recovery, verification and password update. | Recovery links, Google and link actions have distinct semantics and remain separate. Other button variants need inventory and review. |
| [Account fields](http://localhost:6006/?path=/story/patterns-account-fields--default) | A synthetic composition of the same components. It uses real translations and makes no submission request. | Add invalid, pending and translated responsive interaction checks. |
| [Status notice](http://localhost:6006/?path=/story/components-status-notice--success) | [StatusNotice](../frontend/src/components/status-notice.tsx) renders recovery and verification success, expired session and service errors. | Other features retain their own notices and need review before migration. |
| [Page header](http://localhost:6006/?path=/story/components-page-header--root) | Existing [PageHeader](../frontend/src/components/page-header.tsx) is used across application routes. | Verify all states and responsive breadcrumb behavior. |
| [Edit dialog](http://localhost:6006/?path=/story/components-edit-dialog--default) | Existing [EditDialog](../frontend/src/components/edit-dialog.tsx) supplies modal focus behavior. | Escape dismissal and focus restoration were checked manually. Verify busy behavior and automate the check. |
| [Toast](http://localhost:6006/?path=/story/components-toast--success) | Existing [Toast](../frontend/src/components/toast.tsx) is used by application features. | Verify keyboard dismissal and announcement in a browser. |
| [Foundations](http://localhost:6006/?path=/story/foundations-tokens-and-typography--default) | Renders values and fonts from [global.css](../frontend/src/app/global.css). | Review color contrast and add representative theme and large-text checks. |

The original field and notice styles were removed after their account consumers
migrated. The account submit class remains for recovery links. The recovery screen
uses the shared field, action and success feedback. The catalog does not yet cover
navigation, tables, surfaces, status badges or feature-owned controls. Existing
toast and page header stories cover components that were already adopted.

## Change and review a component

Inspect the owning KBWD and KBUI rules and existing consumers first. Update the
production component, its colocated story and actual consumers together. Keep
fixtures synthetic and isolated. Use the toolbar for light or dark appearance and
Portuguese or English. Verify the affected application screen separately at phone
and desktop widths. Do not treat an existing screenshot as design approval.

A reproducible screenshot comparison runner and reviewed baselines are not yet
available. Add an isolated browser runner, review the first images against KBWD and
KBUI, and document the exact comparison and approval workflow before relying on
visual regression results. The accessibility addon is installed, but automated
accessibility and browser interaction checks have not yet been established.

## Verification status

The catalog build, normal application build and lint passed. Desktop and 390px
sign-in and recovery were inspected before and after extraction. The catalog account pattern
was inspected in Portuguese and in English with dark appearance. Automated
accessibility, browser interactions and reviewed visual baselines remain outstanding.
The isolated Compose suite ran after earlier package download timeouts. It passed
644 tests and had one timeout in the unrelated product catalog test. The Make
target ran cleanup. Node 20 reported engine warnings for existing Supabase and
i18n dependencies. A catalog build alone does not satisfy KBDS acceptance.
