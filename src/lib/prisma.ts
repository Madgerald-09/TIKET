import "server-only";
import { createHmac } from "node:crypto";
import { headers } from "next/headers";
import { cache } from "react";
import { PrismaPg } from "@prisma/adapter-pg";
import { Prisma, PrismaClient } from "@/generated/prisma/client";
import { securePostgresConnectionString } from "@/lib/postgres-connection";
import { auth } from "@/lib/auth";
import { currentRlsContext, runWithRlsContext, type RlsContext } from "@/lib/rls-context";

const globalForPrisma = globalThis as unknown as { prismaBase?: PrismaClient; prismaScoped?: ReturnType<typeof createScopedPrisma> };
const relationReturningOperations = new Set([
  "findUnique", "findUniqueOrThrow", "findFirst", "findFirstOrThrow", "findMany",
  "create", "update", "upsert", "delete",
]);

const requestActorId = cache(async () => {
  const session = await auth.api.getSession({ headers: await headers() });
  return session && !session.user.banned ? session.user.id : undefined;
});

function resolveContext(): Promise<RlsContext> | RlsContext {
  const explicit = currentRlsContext();
  if (explicit) return explicit;
  return requestActorId().then(actorId => actorId ? { actorId } : {});
}

function signContext(context: RlsContext) {
  const secret = process.env.TIKET_RLS_SECRET;
  if (!secret || secret.length < 32) throw new Error("TIKET_RLS_SECRET must contain at least 32 characters.");
  const payload = JSON.stringify(context);
  const signature = createHmac("sha256", secret).update(payload).digest("hex");
  return { payload, signature };
}

function createBasePrisma() {
  const connectionString = process.env.APP_DATABASE_URL;
  if (!connectionString) throw new Error("APP_DATABASE_URL is required for the non-privileged RLS-enforced application connection.");
  return new PrismaClient({
    adapter: new PrismaPg({ connectionString: securePostgresConnectionString(connectionString), max: 5, connectionTimeoutMillis: 10_000, idleTimeoutMillis: 30_000, keepAlive: true }),
    transactionOptions: { maxWait: 10_000, timeout: 15_000 },
  });
}

function createScopedPrisma() {
  const base = globalForPrisma.prismaBase ?? createBasePrisma();
  globalForPrisma.prismaBase = base;
  return base.$extends({
    name: "signed-postgres-rls-context",
    query: {
      $allOperations({ args, model, operation }) {
        if (!model) {
          throw new Error("Raw SQL must run through withRlsTransaction so its RLS context is transaction-local.");
        }
        return (async () => {
          const context = await resolveContext();
          const { payload, signature } = signContext(context);
          return base.$transaction(async tx => {
            await tx.$executeRaw`SELECT set_config('tiket.context', ${payload}, true), set_config('tiket.context_sig', ${signature}, true)`;
            const delegateName = model[0]!.toLowerCase() + model.slice(1);
            const delegate = (tx as unknown as Record<string, Record<string, unknown>>)[delegateName];
            const method = delegate?.[operation];
            if (typeof method !== "function") {
              throw new Error(`Unsupported Prisma operation for signed RLS context: ${model}.${operation}`);
            }
            const scopedArgs = relationReturningOperations.has(operation)
              ? { ...(args as Record<string, unknown>), relationLoadStrategy: "join" }
              : args;
            return (method as (this: unknown, operationArgs: unknown) => Promise<unknown>).call(delegate, scopedArgs);
          });
        })();
      },
    },
  });
}

export const prisma = globalForPrisma.prismaScoped ?? createScopedPrisma();
if (process.env.NODE_ENV !== "production") globalForPrisma.prismaScoped = prisma;

export async function withDatabaseContext<T>(capability: RlsContext, callback: () => Promise<T>): Promise<T> {
  const inherited = await resolveContext();
  return runWithRlsContext({ ...inherited, ...capability }, callback);
}

export async function withRlsTransaction<T>(
  callback: (tx: Prisma.TransactionClient) => Promise<T>,
  options?: { maxWait?: number; timeout?: number; isolationLevel?: Prisma.TransactionIsolationLevel },
): Promise<T> {
  const context = await resolveContext();
  return runRlsTransaction(context, callback, options);
}

/** Run a transaction with an explicit, signed RLS identity. */
export async function withExplicitRlsTransaction<T>(
  context: RlsContext,
  callback: (tx: Prisma.TransactionClient) => Promise<T>,
  options?: { maxWait?: number; timeout?: number; isolationLevel?: Prisma.TransactionIsolationLevel },
): Promise<T> {
  return runRlsTransaction(context, callback, options, true);
}

async function runRlsTransaction<T>(
  context: RlsContext,
  callback: (tx: Prisma.TransactionClient) => Promise<T>,
  options?: { maxWait?: number; timeout?: number; isolationLevel?: Prisma.TransactionIsolationLevel },
  verifyActor = false,
): Promise<T> {
  const { payload, signature } = signContext(context);
  const base = globalForPrisma.prismaBase ?? createBasePrisma();
  globalForPrisma.prismaBase = base;
  return base.$transaction(async tx => {
    await tx.$executeRaw`SELECT set_config('tiket.context', ${payload}, true), set_config('tiket.context_sig', ${signature}, true)`;
    if (verifyActor && context.actorId) {
      const rows = await tx.$queryRaw<Array<{ actorId: string | null }>>`SELECT tiket_security.actor_id() AS "actorId"`;
      if (rows[0]?.actorId !== context.actorId) throw new Error("The database rejected the signed account context.");
    }
    return callback(tx);
  }, { maxWait: 10_000, timeout: 15_000, ...options });
}
