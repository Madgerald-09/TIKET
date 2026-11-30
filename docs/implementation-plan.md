# TIKÉT implementation plan

## Current project assessment

The repository was an empty workspace when this task was inspected. The earlier four-file TIKÉT browser UI had been moved to the desktop Trash, so those files were restored without overwriting them. That UI is a localStorage prototype: it has no application server, durable database, identity system, authorization boundary, private file store, or real QR implementation. Its current ticket art is not the supplied horizontal two-panel reference design.

## Target architecture

- Next.js App Router with TypeScript for public pages and server-rendered administration.
- PostgreSQL with Prisma 7 for durable records, transaction boundaries, and migrations.
- Better Auth for password authentication and database-backed sessions.
- Organization membership records for tenant roles; a separate system role for super administrators.
- Service functions as the only route from user actions to sensitive database mutations. Each organization operation resolves and verifies a membership on the server.
- Private object storage behind a server-side file-storage interface for receipts and event media.
- QR payloads contain opaque random ticket tokens; the server stores only a digest and validates every online scan. Offline packs are signed and scoped to one event and staff member.
- Provider adapters for SMS and external payment instructions; TIKÉT does not collect payment credentials or treat a receipt as confirmation.

## Database architecture

`prisma/schema.prisma` defines identity and sessions, organizations and their review history, organization memberships, events and approval history, ticket categories, registrations and their individual participants, payment methods and submissions, private proof metadata, tickets and check-ins, waitlists, refunds, notifications and delivery attempts, certificates, and audit records. Organization-owned records carry `organizationId`; event-scoped records also carry `eventId`. Unique constraints prevent duplicate membership, ticket IDs, registration references, transaction references within an organization, and duplicate active waitlist rows. Capacity changes, payment approval plus ticket creation, refunds, and check-ins must be transactional.

## Security architecture

- Authentication is a server-validated Better Auth session. The browser never chooses its own role.
- System administration uses a server-side `SUPER_ADMIN` role. Other roles come from an active organization membership.
- Every staff action checks permission and organization membership in its server action/service. Queries are tenant scoped before returning records.
- Sensitive mutation functions take a verified scope object, not a caller-provided organization ID. Database row-level security will be enabled with migration SQL as defense in depth after the initial migration is validated against PostgreSQL.
- Event registration uses a serializable/locked capacity transaction and idempotency reference. Approval checks amount and duplicate transaction reference, then atomically creates tickets.
- Receipt uploads are private, size-limited, MIME-sniffed, and served through short-lived authorized downloads. No public bucket URLs.
- QR tokens are cryptographically random, stored as digests, event-bound, and checked/consumed atomically. Offline records are reconciled and conflicts are reported for review.
- Current rate limits cover Better Auth sign-in/sign-up, scanner requests, payment proof attempts per registration, and participant refund requests. Registration and password/phone recovery have no dedicated application rate limiter because phone recovery is not implemented. Audit rows record actor, organization, action, target, and decision metadata without storing secrets.
- Baseline security response headers are configured in `next.config.ts`. A complete nonce-based CSP, production origin policy, security monitoring, and adversarial tests remain outstanding.
- Provider keys and database credentials stay in server environment variables. Never collect bank PINs, passwords, or OTPs.

## Milestones

1. **Foundation (in progress):** Next.js/TypeScript/Tailwind scaffold, Prisma schema/config, auth adapter, environment template, documentation, migrations, and role/scope helpers.
2. **Organization trust:** registration, organization verification queue, membership administration, tenant-scoped church workspace.
3. **Events:** event/category CRUD, submission and decision history, public approved-event discovery.
4. **Registration and waitlists:** capacity-safe individual/group registrations, references, payment instructions, private receipt submission.
5. **Payments and refunds:** verifier workflow, duplicate-reference and amount checks, immutable decisions, refund history.
6. **Tickets and entrance:** reference ticket layout, per-person QR, PDF, scanner, atomic attendance, signed offline packs and conflict reconciliation.
7. **Operations:** participant recovery/dashboard, notifications and SMS adapter, certificates, reports/exports, Amharic-ready messages.
8. **Release gate:** migrations against a real PostgreSQL instance, end-to-end flows, security/tenant-isolation/concurrency tests, deployment and operations docs.

No milestone is complete until its implementation and corresponding checks pass. Production deployment also requires operator-provided PostgreSQL, private object storage, SMS credentials, and a secure session secret.
