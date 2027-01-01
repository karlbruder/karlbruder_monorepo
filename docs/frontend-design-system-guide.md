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
| [Text field](http://localhost:6006/?path=/story/components-text-field--default) | [TextField](../frontend/src/components/text-field.tsx) is used by sign-in. It retains the account input styling. | Sign-up, recovery, verification and password update still use `account-auth-field`. Select, textarea, checkbox, radio and other feature fields are not consolidated. |
| [Primary button](http://localhost:6006/?path=/story/components-primary-button--default) | [PrimaryButton](../frontend/src/components/primary-button.tsx) is used by sign-in. | Other account actions still use `account-auth-submit`. Google and link actions have distinct semantics and remain separate. Other button variants need inventory and review. |
| [Account fields](http://localhost:6006/?path=/story/patterns-account-fields--default) | A synthetic composition of the same components. It uses real translations and makes no submission request. | Add invalid, pending and translated responsive interaction checks. |
| [Page header](http://localhost:6006/?path=/story/components-page-header--root) | Existing [PageHeader](../frontend/src/components/page-header.tsx) is used across application routes. | Verify all states and responsive breadcrumb behavior. |
| [Edit dialog](http://localhost:6006/?path=/story/components-edit-dialog--default) | Existing [EditDialog](../frontend/src/components/edit-dialog.tsx) supplies modal focus behavior. | Escape dismissal and focus restoration were checked manually. Verify busy behavior and automate the check. |
| [Toast](http://localhost:6006/?path=/story/components-toast--success) | Existing [Toast](../frontend/src/components/toast.tsx) is used by application features. | Verify keyboard dismissal and announcement in a browser. |
| [Foundations](http://localhost:6006/?path=/story/foundations-tokens-and-typography--default) | Renders values and fonts from [global.css](../frontend/src/app/global.css). | Review color contrast and add representative theme and large-text checks. |

The old account styles remain because the consumers listed above still need them.
The catalog does not yet cover navigation, tables, surfaces, alerts,
status badges or feature-owned controls. No data or feedback screen has been
migrated as part of this first extraction. The existing toast and page header stories
are catalog coverage of already adopted components, not new screen migrations.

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
sign-in were inspected before and after extraction. The catalog account pattern
was inspected in Portuguese and in English with dark appearance. Automated
accessibility, browser interactions and reviewed visual baselines remain outstanding.
The isolated Compose test image build timed out downloading an npm package.
The Make target ran its cleanup. A retry also timed out on a different package. The Node 20 image also
reported engine warnings for existing Supabase and i18n dependencies. A catalog build alone does not satisfy KBDS acceptance.
