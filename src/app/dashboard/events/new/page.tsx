import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/authorization";
import { prisma } from "@/lib/prisma";
import EventForm from "./form";

export const dynamic = "force-dynamic";

export default async function NewEventPage() {
  const session = await getCurrentSession();
  if (!session || session.user.banned) redirect("/login");
  if (!session.user.emailVerified) redirect("/login?verify=1");
  const organizations = session.user.systemRole === "SUPER_ADMIN"
    ? await prisma.organization.findMany({ where: { status: "VERIFIED" }, select: { id: true, name: true }, orderBy: { name: "asc" } })
    : (await prisma.organizationMember.findMany({ where: { userId: session.user.id, status: "ACTIVE", role: "CHURCH_ADMIN", organization: { status: "VERIFIED" } }, select: { organization: { select: { id: true, name: true } } } })).map(member => member.organization);
  return <main className="mx-auto min-h-screen max-w-3xl px-5 py-8"><Link href={session.user.systemRole === "SUPER_ADMIN" ? "/admin" : "/dashboard"} className="text-sm font-semibold text-[var(--forest)]">← {session.user.systemRole === "SUPER_ADMIN" ? "Platform administration" : "Organizer dashboard"}</Link><p className="mt-8 text-xs font-bold tracking-[.16em] text-[var(--forest)]">EVENT SUBMISSION</p><h1 className="serif mt-2 text-4xl text-[var(--deep)]">Create an event</h1><p className="mt-2 text-sm text-[var(--muted)]">New events follow TIKÉT’s existing review and publication process.</p>{organizations.length?<EventForm organizations={organizations} directUploads={process.env.STORAGE_DRIVER === "r2"}/>:<div className="mt-6 rounded-lg bg-[#fff4d7] p-4 text-sm text-[#6c551b]">There are no verified organizations available for event creation.</div>}</main>;
}
