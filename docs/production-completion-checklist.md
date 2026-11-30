# TIKÉT production completion checklist

Audit date: 2026-11-30. Status below reflects code paths inspected in this repository; a visible control or Prisma model is not counted as a complete feature without a working and tested flow.

Status key: **Implemented, not fully verified** means the feature has an application path but lacks the full acceptance tests; **Partial** means a material part of the requested workflow is absent; **Not implemented** means only schema/config exists, or no functional flow was found.

## Audit summary

- Existing architecture: Next.js App Router, TypeScript, Tailwind, Prisma 7/PostgreSQL, Better Auth, local-development/private Vercel Blob storage, server actions and route handlers.
- Core persisted paths found: account signup/sign-in/sign-out; organization submission/review; event submission/review/publish; individual/group registration; external payment proof and manual review; ticket issuance, QR/PDF, and online check-in; refund request/review; selected organization CSV reports.
- No browser-localStorage state is used by those Next.js workflows. The root `index.html`, `app.js`, and `styles.css` are a retained legacy static UI, excluded from application lint; they are not the production application.
- The Prisma schema contains tables for waitlists, refunds, notifications/SMS, certificates, and offline sync. Several of those tables do not yet have complete service, UI, job, or test flows.
- Six ordered migrations are present: initial schema, optional refund-history actor, unique active-refund key, waitlist capability reference, signed-context RLS, and RLS-helper schema grants. The chain was applied to a disposable PostgreSQL database. Production and the existing development database have not been migrated by this task.
- Latest local checks: lint and typecheck pass; five unit test files pass; six adversarial PostgreSQL RLS integration tests pass; production build passes. The added PrismaPg integration test ran 24 concurrent signed-context transactions with nested relations and preserved tenant isolation. Runtime smoke checks against the disposable database returned HTTP 200 for the homepage and Better Auth signup, authenticated session retrieval, login, and logout; 24 concurrent homepage requests returned HTTP 200 without the PostgreSQL queued-query warning.
- Connection repairs: remote PostgreSQL URLs are normalized to `sslmode=verify-full`; remote TLS disable is rejected. App/auth pools are capped at 5/3 connections with 10-second connection timeouts, and Prisma transactions use 10-second acquisition / 15-second execution defaults. Prisma relation joins are enabled and scoped model operations run with an interactive transaction and transaction-local signed RLS context.
- The production build required an unrestricted local subprocess because the sandbox could not parse TypeScript's `--showConfig` child-process output; the build succeeded when run with normal local process access. No production deployment was performed.
- No production deployment target, CI workflow, background job worker, error-monitoring integration, backup automation, or operational runbook is configured.
- Critical connection finding: the local Compose bootstrap uses `POSTGRES_USER=tiket`, which is PostgreSQL's initial superuser. A superuser runtime URL bypasses RLS. The application now requires separate `APP_DATABASE_URL` and `AUTH_DATABASE_URL` non-superuser roles; `MIGRATION_DATABASE_URL` is reserved for schema administration. This change has been verified on the disposable test database, not rolled out to production.

## Database table inventory for RLS

| Table/model | Sensitive scope | Required database policy boundary |
|---|---|---|
| `User` | Identity and system role | Self and same-organization staff visibility; only controlled auth/admin mutations; system role changes privileged |
| `Session`, `Account`, `Verification` | Authentication secrets/tokens | Auth subsystem only; user-owned rows where the adapter permits it |
| `RateLimit` | Abuse-control counters | Runtime/auth service only; never exposed to browsers |
| `Organization` | Tenant profile and verification state | Verified public profile; otherwise active member or platform admin; only platform admin changes verification status |
| `OrganizationMember` | Staff identities and roles | Self membership, same-org administrators, or platform admin; role assignment admin-only |
| `OrganizationVerification` | Submitted documents and decisions | Applicant org admins and platform reviewers; decisions platform-admin-only |
| `EventCategory` | System or tenant catalog | System categories public; custom categories tenant-scoped |
| `Event`, `EventApproval` | Tenant event details and review snapshots | Public published verified event; otherwise tenant staff/admin; review decisions platform-admin-only |
| `TicketCategory` | Event pricing/inventory | Public for eligible published events; otherwise tenant staff/admin |
| `Registration`, `RegistrationParticipant` | Participant PII and booking data | Registration bearer capability or owning organization staff; writes constrained to valid public event/authorized staff |
| `PaymentMethod` | Organization payment instructions | Public active instructions only as needed; full management by owning org admins |
| `Payment`, `PaymentVerificationDecision`, `PaymentProof` | Financial claims, decisions and receipt object keys | Registration capability or owning payment staff; decisions restricted to authorized verifiers; proof bytes remain private |
| `Ticket`, `TicketStatusHistory` | Ticket credentials and participant identity | Registration/ticket capability or owning event staff; status changes authorized and recorded |
| `QRCheckIn`, `OfflineCheckInRecord` | Attendance and staff/device records | Authorized event entrance staff/admin; participant-scoped check-in visibility only if exposed |
| `WaitlistEntry` | Participant contact and queue state | Owning org staff; participant needs a high-entropy waitlist capability before private reads |
| `Refund`, `RefundHistory` | Refund reason, amount and authorization | Registration capability or owning org admins; transitions authorized and audited |
| `Notification`, `SmsDelivery` | User contact and delivery metadata | Notification owner and owning org staff; delivery credentials never stored here |
| `CertificateTemplate`, `Certificate`, `CertificateVerification` | Organization templates and participant certification | Owning org administrators/eligible participant/verification endpoint with narrow capability |
| `AuditLog` | Cross-tenant security and decision history | Platform admin or owning org administrators; writes tied to authenticated actor or scoped system operation |

