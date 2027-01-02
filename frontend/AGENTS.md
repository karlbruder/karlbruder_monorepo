# Frontend

These instructions add to the root [AGENTS.md](../AGENTS.md) for `frontend/` and its descendants. [Decision 0006](../specs/decisions/0006-frontend-application-structure.md) records the rationale. Open it when that rationale affects the task.

Use the [README](README.md) for setup and check commands as needed. Account creation is sign-up. Tournament participation is registration. Preserve SDK identifiers such as `signUp`.

## Visual design

- Read the [design index](../specs/design/README.md) and applicable design guidance. Inspect the affected application screens at desktop and phone widths. Follow current branding, layout, typography, spacing and responsive guidance.
- Administration and tournament workspaces use a contextual sidebar on desktop and one contextual drawer on phones. Follow [the navigation contract](../specs/design/shared-ui-components.md#contextual-workspace-navigation). Track pending work in [implementation gaps](../docs/implementation-gaps.md#contextual-sidebar-navigation).
- The application wireframes and competition prototype are outdated. Do not use them as a baseline or require matching screenshots. Consult them only when explicitly requested. For that review use the local HTTP preview, never file URLs.

- Owning product specs govern behavior. Design references do not authorize future features, new routes, permissions, configuration values, or business rules. Adapt the presentation to the authorized behavior and surface conflicts. When no design covers the change, extend the established visual system and report that no matching reference was available.
- Use the [application vocabulary](../specs/taxonomy.md#application-vocabulary) for visible labels and accessible names. Keep technical identifiers and role names stable unless their change is explicitly in scope.
- Compare the affected application screens against current design guidance in a browser at desktop and phone widths. Check relevant normal, loading, empty, error, and success states, localized copy, keyboard focus, overflow, and loaded images. Keep verification proportional to the change. Behavioral tests do not establish visual fidelity.
- Report the design guidance and application states checked, intentional deviations, and any visual checks that could not be completed. Do not claim a visual match from source inspection alone.

## Design system and component catalog

Follow [the catalog contract](../specs/design/frontend-design-system.md) (`KBDS`).
The accepted direction is Storybook inside `frontend/`, with production components
and colocated `*.stories.tsx`. Initial implementation is partial. Consult the
[implementation guide](../docs/frontend-design-system-guide.md) for coverage and verification status.

- Start every new visual component and every refactor or behavior or appearance change to an existing visual component by checking Storybook, the inventory, and the applicable design rules. Inspect related examples and reuse a suitable production component. If no example exists, inspect the existing implementation and its consumers before changing it.
- Add a colocated story for every new visual component, including feature-owned and staff-owned components. When changing an existing visual component without a story, add one in the same change. Update existing stories and usage guidance to cover the changed contract and relevant states. Do not leave a requested change at a catalog-only example. Update the real consumers too.
- Route-only composition, providers, hooks, and other nonvisual modules do not need their own stories solely because they render or support components. Their visual components still follow this rule. Do not extract a component merely to create a story. If an example cannot be isolated from live services or another concrete blocker prevents it, record the blocker and remaining coverage in the implementation guide and report it.
- Stories import real components and shared styles through the existing source setup. Do not copy markup or maintain catalog-only appearance fixes. Preserve feature and staff ownership. Production source must not import stories, Storybook configuration or test helpers.
- Keep configuration and decorators in `.storybook/`. Keep reusable fixture and mock helpers in `src/testing/`. Story-only imports may use those helpers. Configure lint exceptions narrowly for stories without relaxing production boundaries.
- Use deterministic synthetic data and only the providers an example needs. Catalog examples must not depend on live authentication, backend services or real credentials. Check supported states, themes, languages and responsive behavior under KBDS.
- Catalog checks complement the required application screen checks. Review visual baselines against KBWD and KBUI. Update actual consumers when replacing a shared implementation, and record remaining migration coverage.

## Internationalization

Keep interface text in the Portuguese and English resources in `src/locales/`.
Use descriptive camelCase keys and the feature's namespace with `useTranslation`.
Do not use sentences as keys or choose translated text inline.
Reserve `common` for text shared across features. For a new namespace, add a
kebab-case resource file with matching `pt` and `en` keys. Register both in
`src/lib/i18n.ts`. Outside React, return translation keys. The caller translates
them with `useTranslation`. Tests may call the i18next instance to assert catalog
values.

Use placeholders for values, such as `t("greeting", { name })` for
`Olá, {{name}}.`. Pass `count` and provide plural forms such as `_one` and
`_other` for counts. Map backend error identifiers to keys, not server messages.
Keep server-provided content as data and format dates, numbers, and currency for
the selected locale. Run the catalog parity and relevant component tests.

## Design and ownership

Organize by capability. Before editing, identify responsibility, callers, and state ownership. Check boundaries as well as file placement.

Keep one UI job in a component file. Extract a nested widget when it owns its own state, side effects, or a distinct responsibility. Extract also for demonstrated reuse or focused testing. Keep a short helper beside its only caller. Do not extract a JSX section only because the parent file is long. Do not create a module per JSX section. Similar markup alone does not justify sharing. Prefer concrete components over generic ones with many mode flags.

Do not overload `components/` or `utils/`. A component file holds UI. A util file holds plain functions. Put hooks, types, stores, and request code in their own folders.

Local state belongs with the component's job. Pass specific values and callbacks rather than a whole application context. Use `children` or slots for composition across features.

## Files and imports

| Location | Owns |
| --- | --- |
| `src/app/provider.tsx` | Application-wide provider composition |
| `src/app/router.tsx` | URL-to-route mapping |
| `src/routes.ts` | Application route inventory used by the router, route screens, features, and shared UI |
| `src/app/routes/` | Screen composition, URL inputs, navigation, and route layouts |
| `src/app/routes/staff/` | The same for staff screens. Screens for guests and athletes stay outside it |
| `src/features/<name>/` | One product area, such as `auth` or `tournament` |
| `src/components/` | Shared UI, without atoms/molecules/organisms categories |
| `src/hooks/` | Shared hooks |
| `src/lib/` | Configured clients, such as Supabase and Query |
| `src/locales/` | Portuguese and English i18next resources |
| `src/config/` | Environment values and globals, without UI or API calls |
| `src/utils/` | Shared plain functions without React or feature knowledge |
| `src/testing/` | Reusable test helpers, mocks, and generators |

New files follow this layout. When editing a file outside it, move the file and its tests into the layout. Leave untouched files where they are.

Inside a feature, use only the needed folders below. Create a folder with its first file. Keep modules flat within those folders. `app/routes/auth/` is valid. `features/tournament/components/registration/form/fields/item.tsx` is too deeply nested.

| Feature folder | Owns |
| --- | --- |
| `api/` | Request functions, request errors, and `schemas.ts` for backend request and response shapes |
| `hooks/` | React hooks, including query and mutation hooks that call `api/` |
| `types/` | Frontend types used by more than one module. No backend request or response shapes |
| `stores/` | Zustand slices for client state read in distant places |
| `utils/` | Plain functions only |
| `components/` | UI only |
| `assets/` | Images and other static feature files |
| `staff/` | The feature's staff-only code, with its own `api/`, `components/`, `hooks/`, `types/` and `utils/` |

Do not put hooks, stores, or request functions in `components/` or `utils/`.

### Staff code

Keep code that only staff use in `features/<name>/staff/`. It is the one extra folder level a feature may have. Code that guests or athletes also use stays outside it.

| Code | May import `staff/` of the same feature |
| --- | --- |
| Inside `staff/` | Yes, and it may import the rest of its feature |
| The rest of the feature | No |
| Routes in `src/app/routes/staff/` | Yes |
| Other routes | No |

`messaging`, `products` and `staff-accounts` are staff screens as a whole. They have no `staff/` folder, and only staff routes import them. Add a new staff-only feature to the list in `eslint.config.js`.

When a screen differs between staff and the audience, write two components that share the common pieces. Do not give a shared component a `staff`, `admin` or `showX` flag for staff content. Let staff code pass the content in, through a prop or a render function. For example, `staff/components/round-arena-matches.tsx` passes judges and club warnings into `components/round-arena-matches.tsx`.

A stylesheet must not rely on the order in which routes import it.

### Where types live

`api/schemas.ts` and `types/` are different things.

| Type | Location |
| --- | --- |
| Backend request or response shape | `features/<name>/api/schemas.ts`, even with one caller |
| Frontend type used by more than one module | `features/<name>/types/` |
| Component props | The component file |
| Frontend type with one owner | The file that uses it |
| Library or client type, such as `src/lib/` | The library file |

Component props, one-owner types and library types need no type file or folder. An `api/` argument type that the backend never sees, such as a request scope, stays with its function. A small one-off response shape may stay inline in the call.

- Use kebab-case folders and filenames, such as `sign-in-form.tsx` exporting `SignInForm`. Rename an edited or moved PascalCase file. Leave untouched filenames alone.
- Use direct `@/` source imports, such as `@/features/auth/components/sign-in-form`. Do not add folder barrels or re-export-only `index.ts` files.
- The alias is configured in `tsconfig.app.json`, `vite.config.ts`, and `vitest.config.ts`. ESLint rejects relative source imports. Replace them in edited files without expanding the task to untouched files.

## Dependency direction

Shared modules may be imported by features. Features may be imported by application routes and providers.

- A feature imports neither another feature nor `src/app`.
- Shared modules import neither features nor application routes.
- Move code into a shared folder when multiple features need it. Keep feature-specific code with its feature.
- A route composes features. For example, it can read auth state and pass values or an auth component to tournament UI. Tournament code must not import auth hooks. Do not move auth code into shared folders to evade this boundary.
- Production code must not import `src/testing`.

The staff boundary applies to shipped code. A test may cover the public and staff screens together.

Preserve the `import/no-restricted-paths` enforcement in `eslint.config.js`. When changing a boundary rule, verify a forbidden import and a permitted import. Do not disable enforcement to make a move pass.

## Routes, providers, and UI

Keep React Router in library mode (`react-router-dom`). Do not add file-based routing or replace it with TanStack Router. `app/router.tsx` is the only URL-to-route map.

| Role | File and export example | Responsibility |
| --- | --- | --- |
| Screen route | `sign-in-route.tsx`, `SignInRoute` | URL inputs, page frame, feature composition, navigation callbacks |
| Layout route | `authenticated-layout.tsx`, `AuthenticatedLayout` | Shared routing behavior around an `Outlet` |
| Visual frame | `auth-page-frame.tsx`, `AuthPageFrame` | Presentation around `children`, without URL or access logic |
| Form | `sign-in-form.tsx`, `SignInForm` | Inputs, submission, and errors |
| Feature panel | `password-reset-panel.tsx`, `PasswordResetPanel` | Related loading, error, and form states |
| Provider | `auth-session-provider.tsx`, `AuthSessionProvider` | One named state scope |

Names agree with filenames and describe responsibility. Follow the [application vocabulary](../specs/taxonomy.md#application-vocabulary), including `TournamentRegistrationForm`. Prefer concrete names over `Manager`, `Container`, or `Content`. Keep `AppProvider` and `AppRouter`.

A route may consume a feature query hook. Requests, form state, and validation stay in the feature. A small route composing `AuthPageFrame` and `SignInForm` is useful. Do not add a forwarding `SignInPage` with the same props. Simple screens may own their presentation without a separate feature.

`AuthenticatedLayout` checks session restoration and redirects guests before rendering `<Outlet />`. Keep this check out of individual protected screens. Recovery screens may still need expired-link states. Backend authorization remains mandatory.

A frame belongs to its feature while only that feature uses it. Several routes using `AuthPageFrame` does not make it shared UI.

`AppProvider` composes providers and creates the query client once per mounted tree. It does not map URLs, render screens, or combine unrelated state. Auth session state and its provider belong in `features/auth`. Language preferences are shared. Use specific hooks such as `useAuthSession` and `useLanguage`, not a catch-all `AppContext`.

Mount providers at the lowest common ancestor of their consumers. Global mounting does not change feature ownership. Keep a provider with its owning UI code. A context and consumer hook may share a non-JSX module, with the provider separate for Fast Refresh. Extract a state hook when its lifecycle warrants it, without requiring three files per context.

## Feature requests and forms

`features/<name>/api/` owns request functions and request errors. It is the service layer. Do not add `services/` or a repository layer that only forwards arguments. Feature endpoints stay here, outside shared clients in `src/lib`. Query and mutation hooks live in `hooks/` and call those request functions.

Auth API modules adapt the configured Supabase client. Domain API modules call FastAPI through `apiFetch`. Private uploads use the backend-issued presigned URL and required headers. Routes own navigation. Put request and response shapes in `api/schemas.ts`. See [where types live](#where-types-live).

Keep controlled fields and submission feedback near the form. Separate meaningful notices, summaries, and panels when that improves readability. For large forms, extract payload parsing, validation, or request-error mapping into feature utilities before introducing a universal form framework. Preserve input values, duplicate-submit protection, errors, translations, and success behavior.

## Libraries and state

Add a library only for an existing need. Do not add related packages automatically.

| Library | When to use it |
| --- | --- |
| TanStack Query | Server data needing loading, error, refresh, or reuse across screens. Feature `api/` hooks call existing fetch functions |
| react-i18next | Interface internationalization. Uses the i18next peer dependency. See [Internationalization](#internationalization) |
| Zustand | Client-only state read in distant places. Feature stores live in that feature's `stores/`. Stores used by multiple features live in shared code |
| React Hook Form | A form whose own state is difficult to follow |
| Zod | Helpful client checks, added with React Hook Form. Examples include required fields, email shape, and matching passwords |

TanStack Query and react-i18next are installed. Zustand, React Hook Form, and Zod are options for a demonstrated need, not existing application dependencies.

Keep local fields in the form and Supabase session state in auth hooks. Do not duplicate Query data in Zustand. Store an ID and let Query load its record. The backend owns tournament rules, capacity, dates, registration eligibility, and final validation.

Do not add Axios, Yup, or Tamagui. Query can use `fetch`, and this application is web only. Add Tailwind, shadcn, or another component kit only in a visual-system task.

## Tests and review

Run `make test-frontend` from the repository root. It uses the isolated frontend service in `compose.test.yml`. Pass a unique `TEST_PROJECT` when another test stack may be running. The target removes that project with `down -v`. See [build and checks](README.md#build-and-checks) for lint and build commands.

- Colocate tests with source and move them together. Use `.test.ts` or `.test.tsx`, without `__tests__/`, a mirrored `frontend/tests/` tree, or `.spec` suffixes.
- Put routing integration tests beside the route or router, rather than feature components that cannot import `src/app`.
- Test visible form behavior and submitted payloads. Test guards for loading, guest redirects, session loss, and preserved destinations. Do not test component names or every extracted helper's existence.
- Retain meaningful regression coverage during refactors. Add coverage for changed or previously uncovered boundaries.

Report changes, verification, and remaining work. Suggest a Conventional Commit message at each checkpoint. Leave staging and committing to the developer.
