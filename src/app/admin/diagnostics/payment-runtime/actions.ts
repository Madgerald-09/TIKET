"use server";

import { createHash } from "node:crypto";
import { z } from "zod";
import { requireSystemAdministrator } from "@/lib/authorization";
import { withDatabaseContext, withRlsTransaction } from "@/lib/prisma";
import { securePostgresConnectionString } from "@/lib/postgres-connection";

const referenceSchema = z.string().regex(/^TK-\d{4}-[A-F0-9]{24}$/);

export type PaymentRuntimeDiagnostic =
  | { ok: false; code: "INVALID_REFERENCE" | "APP_DATABASE_URL_MISSING" | "APP_DATABASE_URL_INVALID" | "TIKET_RLS_SECRET_MISSING" | "DATABASE_QUERY_FAILED"; databaseErrorCode?: string }
  | {
      ok: true;
      targetFingerprint: string;
      neonHost: boolean;
      tlsVerified: boolean;
      databaseConnected: true;
      databaseNameMatchesTarget: boolean;
      rlsSecretConfigured: true;
      rlsSecretLengthOk: true;
      rlsContextAccepted: boolean;
      registrationVisible: boolean;
      status: string | null;
      paid: boolean;
      paymentMethodAssigned: boolean;
    };

/** Temporary, read-only, SUPER_ADMIN-only production diagnostic. Remove after resolution. */
export async function inspectPaymentRuntime(formData: FormData): Promise<PaymentRuntimeDiagnostic> {
  await requireSystemAdministrator();
  const parsed = referenceSchema.safeParse(formData.get("reference"));
  if (!parsed.success) return { ok: false, code: "INVALID_REFERENCE" };

  const connectionString = process.env.APP_DATABASE_URL;
  if (!connectionString) return { ok: false, code: "APP_DATABASE_URL_MISSING" };
  const secret = process.env.TIKET_RLS_SECRET;
  if (!secret) return { ok: false, code: "TIKET_RLS_SECRET_MISSING" };
  if (secret.length < 32) return { ok: false, code: "DATABASE_QUERY_FAILED", databaseErrorCode: "RLS_SECRET_TOO_SHORT" };

  let targetFingerprint: string;
  let neonHost: boolean;
  let tlsVerified: boolean;
  let databaseName: string;
  try {
    const configured = new URL(connectionString);
    const secure = new URL(securePostgresConnectionString(connectionString));
    databaseName = decodeURIComponent(configured.pathname.replace(/^\//, ""));
    const identity = `${configured.hostname.toLowerCase()}/${databaseName}`;
    targetFingerprint = createHash("sha256").update(identity).digest("hex").slice(0, 16);
    neonHost = configured.hostname.toLowerCase().endsWith(".neon.tech");
    tlsVerified = secure.searchParams.get("sslmode") === "verify-full";
  } catch {
    return { ok: false, code: "APP_DATABASE_URL_INVALID" };
  }

  try {
    return await withDatabaseContext({ registrationReference: parsed.data }, () => withRlsTransaction(async tx => {
      const identity = await tx.$queryRaw<Array<{ databaseName: string; accepted: boolean }>>`
        SELECT current_database() AS "databaseName",
          tiket_security.context()->>'registrationReference' = ${parsed.data} AS accepted
      `;
      const registration = await tx.registration.findUnique({
        where: { reference: parsed.data },
        select: { status: true, expectedAmount: true, paymentMethodId: true },
      });
      return {
        ok: true as const,
        targetFingerprint,
        neonHost,
        tlsVerified,
        databaseConnected: true as const,
        databaseNameMatchesTarget: identity[0]?.databaseName === databaseName,
        rlsSecretConfigured: true as const,
        rlsSecretLengthOk: true as const,
        rlsContextAccepted: identity[0]?.accepted === true,
        registrationVisible: Boolean(registration),
        status: registration?.status ?? null,
        paid: Boolean(registration && Number(registration.expectedAmount) > 0),
        paymentMethodAssigned: Boolean(registration?.paymentMethodId),
      };
    }));
  } catch (error) {
    const code = error && typeof error === "object" && "code" in error && typeof error.code === "string" && /^[A-Z0-9_]+$/.test(error.code)
      ? error.code
      : "DATABASE_QUERY_FAILED";
    return { ok: false, code: "DATABASE_QUERY_FAILED", databaseErrorCode: code };
  }
}
