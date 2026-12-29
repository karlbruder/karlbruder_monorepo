# Authentication and access

**Created**: 2026-10-17
**Last updated**: 2026-12-29

## Goal

Participants need to sign in, return to their chosen tournament and keep their records private on shared devices. Guild staff need to manage accounts and tournaments without separate permissions for each event.

## Authentication rules

- **AUTH-001:** Supabase Auth owns application identity. Restore a valid session when the application reopens. Use the same account across tournaments.
- **AUTH-002:** Offer Google sign-in and separate email sign-up and sign-in. People can recover access by email link. A valid recovery session opens the new-password form. A signed-in person can also change their password. Require matching entries and let Supabase enforce password strength. A successful change keeps the session active. A failed change leaves the previous password in effect.
- **AUTH-003:** After email sign-up, accept the emailed one-time code in the application. A valid code starts a session without another sign-in. Skip verification if sign-up already started a session. Offer resend, sign-in and recovery without losing the destination. A resend notice must not reveal whether an account exists or promise delivery.
- **AUTH-013:** Show registration context on sign-in, sign-up and verification only when returning to tournament registration. Name the tournament only when known.
- **AUTH-014:** After authentication, return to the intended application destination, preserving its query and fragment. Accept only paths beginning with a single slash. Reject external addresses, backslashes, literal spaces and control characters. Fall back to home if the destination is missing or unsafe.
- **AUTH-011:** Account emails use Portuguese regardless of interface language. This includes verification, recovery and enabled security notices. [Application messages](../tournaments/communications.md#rules) follow their own rules.
- **AUTH-012:** Explain failures in the selected interface language, Portuguese or English. Never expose raw provider diagnostics. Distinguish invalid or expired codes from failed links.
- **AUTH-015:** Preserve entered values. Focus and mark the affected field as invalid and associate its error with it. A password mismatch targets the repeated entry. Focus a form-level alert for rate limits, resend failures and other errors without a specific field. Clear prior errors when retrying.

### Sessions

- **AUTH-004:** When sign-out starts, cancel pending account requests and transfers and prevent new ones. End local access, clear saved session credentials and cached application data, and leave protected views even if remote sign-out fails. In that case, explain that remote sign-out could not be confirmed. Switching accounts also clears cached data and cancels old work. Refreshing the same account retains its cache.
- **AUTH-016:** After an explicit successful sign-out, open the public tournament catalog and confirm the session ended. If remote sign-out fails, do not show that confirmation. Keep the failure notice visible. Sign-in and recovery screens provide a way to browse public tournaments. Preserve the existing return destination when authentication is completed.
- **AUTH-004a:** Use the current session when browsing public tournaments. While checking the session at registration, show progress. On failure, offer retry or sign-in.
- **AUTH-005:** The backend verifies the token signature, issuer, audience, expiry, required identity claims and authenticated role before granting access.
- **AUTH-006:** Missing, invalid or expired credentials on a protected request return HTTP 401. A service outage is a distinct, retryable failure (HTTP 503). A 401 for the current signed-in session triggers sign-out once. A guest response, an obsolete session response, a storage transfer failure or a permission denial (HTTP 403) leaves the current session intact. See [decision 0007](../decisions/0007-clear-browser-cache-on-sign-out.md).

## Authorization rules

- **AUTH-007:** Use the verified account identity for ownership. A profile edit or matching email cannot confer a role or transfer a registration. An absent or unknown role grants only regular-user access.
- **AUTH-008:** Permissions are cumulative. Regular users manage their own registrations. Guild members can also view and enter internal tournaments. Guild staff (admins) manage all tournaments without event assignments. The backend enforces these limits on direct requests.
- **AUTH-009:** Participants register only themselves. Only the owner and staff may access private registration records and proofs. Only staff can browse the participant directory. [Published results](../tournaments/results.md#confirmed-direction) have a separate audience. Staff use their own tools for [payment review](../tournaments/payments-and-confirmation.md#rules).
- **AUTH-010:** [AWS team access](../platform/team-access.md) grants no application session or permissions.
- **AUTH-016:** Only admins can search all accounts by email or account ID and see their effective roles. Staff can assign any of the three roles with a single save, including demoting themselves or the last admin. Report success or failure. Existing sessions may retain the previous role until their credentials refresh or expire. Record who granted admin access and to whom.

## Acceptance criteria

- **AUTH-AC-001:** Valid credentials identify the current account. Missing, invalid or expired credentials return 401 on protected requests. A verification service outage returns 503.
- **AUTH-AC-002:** A person can create and verify an account, sign out, sign in by email, recover a forgotten password and change it while signed in.
- **AUTH-AC-003:** Google sign-in returns to the selected tournament. Refresh restores the session and sign-out removes protected views.
- **AUTH-AC-004:** Changing editable profile information cannot grant guild membership or staff access.
- **AUTH-AC-005:** A regular user or guild member cannot browse other registrations or open another person's proof by changing a registration number. Public results grant no additional access.
- **AUTH-AC-006:** Staff can administer two different tournaments without an assignment. A guild member cannot change roles or access either staff panel.
- **AUTH-AC-007:** Account emails remain in Portuguese when the interface is in English.
- **AUTH-AC-008:** Switching accounts hides the previous account’s data even if a late response arrives. A current 401 ends local access once. A late 401 from the previous account and a current 403 leave the new session active.
- **AUTH-AC-009:** An expired verification code produces a localized code error. A valid replacement code opens the preserved registration destination without another password prompt.
- **AUTH-AC-010:** An external return address leads home. A password mismatch focuses the repeated entry. A rate limit focuses the alert without marking a field invalid.
- **AUTH-AC-011:** If remote sign-out fails, the person sees a warning. Refreshing or navigating back cannot restore the previous account’s private data from this browser.
- **AUTH-AC-012:** A sole admin can find their own account and save a lower role without a special confirmation. Once the new role takes effect, staff operations are denied.

## Related specifications

[Identity decision](../decisions/0002-application-and-team-identity.md), [registration](../tournaments/registration.md), [administration](../tournaments/administration.md), [privacy](../tournaments/consent-and-privacy.md#rules).
