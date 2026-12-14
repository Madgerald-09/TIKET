import Link from "next/link";
import { redirect } from "next/navigation";
import { requireSystemAdministrator } from "@/lib/authorization";
import { prisma } from "@/lib/prisma";
import { setPlatformAdministrator } from "@/app/admin/actions";

export const dynamic = "force-dynamic";

export default async function AdministratorsPage() {
  try { await requireSystemAdministrator(); } catch { redirect("/dashboard"); }
  const users = await prisma.user.findMany({ orderBy: { createdAt: "desc" }, take: 200, select: { id: true, name: true, email: true, systemRole: true, banned: true } });
  return <main className="mx-auto min-h-screen max-w-6xl px-5 py-10"><Link href="/admin" className="text-sm font-semibold text-[var(--forest)]">← Administration</Link><p className="mt-10 text-xs font-bold tracking-[.18em] text-[var(--forest)]">PLATFORM ADMINISTRATION</p><h1 className="serif mt-2 text-4xl text-[var(--deep)]">Administrators</h1><p className="mt-2 text-sm text-[var(--muted)]">Assign or revoke TIKÉT Super Administrator access.</p><form action={setPlatformAdministrator} className="mt-6 flex flex-wrap gap-3 rounded-xl border border-[var(--line)] bg-white p-5"><input name="email" type="email" required placeholder="administrator@example.com" className="min-w-64 flex-1 rounded-lg border border-[#dce2dc] px-3 py-2 text-sm"/><select name="grant" className="rounded-lg border border-[#dce2dc] px-3 py-2 text-sm"><option value="true">Grant Super Administrator</option><option value="false">Revoke Super Administrator</option></select><button className="rounded-lg bg-[var(--forest)] px-4 py-2 text-sm font-semibold text-white">Apply</button></form><div className="mt-7 overflow-hidden rounded-xl border border-[var(--line)] bg-white"><div className="overflow-x-auto"><table className="w-full min-w-[680px] text-left text-sm"><thead className="bg-[#fafbf9] text-xs text-[var(--muted)]"><tr><th className="p-3">User</th><th className="p-3">Platform role</th><th className="p-3">Status</th></tr></thead><tbody>{users.map(user=><tr key={user.id} className="border-t border-[var(--line)]"><td className="p-3"><b>{user.name}</b><small className="block text-xs text-[var(--muted)]">{user.email}</small></td><td className="p-3">{user.systemRole === "SUPER_ADMIN" ? "Super Administrator" : "User"}</td><td className="p-3">{user.banned ? "Suspended" : "Active"}</td></tr>)}</tbody></table></div></div></main>;
}
