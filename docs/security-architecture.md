# Security architecture

## Trust boundaries

The browser is untrusted. Forms, path parameters, cookies, and client-side role labels are inputs only. Authentication, organization scope, roles, event status, capacity, payment state, ticket status, and check-in uniqueness are re-read and enforced on the server.

## Authorization model

`User.systemRole` is reserved for platform-wide administrators. Organization roles are attached to `OrganizationMember` rows (`CHURCH_ADMIN`, `PAYMENT_VERIFIER`, `ENTRANCE_STAFF`). A request must resolve a live session, an active organization membership, and a permission for the requested operation. Services scope all reads and writes by the authorized organization. Super-admin operations are separate services and are audited.

## High-risk transactions

- **Registration:** lock the event/category inventory, validate published state and deadline, reserve every participant seat, and persist registration rows in one transaction. If sold out, create at most one active waitlist entry per normalized phone/event.
- **Payment approval:** verify actor scope, pending state, exact expected amount, and transaction-reference uniqueness. Record decision and audit event and issue one unique token per participant in the same transaction. Repeated approval is idempotent.
- **Check-in:** hash the presented opaque token, validate ticket/event/payment status, then insert one unique check-in record in a transaction. A unique ticket check-in constraint is the final duplicate defense.
- **Offline sync:** accept only signed, event-bound submissions from an authorized staff device. Preserve each local scan result and report server conflicts rather than replacing attendance history.

## Data protection

Receipt binaries live in private object storage. The database stores keys, detected media type, size, uploader, and timestamps. Access uses short-lived signed downloads after authorization. Transaction data and recovery phone numbers are not exposed in public event queries. Secrets are environment-only and excluded from logs.

## Operational controls

Use secure, HTTP-only, SameSite cookies; CSRF/origin checks on mutations; server-side input schemas; per-IP and per-account rate limits; audit trails; security headers; and least-privilege database/storage credentials. Production setup must enable TLS, backups, secret rotation, alerting, and retention policies.
