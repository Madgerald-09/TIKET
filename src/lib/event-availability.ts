import "server-only";
import { withRlsTransaction } from "@/lib/prisma";

export async function getPublicEventAvailability(eventIds: string[]) {
  if (!eventIds.length) return new Map<string, number>();
  const rows = await withRlsTransaction(tx => tx.$queryRaw<Array<{ eventId: string; remaining: number }>>`
    SELECT id AS "eventId", tiket_security.public_event_remaining(id) AS remaining
    FROM unnest(${eventIds}::text[]) AS ids(id)
  `);
  return new Map(rows.map(row => [row.eventId, Number(row.remaining)]));
}

export async function getPublicTicketAvailability(categoryIds: string[]) {
  if (!categoryIds.length) return new Map<string, number>();
  const rows = await withRlsTransaction(tx => tx.$queryRaw<Array<{ categoryId: string; remaining: number }>>`
    SELECT id AS "categoryId", tiket_security.public_ticket_category_remaining(id) AS remaining
    FROM unnest(${categoryIds}::text[]) AS ids(id)
  `);
  return new Map(rows.map(row => [row.categoryId, Number(row.remaining)]));
}
