# TIKÉT production completion checklist

Audit date: 2026-11-30. Status below reflects code paths inspected in this repository; a visible control or Prisma model is not counted as a complete feature without a working and tested flow.

Status key: **Implemented, not fully verified** means the feature has an application path but lacks the full acceptance tests; **Partial** means a material part of the requested workflow is absent; **Not implemented** means only schema/config exists, or no functional flow was found.

## Audit summary

- Existing architecture: Next.js App Router, TypeScript, Tailwind, Prisma 7/PostgreSQL, Better Auth, local-development/S3-compatible private storage, server actions and route handlers.
- Core persisted paths found: account signup/sign-in/sign-out; organization submission/review; event submission/review/publish; individual/group registration; external payment proof and manual review; ticket issuance, QR/PDF, and online check-in; refund request/review; selected organization CSV reports.
- No browser-localStorage state is used by those Next.js workflows. The root `index.html`, `app.js`, and `styles.css` are a retained legacy static UI, excluded from application lint; they are not the production application.
- The Prisma schema contains tables for waitlists, refunds, notifications/SMS, certificates, and offline sync. Several of those tables do not yet have complete service, UI, job, or test flows.
- Three ordered migrations are present: initial schema, optional refund-history actor, and unique active-refund key. The development DB has applied migrations; clean-database migration verification and production database verification have not been completed.
- Existing automated tests are utility-level Node tests only (capacity arithmetic, CSV escaping, QR token signatures). There are no integration tests, browser E2E tests, authorization tests, tenant-boundary tests, or concurrency tests. The latest run passed 7 unit assertions across three test files.
- No production deployment target, CI workflow, background job worker, error-monitoring integration, backup automation, or operational runbook is configured.
- Critical connection finding: the local Compose bootstrap uses `POSTGRES_USER=tiket`, which is PostgreSQL's initial superuser. The current `.env.local` runtime connection therefore bypasses RLS even if policies were merely added. Runtime and migration/auth connections must be separated before RLS can provide enforcement.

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

## Checklist

### 1. Authentication and user management

- [x] Email/password registration and login use Better Auth; minimum password length is 12.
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
- [x] Private receipt storage uses file signature checks, private keys, size/type checks, no-store delivery, and short-lived signed access.
- [x] Secrets are server-side; secure production cookie flags are configured; capacity and check-in use database transactions/unique constraints.
- [ ] PostgreSQL row-level security is not enabled. Tenant safety currently relies on application query scoping; no database policy defense-in-depth exists.
- [ ] No systematic audit of every tenant query/action and no cross-tenant adversarial tests.
- [ ] Full production CSP, explicit API origin policy, structured redacted logging, security monitoring, and abuse tests.
- [ ] Validate S3 private-bucket policy, IAM least privilege, encryption, backup, and retention in a real deployment.
- [ ] Review auth reset/account verification and public bearer-reference exposure before pilot.

### 14. Database, performance, and operations

- [x] PostgreSQL schema has foreign keys, uniqueness constraints, and selected indexes; three migrations are checked in.
- [x] Existing local development database reports all three checked-in migrations applied and up to date.
- [ ] Run migration chain against a disposable clean database, validate existing database upgrade, and test rollback/recovery procedure.
- [ ] Implement pagination for review queues and histories; current pages use fixed `take` limits or unbounded small-admin queries.
- [ ] Configure CI, staging/production deployment, TLS/domain, health checks, logs/alerts, backup automation, restore drill, secrets rotation, and connection-pool sizing.
- [ ] Validate production S3, email and SMS credentials/provider contracts; no provider has been activated or verified.

## Prioritized execution order

1. Add security headers, validate every action/API tenant/role boundary, and create multi-tenant adversarial integration tests.
2. Add missing error/success states and close core registration/payment/refund lifecycle defects; implement reservation cleanup and waitlist promotion.
3. Implement administration of organization staff and payment settings; participant access/recovery protections.
4. Implement offline ticket pack + signed sync/conflict flows.
5. Add notification delivery architecture with configured SMS/email adapters and retries.
6. Implement certificates and complete paginated CSV/PDF reporting.
7. Complete clean-database migration, E2E/security/concurrency gates, production deployment and recovery runbooks.

No item is COMPLETE AND TESTED until automated tests exercise its actual authorization and persistence path. The current release status is **NOT PRODUCTION READY**.
