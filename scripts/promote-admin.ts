import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { securePostgresConnectionString } from "../src/lib/postgres-connection.ts";

const email = process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase();
if (!email) throw new Error("Set SUPER_ADMIN_EMAIL to an existing account email.");
const migrationDatabaseUrl = process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL;
if (!migrationDatabaseUrl) throw new Error("MIGRATION_DATABASE_URL is required.");

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: securePostgresConnectionString(migrationDatabaseUrl), max: 1, connectionTimeoutMillis: 10_000, keepAlive: true }) });
try {
  const user = await prisma.user.findUnique({ where: { email }, select: { id: true, email: true, systemRole: true } });
  if (!user) throw new Error(`No TIKÉT account exists for ${email}. Register and verify the address first.`);
  await prisma.$transaction(async tx => {
    await tx.user.update({ where: { id: user.id }, data: { systemRole: "SUPER_ADMIN" } });
    await tx.auditLog.create({ data: { actorId: user.id, action: "SYSTEM_ROLE_BOOTSTRAP", targetType: "User", targetId: user.id, metadata: { role: "SUPER_ADMIN" } } });
  });
  console.log(`Granted SUPER_ADMIN to ${user.email}.`);
} finally {
  await prisma.$disconnect();
}