The current schema does not yet model a first-class participant account relationship on `RegistrationParticipant`, and organization verification document upload is not implemented. Capability-based registration access must remain high-entropy and server-validated until those product models exist.

## RLS implementation and verification record

- **Policy coverage:** RLS is enabled and forced for `User` plus all tenant/participant business tables: organizations and memberships, verification, events/approvals/categories, registrations/participants, payment methods/submissions/decisions/proofs, tickets/history, online/offline attendance, waitlists, refunds/history, notifications/SMS, certificates, and audit logs. Auth token tables are isolated by explicit grants to `tiket_auth`; the app role has no access to Session/Account/Verification.
- **Connection roles:** `tiket_app` and `tiket_auth` are login roles with `NOBYPASSRLS`, do not own application tables, and have no `TRUNCATE`/schema-management rights. `tiket_rls_owner` is a `NOLOGIN BYPASSRLS` helper owner with read-only table grants; it is not granted to application roles. The HMAC signing key is held in a protected schema inaccessible to app/auth connections.
- **Authorization context:** Prisma does not enforce RLS by itself. `src/lib/prisma.ts` signs the authenticated actor or narrow bearer capability and sets it transaction-locally for each model query and explicit business transaction. The database validates the signature before using the context. Participant references, ticket codes, waitlist references, idempotency keys, and proof object keys are capability-scoped; a participant reference alone does not expose payment receipt metadata. Root-client raw SQL fails closed and must use `withRlsTransaction`.
- **Administrative controls:** Super Administrator is resolved from the signed actor's persisted `User.systemRole`. The normal app/auth roles cannot write that column; a database trigger also blocks unauthorized promotion. Organization verification status and event review transitions are database-guarded. Migrations/admin promotion require the separate privileged connection.
- **Adversarial SQL suite:** PASS (6/6): anonymous and forged context denied; organization A cannot read organization B's event, participant, payment, proof, refund, attendance, verification, approval, waitlist, or audit rows; participant reference is confined to its own registration/payment/refund/ticket and cannot read proof/check-in; entrance staff sees only authorized org/event attendance; database rejects role escalation, organization status edits, helper-owner role switching, secret reads, and auth-role access to Payment. The sixth test concurrently ran 24 PrismaPg transactions with alternating tenant actors and nested registration relations; each saw only its own private registration.
- **HTTP API probes:** PASS: unauthenticated check-in on a public event returns 401; the same request against a private draft/cross-tenant event returns 404 under RLS. These are focused probes, not a full endpoint matrix.
- **Other checks:** PASS: `npm run typecheck`, `npm run lint`, `npm test` (5 files), `npm run test:integration` (6 tests), and `npm run build` (production optimized build). Unit tests cover the Better Auth origin allowlist and TLS normalization (including rejecting remote `sslmode=disable`). Runtime auth flow was exercised against the isolated local RLS test database; Neon and Vercel services were not contacted.
- **Schema integrity:** Prisma schema generation diff and the initial migration both contain 57 foreign keys. No schema or SQL migration was added in this repair; the existing migration chain was not run against the Neon URL.
- **Vercel Blob:** Code uses private Blob access and Vercel OIDC; production local-storage fallback is rejected. Actual upload/read/delete and Vercel authorization were not exercised because no Blob store ID or Vercel Blob access was available in the environment.
- **Rollout status:** The migration chain and role provisioning have only been verified against disposable PostgreSQL database `tiket_rls_test2`. No production database credentials or deployment target were available, and the pre-existing development database was not modified. Tenant isolation is tested and the implementation gate passes locally; production rollout remains blocked on applying migrations, provisioning least-privilege roles/secrets, switching runtime URLs, and verifying the deployed database role is not superuser/owner/BYPASSRLS.
- **Remaining security coverage:** Broader API tests for every route and role, complete payment/refund workflow integration under RLS, actual Neon pool behavior, Vercel Blob I/O, and real production privilege verification remain outstanding. The local concurrency warning is no longer reproduced after enabling relation joins and using serialized interactive transactions. Keep release status **NOT PRODUCTION READY** until deployment checks and the broader gates pass.

