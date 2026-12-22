# Team access to AWS

**Created**: 2026-10-17
**Last updated**: 2026-12-22

## Goal

Give the team access to the Karlbrüder AWS account without sharing standing IAM user passwords or granting all contributors administrative permissions.

## Rules

- **TEAM-001:** The intended team sign-in path is Google/Gmail to Auth0, then federation into AWS IAM Identity Center and the AWS access portal.
- **TEAM-002:** IAM Identity Center provides permission-set-based account access and temporary AWS credentials. Day-to-day team access does not depend on standing IAM users.
- **TEAM-003:** The initial access request assigns Carlos AdministratorAccess and Christian, Vitor, and Bruno ReadOnlyAccess. These are the requested initial assignments, not evidence of deployed grants or a permanent roster.
- **TEAM-004:** AWS team identity is separate from Supabase application identity and does not grant tournament or association-management admin permissions.
- **TEAM-005:** Cloud credentials and federation secrets stay outside the repository. Human SSO policy does not by itself select the credential mechanism for GitHub Actions.

## Acceptance criteria

- **TEAM-AC-001:** An authorized team member completes Google/Auth0/AWS portal sign-in and reaches the intended Karlbrüder account.
- **TEAM-AC-002:** A read-only team member can inspect permitted resources but cannot perform an administrative mutation through the assigned permission set.
- **TEAM-AC-003:** Carlos receives the explicitly authorized administrative access, and the flow does not require sharing an IAM user password.
- **TEAM-AC-004:** AWS access does not confer application admin permissions.

## Implementation baseline

The [AWS team-access guide](../../docs/aws-team-access.md) explains the federation and sign-in flow. Workflow identity setup belongs to the [GitHub Actions access runbook](../../docs/runbooks/github-actions-access.md). Neither guide establishes live assignments.

## Implementation and operations decisions

- Verify the actual AWS account/organization setup and permission assignments against TEAM-003.
- Document the authorized administrator's contributor onboarding, removal, and access-change procedure.
- Define emergency access and automation-credential management. The deployment workflow applies this policy rather than selecting a conflicting credential model.

## Related specifications

[Identity decision](../decisions/0002-application-and-team-identity.md), [application authentication](../identity/authentication-and-access.md), [deployment](deployment.md).
