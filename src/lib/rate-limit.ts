import "server-only";
import { randomUUID } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";

export async function consumeRateLimit(tx: Prisma.TransactionClient, key: string, max: number, windowSeconds: number) {
  const now = BigInt(Date.now());
  const rows = await tx.$queryRaw<Array<{ count: number }>>`
    INSERT INTO "RateLimit" ("id", "key", "count", "lastRequest")
    VALUES (${randomUUID()}, ${key}, 1, ${now})
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN EXCLUDED."lastRequest" - "RateLimit"."lastRequest" > ${BigInt(windowSeconds * 1000)} THEN 1 ELSE "RateLimit"."count" + 1 END,
      "lastRequest" = EXCLUDED."lastRequest"
    RETURNING "count"
  `;
  return (rows[0]?.count ?? max + 1) <= max;
}
