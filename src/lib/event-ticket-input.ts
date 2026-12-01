import { z } from "zod";

const requiredNumber = z.string().trim().min(1).pipe(z.coerce.number());

const ticketTypeInput = z.object({
  name: z.string().trim().min(2).max(80),
  price: requiredNumber.pipe(z.number().finite().min(0).max(100000000)),
  capacity: requiredNumber.pipe(z.number().int().min(1).max(100000)),
  description: z.string().trim().max(500).optional().or(z.literal("")),
});

export const eventTicketTypesInput = z.array(ticketTypeInput).min(1).max(10).superRefine((types, context) => {
  const names = new Set<string>();
  for (const [index, type] of types.entries()) {
    const normalizedName = type.name.toLocaleLowerCase();
    if (names.has(normalizedName)) {
      context.addIssue({ code: "custom", path: [index, "name"], message: "Ticket type names must be unique." });
    }
    names.add(normalizedName);
  }
  if (types.reduce((sum, type) => sum + type.capacity, 0) > 100000) {
    context.addIssue({ code: "custom", path: [], message: "Combined ticket quantity cannot exceed 100,000." });
  }
});
