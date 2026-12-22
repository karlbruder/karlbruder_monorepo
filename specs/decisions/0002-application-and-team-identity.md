# 0002: Application and team identity

**Created**: 2026-10-17
**Last updated**: 2026-12-22

| Field | Value |
| --- | --- |
| Status | Accepted direction |
| Recorded | 17 October 2026 |
| Sources | [#18](https://github.com/karlbruder/karlbruder_monorepo/issues/18), [#3](https://github.com/karlbruder/karlbruder_monorepo/issues/3), [#9](https://github.com/karlbruder/karlbruder_monorepo/issues/9), [#19](https://github.com/karlbruder/karlbruder_monorepo/issues/19) |

## Context

The tutorial originally used Cognito. Later issues replace it with Supabase Auth. Separately, the team needs AWS access through Auth0 and IAM Identity Center. These systems serve different users and grant different kinds of access.

## Decision

Supabase Auth owns application identity. The frontend uses its SDK for sessions, and the backend verifies Supabase access tokens. Cognito is historical direction and must not be reintroduced from the tutorial issue.

Guild staff (admins) manage all tournaments. There are no event-specific admin assignments. The backend must use a trusted admin role representation. Its storage is an implementation detail.

AWS team identity follows Google/Gmail through Auth0 to IAM Identity Center. That operational identity does not replace Supabase application identity or grant application admin permissions.

## Consequences

- Token verification and application authorization remain separate checks.
- The `auth` schema remains Supabase-managed. Domain records use `public`.
- The initial identity-verification endpoint does not require a local users table. Later domain ownership may reference Supabase subjects without duplicating the authentication system.
- The backend trusts verified role claims until refresh or expiry. This avoids a live account lookup on every privileged request. A recently demoted admin can temporarily retain access.
- Staff can demote themselves or the last admin through the ordinary role editor. The guild accepts the risk of temporary loss of staff access because an authorized operator can restore privileges through Supabase. No special last-admin workflow is required.

## Deferred email localization

Account emails currently use Portuguese. If localization is introduced, retain one template per message type with language branches based on the account’s saved language preference in `user_metadata`. Save that preference at sign-up and when the person changes language. A separate email hook would require a new decision. See the [Auth email runbook](../../docs/runbooks/supabase-auth-email-ses.md).