## Checklist

### 1. Authentication and user management

- [x] Email/password registration and login use Better Auth; minimum password length is 12. Local disposable-DB smoke test passed signup, authenticated session retrieval, login, and logout (HTTP 200).
- [x] Better Auth trusted origins include localhost ports 3000 and 3001 in development and only the configured `BETTER_AUTH_URL` origin in production; origin validation remains enabled.
- [x] Server session checks and sign-out control exist.
- [x] Baseline response headers now include nosniff, frame denial, referrer policy, restrictive browser permissions, and production HSTS. CSP currently sets base-uri/object-src/frame-ancestors only; a full nonce-based script/style policy is still needed.
- [ ] Email verification is required or otherwise protected by an abuse-resistant onboarding policy.
- [ ] Password reset / recovery flow and delivery integration.
- [ ] User profile editing and account lifecycle controls.
- [ ] Phone ownership verification and participant recovery by phone.
- [ ] Automated tests for session expiry, banned users, recovery, and role escalation.

### 2. Organization management

- [x] Organization submission, pending status, initial administrator membership, verification queue, approval/rejection/additional-info decision record.
- [x] Public organization pages only expose verified organizations.
- [ ] Organization profile/settings editing, logo upload/display, verification document upload, and resubmission workflow.
- [ ] Staff invites, role assignment/revocation, and administrator management UI.
- [ ] Tests for cross-organization membership enforcement and role boundaries.

### 3. Event management and approval

- [x] Event submit/edit review workflow; pending edits retain the public version until approval.
- [x] Super-admin decision history and verified-organization publish guard.
- [x] Public discovery filters to published events in verified organizations.
- [ ] Poster upload/display, event cancellation workflow/participant impact, deletion policy, and full event settings.
- [ ] Test event approval/rejection/resubmission and public-version retention.

### 4. Registration, capacity, and waitlists

- [x] Individual and group participant capture, registration reference, free registration ticket issuance, payment reservation, and event/category capacity checks.
- [x] Registration transaction serializes on the event and uses idempotency keys.
- [x] Waitlist join and duplicate-active-entry guard.
- [ ] Promotion when seats become available, promotion notification, offer deadline, expiry worker, capacity restoration, and participant response/registration conversion.
- [ ] Reservation-expiry worker for unpaid registrations; expired holds currently need a scheduled process and operational validation.
- [ ] Registration cancellation and participant self-service history/dashboard.
- [ ] Race tests for concurrent registration, duplicate submissions, waitlist joins, and expiry/promotion.

### 5. External payments

- [x] Payment method instructions, external payment, private proof upload, pending submission, amount comparison, duplicate transaction-reference database constraint, and staff review decisions.
- [x] Proof submission is rechecked for event deadline/reservation expiry under a registration row lock and limited to five attempts per registration per hour before file storage.
- [x] Ticket creation occurs in the approval transaction; a receipt or external URL does not itself confirm payment.
- [ ] Payment method configuration CRUD and complete method fields (account holder, external URL, instructions, logo/QR, active state) are not exposed in an organization settings UI.
- [ ] Full immutable decision history display and reconciliation dashboard.
- [ ] Test duplicate references, incorrect amount, resubmission, unauthorized approval, and failed upload cleanup.

### 6. Refunds

- [x] Participant refund request through an unguessable registration reference; pending/approved/rejected/completed records; organization review; external completion reference; ticket and registration status update on completion.
- [x] Refund history and unique active-request guard are persisted; submission is rate limited by reference.
- [ ] Eligibility rules, partial amount adjustment, error/success form feedback, and complete participant notification/history UX.
- [ ] Tests for every transition, authorization, duplicate requests, and ticket side effects.

### 7. Tickets and QR/online attendance

- [x] Unique ticket IDs, signed QR token validation, digest persistence, individual group tickets, ticket history, PDF and responsive on-screen card.
- [x] Camera/manual scanner uses a server-side check-in endpoint; event/organization scope and atomic uniqueness prevent a second successful scan.
- [ ] Organization logo is stored in the schema but not rendered on ticket/PDF.
- [ ] Ticket cancellation/staff management UI and history view.
- [ ] API tests for invalid, wrong-event, unpaid, cancelled, refunded, repeated and simultaneous scans.

### 8. Offline check-in

- [ ] Not implemented. Prisma records exist but there is no authenticated pack download, signed device/event scope, encrypted local cache, offline QR verification/recording UI, sync endpoint, conflict review, or sync history UI.

### 9. Notifications and SMS/email

