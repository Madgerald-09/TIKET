import "server-only";
import { createHmac } from "node:crypto";
import { headers } from "next/headers";
import { cache } from "react";
import { PrismaPg } from "@prisma/adapter-pg";
import { Prisma, PrismaClient } from "@/generated/prisma/client";
import { auth } from "@/lib/auth";
import { currentRlsContext, runWithRlsContext, type RlsContext } from "@/lib/rls-context";

const globalForPrisma = globalThis as unknown as { prismaBase?: PrismaClient; prismaScoped?: ReturnType<typeof createScopedPrisma> };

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
  return new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
}

function createScopedPrisma() {
  const base = globalForPrisma.prismaBase ?? createBasePrisma();
  globalForPrisma.prismaBase = base;
  return base.$extends({
    name: "signed-postgres-rls-context",
    query: {
      $allOperations({ args, query }) {
        return (async () => {
          const context = await resolveContext();
          const { payload, signature } = signContext(context);
          const [, result] = await base.$transaction([
            base.$executeRaw`SELECT set_config('tiket.context', ${payload}, true), set_config('tiket.context_sig', ${signature}, true)`,
            query(args),
          ]);
          return result;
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
  const { payload, signature } = signContext(context);
  const base = globalForPrisma.prismaBase ?? createBasePrisma();
  globalForPrisma.prismaBase = base;
  return base.$transaction(async tx => {
    await tx.$executeRaw`SELECT set_config('tiket.context', ${payload}, true), set_config('tiket.context_sig', ${signature}, true)`;
    return callback(tx);
  }, options);
}
