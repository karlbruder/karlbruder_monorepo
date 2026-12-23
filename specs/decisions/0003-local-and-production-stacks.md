# 0003: Local and production stacks

**Created**: 2026-10-17
**Last updated**: 2026-12-22

| Field | Value |
| --- | --- |
| Status | Accepted direction |
| Sources | Product-owner architecture clarification and confirmation of Ministack |

## Context

Earlier issues proposed backend-only EC2 deployment and left private frontend hosting undecided. The owner has now chosen a production Compose stack for the combined application and identified the storage and email services.

## Decision

- Development and production are modes. `dev` and `prod` are cloud environments.
- Local development mode uses `compose.yml`, hosted Supabase Auth, and a Docker PostgreSQL domain database with application tables in `public`.
- Both cloud environments use production mode through `compose.production.yml`. That file runs Nginx, landing, frontend, and backend on one host. Hosted Supabase provides Auth and PostgreSQL. The backend reads and writes domain data in `public`. There is no PostgreSQL container in production mode.
- A push to `master` affecting deployment paths deploys the `dev` environment. The `prod` environment deploys only from a manual workflow run.
- Nginx routes a landing hostname to the landing container. On an application hostname it routes `/api` and `/api/...` to the backend and other requests to the frontend. The backend receives the `/api` prefix unchanged.
- Cloudflare nameservers provide DNS. The landing and application names for an environment are proxied A records targeting that environment's EC2 Elastic IP. Cloudflare manages public certificates, terminates browser TLS, and redirects HTTP 80 to HTTPS 443 at the edge. It connects to the Nginx origin over HTTPS 443 using the instance's self-signed certificate and Full encryption mode.
- Only Nginx publishes a production application host port, 443. Frontend/backend ports remain internal to Compose. The edge redirect keeps EC2 application ingress HTTPS-only.
- Private application files use S3 in the cloud and Ministack locally.
- Cloud application email uses AWS SES through SMTP. Local development captures application email with Mailpit by default. Preserve existing local ports.
- The public landing site remains a separate application. It runs as its own container in this Compose project, and Nginx selects it by hostname.

## Consequences

Each environment has one application host. The public site and application use separate hostnames while sharing the HTTPS entry point. The domain database remains outside the cloud Compose stack. The [deployment guide](../../docs/deployment.md) describes releases and verification.

## Historical alternatives

The original backend-only proposal left frontend hosting unresolved. The combined stack replaced it. The early suggestion to use real SES credentials locally was never a requirement. Mailpit lets contributors inspect application mail without sending it to external recipients. Hosted Auth mail has [separate configuration](../../docs/runbooks/supabase-auth-email-ses.md).

## References

[Architecture](../architecture.md), [deployment](../platform/deployment.md), [local development](../platform/local-development.md), [data storage](../platform/data-storage.md), [Ministack official repository](https://github.com/ministackorg/ministack).
