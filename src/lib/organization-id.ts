import { z } from "zod";

export const organizationIdInput = z.union([z.cuid(), z.uuid()]);
