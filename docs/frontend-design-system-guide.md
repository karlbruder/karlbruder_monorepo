# Frontend design system implementation guide

**Created**: 2027-01-01
**Last updated**: 2027-01-01

This is a partial implementation of [KBDS](../specs/design/frontend-design-system.md).
The catalog uses production components, global tokens and local font files. Run it
from `frontend/` with `npm run storybook`. Build it with `npm run build-storybook`.
Type-check catalog configuration and stories with `npm run check-storybook`.
Alternatively, run `docker compose up --build -d storybook` from the repository
root. This starts the catalog without the backend or frontend credentials. Rebuild
the service after changing dependencies. The default local catalog address is
`http://localhost:6006`. The build output is
ignored and is not part of the application build. Storybook telemetry is disabled
in both commands.

## Catalog and migration inventory

Direct links below use the local Storybook server. Each story is colocated with its
production component. The first baseline is the existing account field and submit
presentation. It has not been approved as a visual baseline for all forms.

| Example | Production source and adoption | Remaining work |
| --- | --- | --- |
| [Text field](http://localhost:6006/?path=/story/components-text-field--default) | [TextField](../frontend/src/components/text-field.tsx) is used by sign-in, sign-up, recovery, verification and password update. It retains the account input styling. | Registration has a separate select. Other inputs and textarea fields are not consolidated. |
| [Primary button](http://localhost:6006/?path=/story/components-primary-button--default) | [PrimaryButton](../frontend/src/components/primary-button.tsx) is used by sign-in, sign-up, recovery, verification and password update. | Recovery links, Google and link actions have distinct semantics and remain separate. Other button variants need inventory and review. |
| [Staff action button](http://localhost:6006/?path=/story/tournament-staff-action-button--default) | [StaffActionButton](../frontend/src/features/tournament/staff/components/staff-action-button.tsx) renders neutral actions in the payment review, upgrade, refund and waitlist queues, plus primary search actions in payment review and refunds. The same stylesheet supplies the legacy staff button baseline. | Other staff buttons still rely on legacy selectors. Settings primary, destructive actions and navigation links retain distinct treatments. |
| [Account fields](http://localhost:6006/?path=/story/patterns-account-fields--default) | A synthetic composition of the same components. It uses real translations and makes no submission request. | Add invalid, pending and translated responsive interaction checks. |
| [Status notice](http://localhost:6006/?path=/story/components-status-notice--success) | [StatusNotice](../frontend/src/components/status-notice.tsx) renders recovery and verification success, expired session and service errors. | Other features retain their own notices and need review before migration. |
| [Auth status notice](http://localhost:6006/?path=/story/auth-status-notice--expired) | [AuthStatusNotice](../frontend/src/features/auth/components/auth-status-notice.tsx) renders expired-session and unavailable-service states through `StatusNotice`. | Review the notice on the account screens at phone and desktop widths. |
| [Sign-in form](http://localhost:6006/?path=/story/auth-sign-in-form--default) | [SignInForm](../frontend/src/features/auth/components/sign-in-form.tsx) uses the shared field and submit controls. Catalog authentication stays isolated. | Review pending, invalid and unavailable states on the sign-in screen. |
| [Sign-up form](http://localhost:6006/?path=/story/auth-sign-up-form--default) | [SignUpForm](../frontend/src/features/auth/components/sign-up-form.tsx) uses the shared field and submit controls. Catalog authentication stays isolated. | Review pending and unavailable states on the sign-up screen. |
| [Password recovery form](http://localhost:6006/?path=/story/auth-password-recovery-form--default) | [PasswordRecoveryForm](../frontend/src/features/auth/components/password-recovery-form.tsx) uses the shared field, submit and success notice. Catalog authentication stays isolated. | Review the sent state on the recovery screen. |
| [Password update form](http://localhost:6006/?path=/story/auth-password-update-form--default) | [PasswordUpdateForm](../frontend/src/features/auth/components/password-update-form.tsx) uses the shared field and submit controls. Catalog authentication stays isolated. | Review mismatch and pending states on the password screens. |
| [Email verification form](http://localhost:6006/?path=/story/auth-email-verification-form--default) | [EmailVerificationForm](../frontend/src/features/auth/components/email-verification-form.tsx) uses the shared field, submit and success notice. Catalog authentication stays isolated. | Review invalid-code and pending states on the verification screen. |
| [Registration notice](http://localhost:6006/?path=/story/tournament-registration-notice--information) | [RegistrationNotice](../frontend/src/features/tournament/components/registration-notice.tsx) is used by registration entry, owner registration and payment panels, cancellation, product options, the personal registration route, staff athlete table, staff detail and waitlist. | Compare its contract with account notices before consolidating the two families. Some application states still need visual review. |
| [Page header](http://localhost:6006/?path=/story/components-page-header--root) | Existing [PageHeader](../frontend/src/components/page-header.tsx) is used across application routes. | Verify all states and responsive breadcrumb behavior. |
| [Edit dialog](http://localhost:6006/?path=/story/components-edit-dialog--default) | Existing [EditDialog](../frontend/src/components/edit-dialog.tsx) supplies modal focus behavior. | Escape dismissal and focus restoration have browser coverage. Verify the busy state. |
| [Toast](http://localhost:6006/?path=/story/components-toast--success) | Existing [Toast](../frontend/src/components/toast.tsx) is used by application features. | Verify keyboard dismissal and announcement in a browser. |
| [Workspace navigation](http://localhost:6006/?path=/story/components-workspace-navigation--tournament) | Existing [WorkspaceNavigationLinks](../frontend/src/components/workspace-navigation.tsx) is used by the header and drawer. | Check drawer interactions and representative responsive layouts. |
| [Registration eligibility note](http://localhost:6006/?path=/story/tournament-registration-eligibility-note--default) | [RegistrationEligibilityNote](../frontend/src/features/tournament/components/registration-eligibility-note.tsx) renders the registration form textarea and its associated explanation. | Other feature textareas remain independent. |
| [Registration form](http://localhost:6006/?path=/story/tournament-registration-form--default) | [TournamentRegistrationForm](../frontend/src/features/tournament/components/tournament-registration-form.tsx) uses `RegistrationSelect` and `RegistrationEligibilityNote` with isolated product and tag requests. | Review loading, load error and validation on the registration screen. |
| [Registration details form](http://localhost:6006/?path=/story/tournament-registration-details-form--default) | [RegistrationDetailsForm](../frontend/src/features/tournament/components/registration-details-form.tsx) uses `RegistrationSelect` for document type and handedness. Catalog saves stay isolated. | Review saved, pending and error states on the correction screen. |
| [Registration select](http://localhost:6006/?path=/story/tournament-registration-select--default) | [RegistrationSelect](../frontend/src/features/tournament/components/registration-select.tsx) is used for document type and handedness in registration and detail correction. It links validation feedback to the control. | Other feature selects remain outside this contract. |
| [Review table region](http://localhost:6006/?path=/story/tournament-staff-review-table-region--default) | [ReviewTableRegion](../frontend/src/features/tournament/staff/components/review-table-region.tsx) is used by the payment review queue, registration summary, athlete table, waitlist, upgrade queue and refund queue. | Review other table families before treating this staff presentation as universal. |
| [Registration product options](http://localhost:6006/?path=/story/tournament-registration-product-options--available) | Existing [RegistrationProductOptions](../frontend/src/features/tournament/components/registration-product-options.tsx) uses real radio controls and its own production stylesheet. | Review selection, loading, error and empty states in the tournament screen. |
| [Registration cancellation](http://localhost:6006/?path=/story/tournament-registration-cancellation--entry) | The real cancellation component uses `RegistrationNotice` and isolated synthetic stories for entry, confirmation and pending upload. | Other registration actions and notices remain separate. |
| [Registration entry](http://localhost:6006/?path=/story/tournament-registration-entry--invalid-link) | Production registration entry shows localized errors with isolated requests. | Review remaining loading and signed-in states in the application. |
| [Registration panel](http://localhost:6006/?path=/story/tournament-registration-panel--confirmed) | Production owner panel shows synthetic confirmed and error states. | Review remaining owner states and nested controls. |
| [Payment panel](http://localhost:6006/?path=/story/tournament-payment-panel--waitlist) | Production payment panel shows waitlist, cancellation, pending review and error with synthetic payment instructions. | Review rejected-proof and upload interactions in the application. |
| [Staff registration detail](http://localhost:6006/?path=/story/tournament-staff-registration-detail--consent-required) | Production staff detail shows a synthetic missing-consent notice. | Review other detail states and actions. |
| [Tag choices](http://localhost:6006/?path=/story/tournament-tag-choices--available) | Existing [TagChoices](../frontend/src/features/tournament/components/tag-choices.tsx) provides a labeled checkbox group. | Check the surrounding registration workflow and disabled state on the application screen. |
| [Registration status](http://localhost:6006/?path=/story/tournament-registration-status--awaiting-payment) | Existing [RegistrationStatus](../frontend/src/features/tournament/components/registration-status.tsx) renders localized domain states. | Verify all states in the application and distinguish status from payment confirmation. |
| [Athlete table](http://localhost:6006/?path=/story/tournament-staff-athlete-table--with-registration) | The staff athlete table uses the shared region and table styles. | Its sticky header, filters and wider minimum width are intentional. |
| [Waitlist](http://localhost:6006/?path=/story/tournament-staff-waitlist--with-participant) | The staff waitlist uses the shared region and table styles. | Its wider table and decision controls are feature-specific. |
| [Upgrade queue](http://localhost:6006/?path=/story/tournament-staff-upgrade-queue--pending) | The pending upgrade queue uses the shared region and table styles. | Review the surrounding action styling with other staff queues. |
| [Payment review queue](http://localhost:6006/?path=/story/tournament-staff-payment-review-queue--pending) | The production queue uses shared neutral and primary search actions with isolated synthetic records. | Review the separate proof decision form and its actions. |
| [Refund queue](http://localhost:6006/?path=/story/tournament-staff-refund-queue--pending) | The pending refund queue uses the shared region and table styles. | Review the surrounding action styling with other staff queues. |
| [Staff registration summary](http://localhost:6006/?path=/story/tournament-staff-registration-summary--summary) | Existing [StaffRegistrationSummary](../frontend/src/features/tournament/staff/components/staff-registration-summary.tsx) renders a synthetic data table. | The story imports the staff stylesheet for the surrounding card. Its scroll region uses the independently imported review table styles. |
| [Foundations](http://localhost:6006/?path=/story/foundations-tokens-and-typography--default) | Renders values and fonts from [global.css](../frontend/src/app/global.css). | Review color contrast and add representative theme and large-text checks. |

The original field and notice styles were removed after their account consumers
migrated. The account submit class remains for recovery links. The recovery screen
uses the shared field, action and success feedback. The catalog does not yet cover
all table variants, surfaces, navigation and feature-owned controls. The eligibility
textarea is cataloged with its registration-specific explanation. Existing toast and
page header stories cover components that were already adopted.

### Remaining recurring consumers

- The staff payment-review queue, athlete table, waitlist, upgrade queue,
  registration summary and refund queue use `review-table-scroll` and
  `review-table` classes and `ReviewTableRegion`. The shared scroll, cell and
  secondary-action styles live in `review-table.css`. The athlete table retains
  sticky headings and a wider layout. The waitlist retains a wider minimum width.
- Registration notice consumers use `RegistrationNotice` and its stylesheet.
  Account feedback still uses `StatusNotice`. Compare the two contracts before
  choosing a common implementation.
- `WorkspaceNavigationLinks` is used by the application header and navigation drawer.
  Its presentation currently depends on shell styles in `app.css`.
- Registration form, details, upgrades and product options contain input, select,
  checkbox and radio controls. The catalog toolbar and tag choices add other
  selection contexts. Their labels, validation and layout remain feature-owned.
  Review each before proposing a common control.
- Staff queue actions now use `StaffActionButton`. Other staff screens still use
  native buttons styled by the `.payment-reviews button` fallback in the same
  stylesheet. Inventory those consumers and their primary or destructive variants.
- Recovery links still use `account-auth-submit`. Google sign-in and email links
  deliberately retain their own presentation and link or provider semantics.

## Change and review a component

Start in Storybook and this inventory. Inspect the owning KBWD and KBUI rules,
related examples and existing consumers. Reuse an applicable production component.
Add a colocated story for a new visual component or for an edited component that
has none. Update the production component, story and actual consumers together.
Route-only composition and nonvisual modules do not need their own stories. Record
a concrete blocker here if a required example cannot be isolated. Keep fixtures
synthetic and isolated. Use the toolbar for light or dark appearance and
Portuguese or English. Verify the affected application screen separately at phone
and desktop widths. Do not treat an existing screenshot as design approval.

## Catalog checks and visual review

From `frontend/`, run `npx playwright install chromium` once, then run
`npm run test-storybook`. The runner starts a separate local Storybook on port
6007, blocks requests outside localhost and uses synthetic data. It checks keyboard
input, dialog focus and dismissal, radio and checkbox selection, select validation,
textarea guidance, table scrolling, staff queue states, field label associations and WCAG-tagged axe rules. The test
server disables the interactive accessibility addon so its axe version cannot race
the runner. Normal Storybook keeps the addon. These checks do not replace page-level
accessibility or screen review.

Storybook replaces the configured API client with a fixture-only client. It also
replaces the auth API module so account stories never call hosted authentication.
The staff queue stories use a fresh query cache, synthetic records and disabled
mutations. Registration stories reuse that query provider and add synthetic
product, tag and detail-save responses. Unknown requests fail locally. Production
code does not import these helpers.

The two checked-in screenshots were reviewed on macOS with the Playwright Chromium
version in the lockfile. The phone example shows the dark form, visible keyboard
focus and controls at least 44px high under KBUI-009 and KBUI-041. The desktop
notice includes a textual outcome and semantic feedback under KBUI-031. They are
narrow examples, not approval of all themes or existing components. On another OS,
Playwright expects an OS-specific baseline. Font rendering can also differ.

For a visual difference, inspect the expected, actual and diff files in
`frontend/test-results/`. Compare the changed state with KBWD, KBUI and the affected
application screen. Correct unintended changes first. Only after review, run
`npm run test-storybook -- --update-snapshots` on the target OS and inspect the
resulting files under `catalog-tests/catalog.spec.ts-snapshots/`. Include the reason
for a deliberate visual change in the review. Never accept every difference merely
because a command generated it.

## Verification status

The catalog build, normal application build and lint passed. Desktop and 390px
sign-in and recovery were inspected before and after extraction. A disposable E2E
stack was used to inspect the registration form and payment queue before and after
their migrations at desktop and 390px widths. The catalog account pattern was
inspected in Portuguese and in English with dark appearance. The athlete table and
empty waitlist, upgrade and refund screens were compared at desktop and 390px.
The populated queue states were checked in Storybook with synthetic records. The catalog runner
performs twenty component and documentation checks, including WCAG-tagged axe rules
and Portuguese and English interface labels for representative examples.
Two representative macOS baselines were reviewed. Other states and page-level
accessibility remain outstanding. The Compose Storybook service started without the
application services, served the catalog and reached a healthy state.
The isolated Compose suite ran after earlier package download timeouts. At the
default parallelism, 644 tests passed and one product catalog test timed out.
That test passed in isolation. The full suite then passed all 645 tests with
`--maxWorkers=2`, including translation parity. The focused registration creation,
correction, staff queue and summary suites passed all 78 tests after the control
and table migrations. The four remaining staff table consumers were then migrated.
The complete isolated suite passed all 645 tests again with two workers. Each
test project was cleaned up. A focused localization and staff table run passed 21
tests after the catalog language audit. Story examples use translation resources for
interface copy. Synthetic names and product descriptions remain fixture data. Node 20 reported engine warnings for existing Supabase
and i18n dependencies. A catalog build alone does not satisfy KBDS acceptance.

The neutral staff action was compared on the upgrade and refund screens at desktop
and 390px widths using an isolated synthetic stack. The empty queue screenshots
were unchanged after migration. Populated and error states were exercised in the
catalog. Payment and refund search now share a primary action variant. Their populated payment queue and empty refund screens matched before and after screenshots at desktop and 390px.

The payment review, refund and translation parity Compose checks passed 26 tests
after the search action migration. The catalog exercises synthetic search and
checks that both queues use the same primary styling.

The registration notice extraction preserved the waitlist application screen at
desktop and 390px in an isolated synthetic stack. The focused registration, staff
and translation Compose suite passed 61 tests. Catalog checks exercise localized
information, error and waitlist states and the affected production examples.

The cancellation confirmation was inspected at desktop and 390px before and
after its notice migration. The notice and content matched. Full-page desktop
captures differed in fixed sidebar position due to scroll. The focused Compose
run passed 22 tests and the catalog exercises opening and closing confirmation.

All direct registration notice class consumers were migrated to the production
component. The focused Compose suite passed 62 tests and the catalog verifies
notice states without API requests. Synthetic owner and staff screens matched
before and after at desktop and 390px after loading. The staff fixture did not
show the missing-consent notice. That state was checked in Storybook.
