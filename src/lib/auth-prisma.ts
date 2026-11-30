import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

const connectionString = process.env.AUTH_DATABASE_URL;
if (!connectionString) throw new Error("AUTH_DATABASE_URL is required for the restricted authentication database connection.");

const globalForAuthPrisma = globalThis as unknown as { authPrisma?: PrismaClient };
export const authPrisma = globalForAuthPrisma.authPrisma ?? new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
if (process.env.NODE_ENV !== "production") globalForAuthPrisma.authPrisma = authPrisma;
