import { config } from "dotenv";
import { defineConfig, env } from "prisma/config";

config({ path: ".env.local" });
config({ path: ".env" });

const datasourceUrl = process.env.PRISMA_GENERATE_ONLY === "1"
  ? "postgresql://build:build@127.0.0.1:5432/build"
  : process.env.MIGRATION_DATABASE_URL || env("DATABASE_URL");

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: { url: datasourceUrl },
});
