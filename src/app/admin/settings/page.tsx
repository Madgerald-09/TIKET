import Link from "next/link";
import { redirect } from "next/navigation";
import { requireSystemAdministrator } from "@/lib/authorization";
import { prisma } from "@/lib/prisma";
import { savePlatformSettings } from "@/app/admin/actions";

export const dynamic = "force-dynamic";

export default async function SystemSettingsPage() {
  try { await requireSystemAdministrator(); } catch { redirect("/dashboard"); }
  const settings = await prisma.platformSetting.findMany({ orderBy: { key: "asc" } });
  const values = new Map(settings.map(setting => [setting.key, typeof setting.value === "string" ? setting.value : String(setting.value)]));
  return <main className="mx-auto min-h-screen max-w-4xl px-5 py-10"><Link href="/dashboard" className="text-sm font-semibold text-[var(--forest)]">← Dashboard</Link><p className="mt-10 text-xs font-bold tracking-[.18em] text-[var(--forest)]">PLATFORM ADMINISTRATION</p><h1 className="serif mt-2 text-4xl text-[var(--deep)]">System settings</h1><p className="mt-2 text-sm text-[var(--muted)]">Only Super Administrators can read or change these platform values.</p><form action={savePlatformSettings} className="mt-7 grid gap-3 rounded-xl border border-[var(--line)] bg-white p-5"><label className="text-sm">Site name<input name="siteName" required defaultValue={values.get("siteName") || "TIKÉT"} className="mt-1 block w-full rounded-lg border border-[#dce2dc] px-3 py-2"/></label><label className="text-sm">Support email<input name="supportEmail" type="email" defaultValue={values.get("supportEmail") || ""} className="mt-1 block w-full rounded-lg border border-[#dce2dc] px-3 py-2"/></label><label className="text-sm">Default language<select name="defaultLocale" defaultValue={values.get("defaultLocale") || "en"} className="mt-1 block w-full rounded-lg border border-[#dce2dc] px-3 py-2"><option value="en">English</option><option value="am">Amharic</option></select></label><button className="w-fit rounded-lg bg-[var(--forest)] px-4 py-2 text-sm font-semibold text-white">Save settings</button></form><div className="mt-5 overflow-hidden rounded-xl border border-[var(--line)] bg-white"><table className="w-full text-left text-sm"><thead className="bg-[#fafbf9] text-xs text-[var(--muted)]"><tr><th className="p-3">Key</th><th className="p-3">Value</th><th className="p-3">Updated</th></tr></thead><tbody>{settings.map(setting=><tr key={setting.key} className="border-t border-[var(--line)]"><td className="p-3 font-mono text-xs">{setting.key}</td><td className="p-3">{String(setting.value)}</td><td className="p-3 text-xs text-[var(--muted)]">{setting.updatedAt.toLocaleString()}</td></tr>)}</tbody></table></div></main>;
}
