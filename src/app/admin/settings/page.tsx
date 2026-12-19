import Link from "next/link";
import { redirect } from "next/navigation";
import { requireSystemAdministrator } from "@/lib/authorization";
import { prisma } from "@/lib/prisma";
import { savePlatformSettings } from "@/app/admin/actions";
import { getRequestLocale } from "@/lib/locale";
import { translate } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export default async function SystemSettingsPage() {
  try { await requireSystemAdministrator(); } catch { redirect("/admin/login"); }
  const locale = await getRequestLocale();
  const settings = await prisma.platformSetting.findMany({ orderBy: { key: "asc" } });
  const values = new Map(settings.map(setting => [setting.key, typeof setting.value === "string" ? setting.value : String(setting.value)]));
  const defaultLocale = values.get("defaultLocale") === "en" ? "en" : "am";
  return <main className="mx-auto min-h-screen max-w-4xl px-5 py-10">
    <Link href="/admin" className="text-sm font-semibold text-[var(--forest)]">← {translate(locale, "administration")}</Link>
    <p className="mt-10 text-xs font-bold tracking-[.18em] text-[var(--forest)]">{translate(locale, "platformAdministration")}</p>
    <h1 className="serif mt-2 text-4xl text-[var(--deep)]">{translate(locale, "platformSettings")}</h1>
    <p className="mt-2 text-sm text-[var(--muted)]">{translate(locale, "onlySuperAdmins")}</p>
    <form action={savePlatformSettings} className="mt-7 grid gap-3 rounded-xl border border-[var(--line)] bg-white p-5">
      <label className="text-sm">{translate(locale, "siteName")}<input name="siteName" required defaultValue={values.get("siteName") || "TIKÉT"} className="mt-1 block w-full rounded-lg border border-[#dce2dc] px-3 py-2"/></label>
      <label className="text-sm">{translate(locale, "supportEmail")}<input name="supportEmail" type="email" defaultValue={values.get("supportEmail") || ""} className="mt-1 block w-full rounded-lg border border-[#dce2dc] px-3 py-2"/></label>
      <fieldset id="language" className="rounded-lg border border-[var(--line)] p-3">
        <legend className="px-1 text-sm font-semibold">{translate(locale, "languageSettings")}</legend>
        <label className="text-sm">{translate(locale, "defaultLanguage")}<select name="defaultLocale" defaultValue={defaultLocale} className="mt-1 block w-full rounded-lg border border-[#dce2dc] px-3 py-2"><option value="am">አማርኛ — Amharic</option><option value="en">English</option></select></label>
        <p className="mt-2 text-xs leading-5 text-[var(--muted)]">{translate(locale, "defaultLanguageExplanation")}</p>
      </fieldset>
      <button className="w-fit rounded-lg bg-[var(--forest)] px-4 py-2 text-sm font-semibold text-white">{translate(locale, "saveSettings")}</button>
    </form>
  </main>;
}
