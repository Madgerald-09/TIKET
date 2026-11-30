import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { securePostgresConnectionString } from "@/lib/postgres-connection";

const connectionString = process.env.AUTH_DATABASE_URL;
if (!connectionString) throw new Error("AUTH_DATABASE_URL is required for the restricted authentication database connection.");

const globalForAuthPrisma = globalThis as unknown as { authPrisma?: PrismaClient };
export const authPrisma = globalForAuthPrisma.authPrisma ?? new PrismaClient({
  adapter: new PrismaPg({ connectionString: securePostgresConnectionString(connectionString), max: 3, connectionTimeoutMillis: 10_000, idleTimeoutMillis: 30_000, keepAlive: true }),
  transactionOptions: { maxWait: 10_000, timeout: 15_000 },
});
if (process.env.NODE_ENV !== "production") globalForAuthPrisma.authPrisma = authPrisma;
