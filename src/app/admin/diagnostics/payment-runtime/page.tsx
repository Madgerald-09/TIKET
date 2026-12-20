import { redirect } from "next/navigation";
import Link from "next/link";
import { requireSystemAdministrator } from "@/lib/authorization";
import PaymentRuntimeDiagnosticForm from "./diagnostic-form";

export const dynamic = "force-dynamic";

export default async function PaymentRuntimeDiagnosticPage() {
  try {
    await requireSystemAdministrator();
  } catch {
    redirect("/admin/login");
  }

  return <main className="mx-auto min-h-screen max-w-4xl px-5 py-8">
    <Link href="/admin" className="text-sm font-semibold text-[var(--forest)]">← Administration</Link>
    <p className="mt-8 text-xs font-bold tracking-[.16em] text-[var(--forest)]">TEMPORARY SUPPORT TOOL</p>
    <h1 className="serif mt-2 text-3xl text-[var(--deep)]">Payment runtime check</h1>
    <p className="mt-2 text-sm text-[var(--muted)]">SUPER_ADMIN access only. The check is read-only and should be removed after this issue is resolved.</p>
    <PaymentRuntimeDiagnosticForm/>
  </main>;
}
