# TIKÉT

TIKÉT is a multi-organization event registration and ticketing platform for Ethiopian churches and religious organizations. It uses Next.js, TypeScript, PostgreSQL, Prisma, Better Auth, private file storage, and manually verified external payments.

## Local development

Requirements: Node.js 22.23.5 (see `.nvmrc`), npm, and Docker Compose.

1. Copy `.env.example` to `.env.local` and set unique `BETTER_AUTH_SECRET`, `TICKET_QR_SECRET`, and `PRIVATE_FILE_SECRET` values plus the local database URL.
2. Set `GMAIL_USER` to the Gmail account used to send verification emails and `GMAIL_APP_PASSWORD` to its 16-character Google App Password. The account must have 2-Step Verification enabled. Remove spaces from the app password when setting it. Never use your regular Gmail password or commit/share the app password. Gmail may block unusual sign-ins or limit sending, so this is best-effort for a low-volume launch, not a high-volume mail service. In local development, when these variables are unset, the verification URL is printed in the server console. TIKÉT requires verified email addresses before password sign-in.
3. Start PostgreSQL with `docker compose up -d postgres`.
4. Install packages using `npm ci`.
5. Generate Prisma Client and apply migrations: `npm run db:generate` then `npm run db:migrate`. Check migration state with `npm run db:status`.
6. Seed built-in event categories with `npm run db:seed`.
7. Promote the initial super administrator: set `SUPER_ADMIN_EMAIL` to a registered account and run `npm run admin:promote`.
8. Start the development server with `npm run dev`.

The local storage driver writes private uploads to `.local-data/private`. Production payment proofs use a private Cloudflare R2 bucket through its S3-compatible API. Never expose the bucket publicly. Keep `.env.local` and all credentials out of source control.

### Event posters and terms PDF uploads

Event posters (JPG, PNG, or WebP, up to 5 MB) and terms PDFs (up to 10 MB) are optional and uploaded directly to a private R2 bucket. Configure `STORAGE_DRIVER=r2` and the R2 variables above. Add a bucket CORS rule allowing `PUT` from the exact deployed website origin (for example, `https://tiket-ruby.vercel.app`) with the `Content-Type` request header. Do not enable public bucket access; published assets are served through authorized application routes. The organizer can also enter terms as text and define up to 10 ticket types, each with its own ETB price, quantity, and optional notes; event capacity is their combined quantity.

Apply the `20261201212000_event_media_uploads` migration before deploying this feature.

### Migrating payment proofs to Cloudflare R2

Create a private R2 bucket and a bucket-scoped access key. Configure `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, and `R2_BUCKET_NAME` in the deployment environment. Keep `STORAGE_DRIVER=blob` until existing Vercel Blob files have been copied and verified.

For the one-time backfill, run `npm run storage:migrate-r2` with the production `APP_DATABASE_URL`, `AUTH_DATABASE_URL`, `TIKET_RLS_SECRET`, `BETTER_AUTH_SECRET`, and `BETTER_AUTH_URL`; set `MIGRATION_ADMIN_USER_ID` to an existing Super Admin ID; and provide the R2 variables, `BLOB_STORE_ID`, and a temporary `BLOB_READ_WRITE_TOKEN` that can read existing private files. The script copies in batches, verifies each object's size and SHA-256 against PostgreSQL, and can be safely rerun. It does not delete the source files.

After the migration completes, set `STORAGE_DRIVER=r2` and deploy. Confirm that authorized organization staff can still view payment proofs before revoking the temporary Blob token or deleting the old Blob objects. The app continues to authorize each download server-side; the R2 bucket itself must remain private.

## Implemented application flows

- Account signup/sign-in and server-side sessions.
- Organization submission, super-admin verification decisions, and membership-based organization access.
- In-app notifications for organization applications and reviews, event reviews, registrations, payment proofs and decisions, ticket issuance, and refund requests and outcomes. Users can read, mark individual notices read, or mark all read from `/notifications`.
- Event creation, review snapshots, approval, and approved public event discovery.
- Individual and group registration, category capacity checks, waitlist entry, and reference-based registration status.
- External payment instructions, private receipt upload, manual review, and ticket issuance only after approval (free registrations issue tickets transactionally).
- Refund requests, organization review, and completion records tied to an externally verified refund reference.
- Signed QR ticket tokens, ticket PDF generation, camera/manual scanner, atomic online check-in, and audit history.
- Tenant-scoped attendance, payment, registration, and refund CSV reports with verified payment revenue separated from submitted amounts.

## Development checks

Run `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build`; use `npm run db:status` to inspect the migration state. Database changes must be made in `prisma/schema.prisma` and recorded as Prisma migrations. Apply `20261201150000_notification_workflows` before deploying application code that writes the new notification types. Unit tests cover capacity calculations, CSV encoding/formula handling, ticket-token validation, notification link safety, and other focused helpers; the full end-to-end and adversarial test plan is not complete.

## Release commands

- `npm run db:status` checks migration state.
- `npm run db:deploy` applies committed Prisma migrations.
- `npm run db:provision-rls` rotates the RLS signing key and verifies least-privilege database roles.
- `npm run deploy:database` applies migrations and provisions RLS.
- `npm run deploy:check` runs type checking, unit tests, and the production build.
- `npm run deploy:app` generates Prisma Client and builds the application.
- `npm run deploy:release` is the complete local release pipeline: migrate, provision RLS, type-check, test, and build.

Set the production migration and runtime database values in the deployment environment before running release commands. The scripts prepare a release but do not push code or perform an external provider deployment automatically.

## Current delivery status

This repository contains a working application foundation and several core persisted workflows. It is **not production-ready** and must not be used to handle real participants or payment evidence until the remaining requirements and release checks are complete. In particular, offline check-in synchronization, SMS delivery, certificate generation, participant phone verification, PDF report exports, tenant-isolation/concurrency integration tests, and operational deployment checks remain incomplete. Reports currently provide summaries and CSV exports. External payment is not processed by TIKÉT; staff independently verify payment using their provider records.

See [docs/implementation-plan.md](docs/implementation-plan.md) and [docs/security-architecture.md](docs/security-architecture.md) for architecture and the implementation checklist.
