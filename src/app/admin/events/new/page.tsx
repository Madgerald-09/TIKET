import Link from "next/link";
import { redirect } from "next/navigation";
import { requireSystemAdministrator } from "@/lib/authorization";
import { prisma } from "@/lib/prisma";
import AdminEventForm from "../event-form";

export const dynamic = "force-dynamic";

export default async function NewPlatformEventPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  try { await requireSystemAdministrator(); } catch { redirect("/login"); }
  const [{ error }, categories] = await Promise.all([
    searchParams,
    prisma.eventCategory.findMany({ where: { organizationId: null, isSystem: true, active: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  return <main className="mx-auto min-h-screen max-w-4xl px-5 py-8 md:py-12">
    <Link href="/admin/events" className="text-sm font-semibold text-[var(--forest)]">← Events</Link>
    <p className="mt-8 text-xs font-bold tracking-[.18em] text-[var(--forest)]">PLATFORM EVENT</p>
    <h1 className="serif mt-2 text-4xl text-[var(--deep)]">Create event</h1>
    <p className="mt-2 text-sm text-[var(--muted)]">Create a draft, preview it, or publish it directly to TIKÉT.</p>
    {categories.length ? <AdminEventForm categories={categories} error={error}/> : <p className="mt-6 rounded-xl bg-[#fff4d7] p-4 text-sm text-[#755913]">No platform event categories are configured. Apply pending database migrations with `npm run db:deploy`, then reload this page.</p>}
  </main>;
}
