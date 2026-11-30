# TIKÉT

TIKÉT is a multi-organization event registration and ticketing platform for Ethiopian churches and religious organizations. It uses Next.js, TypeScript, PostgreSQL, Prisma, Better Auth, private file storage, and manually verified external payments.

## Local development

Requirements: Node.js 22.23.5 (see `.nvmrc`), npm, and Docker Compose.

1. Copy `.env.example` to `.env.local` and set unique `BETTER_AUTH_SECRET`, `TICKET_QR_SECRET`, and `PRIVATE_FILE_SECRET` values plus the local database URL.
2. Start PostgreSQL with `docker compose up -d postgres`.
3. Install packages using `npm ci`.
4. Generate Prisma Client and apply migrations: `npm run db:generate` then `npm run db:migrate`. Check migration state with `npm run db:status`.
5. Seed built-in event categories with `npm run db:seed`.
6. Promote the initial super administrator: set `SUPER_ADMIN_EMAIL` to a registered account and run `npm run admin:promote`.
7. Start the development server with `npm run dev`.

The local storage driver writes private uploads to `.local-data/private`. Production must configure an S3-compatible private bucket and credentials. Never expose a bucket publicly. Keep `.env.local` and all credentials out of source control.

## Implemented application flows

- Account signup/sign-in and server-side sessions.
- Organization submission, super-admin verification decisions, and membership-based organization access.
- Event creation, review snapshots, approval, and approved public event discovery.
- Individual and group registration, category capacity checks, waitlist entry, and reference-based registration status.
- External payment instructions, private receipt upload, manual review, and ticket issuance only after approval (free registrations issue tickets transactionally).
- Refund requests, organization review, and completion records tied to an externally verified refund reference.
- Signed QR ticket tokens, ticket PDF generation, camera/manual scanner, atomic online check-in, and audit history.
- Tenant-scoped attendance, payment, registration, and refund CSV reports with verified payment revenue separated from submitted amounts.

## Development checks

Run `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build`; use `npm run db:status` to inspect the migration state. Database changes must be made in `prisma/schema.prisma` and recorded as Prisma migrations. The current automated tests cover capacity calculations, CSV encoding/formula handling, and ticket-token validation; the full end-to-end and adversarial test plan is not complete.

## Current delivery status

This repository contains a working application foundation and several core persisted workflows. It is **not production-ready** and must not be used to handle real participants or payment evidence until the remaining requirements and release checks are complete. In particular, offline check-in synchronization, SMS delivery, certificate generation, participant phone verification, PDF report exports, tenant-isolation/concurrency integration tests, and operational deployment checks remain incomplete. Reports currently provide summaries and CSV exports. External payment is not processed by TIKÉT; staff independently verify payment using their provider records.

See [docs/implementation-plan.md](docs/implementation-plan.md) and [docs/security-architecture.md](docs/security-architecture.md) for architecture and the implementation checklist.