- [ ] In-app notification creation/read UI and lifecycle triggers are not implemented despite schema models.
- [ ] SMS delivery adapter, actual provider request, retry/worker, deduplication, callback handling, and delivery management are not implemented. `.env.example` currently has unused SMS variables.
- [ ] Email notifications/provider integration and event reminder scheduling are not implemented.

### 10. Certificates

- [ ] Not implemented beyond Prisma models. No template UI, eligibility rules, issuance service, PDF/download, verification route, or tests.

### 11. Administration and participants

- [x] Organization and event review pages have server-side system-admin checks.
- [ ] Platform overview/statistics, org/event/payment/ticket/participant/staff/audit management, filtering, sorting, pagination, and operational controls are incomplete.
- [ ] Participant account/dashboard and phone-based registration recovery are not implemented; current reference page is bearer-accessible and contains private registration/ticket details.
- [ ] Admin dashboard authorization and direct-URL tests.

### 12. Reports

- [x] Organization-scoped summary counts, verified-payment-only revenue, and CSV exports for registrations, payments, attendance, and refunds.
- [x] CSV escaping and spreadsheet-formula handling have unit tests.
- [ ] PDF export, waitlist report, payment-method breakdown, event/category sales reports, date filters, pagination, and tests are incomplete. CSV handlers cap records at 10,000 without pagination.

### 13. Security and data isolation

- [x] Server-side organization membership checks are used on inspected staff pages/actions; tenant-owned queries in reviewed report/payment/refund/check-in paths include organization scope.
- [x] Check-in rejects cancelled/unpublished events and responds with explicit unauthorized/forbidden statuses.
- [x] Private receipt storage uses file signature checks, private keys, size/type checks, no-store delivery, and short-lived signed access. Production uses private Vercel Blob with OIDC; actual Blob I/O still needs Vercel credentials to verify.
- [x] Secrets are server-side; secure production cookie flags are configured; capacity and check-in use database transactions/unique constraints.
- [x] PostgreSQL RLS is enabled and forced across tenant and participant business tables with signed transaction-local actor/capability context and explicit app/auth/migration roles.
- [x] Adversarial direct-database tests cover cross-tenant events, participants, payment submissions/receipts, refunds, reports/audit, attendance, role escalation, and unauthorized administrative updates.
- [x] Focused unauthenticated API probes verify public-event check-in is unauthorized and private cross-tenant event lookup is hidden.
- [ ] Complete API authorization matrix and payment/refund/check-in lifecycle integration tests under RLS.
- [ ] Full production CSP, explicit API origin policy, structured redacted logging, security monitoring, and abuse tests.
- [ ] Validate Vercel Blob private-store access, OIDC permissions, backup, and retention in a real deployment.
- [ ] Review auth reset/account verification and public bearer-reference exposure before pilot.

### 14. Database, performance, and operations

- [x] PostgreSQL schema has foreign keys, uniqueness constraints, selected indexes, and six ordered migrations checked in.
- [x] Full migration chain applied cleanly to a disposable PostgreSQL database; role provisioning verifies app/auth roles are non-superuser, `NOBYPASSRLS`, non-owner, and least privilege.
- [ ] Apply migrations and provision roles on the pre-existing development/production databases; validate upgrade and rollback/recovery procedures.
- [ ] Implement pagination for review queues and histories; current pages use fixed `take` limits or unbounded small-admin queries.
- [x] Configure bounded app/auth PostgreSQL pools, explicit transaction limits, verified TLS for remote database URLs, and relation joins; local concurrent Prisma requests and RLS isolation passed.
- [ ] Configure CI, staging/production deployment, TLS/domain, health checks, logs/alerts, backup automation, and restore drill.
- [ ] Verify production Neon/Vercel environment variables and database roles; `.env.local` contains a Neon URL but production-vs-development purpose could not be established safely, and Vercel settings were unavailable. No Neon connection was made.
- [ ] Validate Vercel Blob, email and SMS credentials/provider contracts; no provider has been activated or externally verified.

## Prioritized execution order

1. Add security headers, validate every action/API tenant/role boundary, and create multi-tenant adversarial integration tests.
2. Add missing error/success states and close core registration/payment/refund lifecycle defects; implement reservation cleanup and waitlist promotion.
3. Implement administration of organization staff and payment settings; participant access/recovery protections.
4. Implement offline ticket pack + signed sync/conflict flows.
5. Add notification delivery architecture with configured SMS/email adapters and retries.
6. Implement certificates and complete paginated CSV/PDF reporting.
7. Complete clean-database migration, E2E/security/concurrency gates, production deployment and recovery runbooks.

No item is COMPLETE AND TESTED until automated tests exercise its actual authorization and persistence path. The current release status is **NOT PRODUCTION READY**.
