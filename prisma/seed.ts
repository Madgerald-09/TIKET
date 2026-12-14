import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { securePostgresConnectionString } from "../src/lib/postgres-connection.ts";

const connectionString = process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL is required.");
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: securePostgresConnectionString(connectionString), max: 1, connectionTimeoutMillis: 10_000, keepAlive: true }) });
const categories = ["Church Trips", "Conferences", "Youth Events", "Retreats", "Religious Celebrations", "Seminars", "Workshops", "Community Events", "Charity Events"];
try {
  for (const name of categories) {
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const existing = await prisma.eventCategory.findFirst({ where: { organizationId: null, slug }, select: { id: true } });
    if (!existing) await prisma.eventCategory.create({ data: { name, slug, isSystem: true } });
  }
  console.log(`Seeded ${categories.length} platform event categories.`);
} finally {
  await prisma.$disconnect();
}
