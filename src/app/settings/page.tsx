import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/authorization";
import { authPrisma } from "@/lib/auth-prisma";
import PasswordForm from "./password-form";
import SignOutButton from "@/app/dashboard/sign-out-button";
import { resolveLocale } from "@/lib/locale";
import { translate } from "@/lib/i18n";
import LanguageSelector from "@/app/language-selector";
import { Headset, UserRound, Ticket } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const session = await getCurrentSession();
  if (!session || session.user.banned) redirect("/login");
  if (!session.user.emailVerified) redirect("/login?verify=1");
  const [account, locale] = await Promise.all([
    authPrisma.user.findUnique({ where: { id: session.user.id }, select: { createdAt: true, emailVerified: true } }),
    resolveLocale(session.user.id),
  ]);
  const am = locale === "am";

  return <main className="mx-auto min-h-screen max-w-4xl px-4 py-6 sm:px-5 sm:py-8 md:py-12">
    <Link href="/menu" className="text-sm font-semibold text-[var(--forest)]">← {translate(locale, "menu")}</Link>
    <p className="mt-8 text-xs font-bold tracking-[.18em] text-[var(--forest)]">{translate(locale, "preferencesSecurity")}</p>
    <h1 className="serif mt-2 text-4xl text-[var(--deep)]">{translate(locale, "settings")}</h1>
    <section className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-[var(--line)] bg-white p-4 sm:p-6">
      <div><h2 className="serif text-2xl text-[var(--deep)]">{translate(locale, "language")}</h2><p className="mt-2 text-sm text-[var(--muted)]">{translate(locale, "languageChoiceSaved")}</p></div>
      <LanguageSelector locale={locale}/>
    </section>
    <section className="mt-5 rounded-3xl border border-[var(--line)] bg-white p-4 sm:p-6">
      <h2 className="serif text-2xl text-[var(--deep)]">{translate(locale, "account")}</h2>
      <p className="mt-2 text-sm text-[var(--muted)]">{translate(locale, "signedInAs")} {session.user.email} · {account?.emailVerified ? translate(locale, "emailVerified") : translate(locale, "emailUnverified")}</p>
      <p className="mt-1 text-xs text-[var(--muted)]">{translate(locale, "accountCreated")} {account?.createdAt.toLocaleDateString(am ? "am-ET" : "en", { dateStyle: "long" }) || (am ? "ቀን አይገኝም" : "date unavailable")}</p>
      <Link href="/profile" className="mt-4 inline-block text-sm font-semibold text-[var(--forest)]">{translate(locale, "editPersonalInformation")} →</Link>
    </section>
    <section className="mt-5 rounded-3xl border border-[var(--line)] bg-white p-4 sm:p-6">
      <h2 className="serif text-2xl text-[var(--deep)]">{translate(locale, "accountSecurity")}</h2>
      <p className="mt-2 text-sm text-[var(--muted)]">{translate(locale, "securityDescription")}</p>
      <PasswordForm/>
    </section>
    <section className="mt-5 rounded-3xl border border-[var(--line)] bg-white p-4 sm:p-6">
      <h2 className="serif text-2xl text-[var(--deep)]">{translate(locale, "notificationPrivacy")}</h2>
      <p className="mt-2 text-sm leading-6 text-[var(--muted)]">{translate(locale, "notificationPrivacyDescription")}</p>
      <p className="mt-2 text-xs leading-5 text-[var(--muted)]">{translate(locale, "privacyRetention")}</p>
    </section>
    <section className="mt-5 grid gap-3 sm:grid-cols-3">
      <Link href="/profile" className="flex min-h-14 items-center gap-3 rounded-2xl border border-[var(--line)] bg-white p-4 text-sm font-semibold text-[var(--deep)]"><UserRound size={18} className="text-[var(--forest)]"/>{translate(locale,"editPersonalInformation")}</Link>
      <Link href="/bookings" className="flex min-h-14 items-center gap-3 rounded-2xl border border-[var(--line)] bg-white p-4 text-sm font-semibold text-[var(--deep)]"><Ticket size={18} className="text-[var(--forest)]"/>{translate(locale,"bookings")}</Link>
      <Link href="/help" className="flex min-h-14 items-center gap-3 rounded-2xl border border-[var(--line)] bg-white p-4 text-sm font-semibold text-[var(--deep)]"><Headset size={18} className="text-[var(--forest)]"/>{am ? "የደንበኛ አገልግሎት" : "Customer service"}</Link>
    </section>
    <div className="mt-5"><SignOutButton/></div>
  </main>;
}
