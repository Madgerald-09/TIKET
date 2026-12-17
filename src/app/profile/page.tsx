import Link from "next/link";
import Image from "next/image";
import { redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/authorization";
import { prisma } from "@/lib/prisma";
import { updateProfile } from "./actions";
import { CalendarCheck, CalendarClock, Heart, Ticket, Headset, ArrowRight } from "lucide-react";
import { getRequestLocale } from "@/lib/locale";
import { translate } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export default async function ProfilePage({ searchParams }: { searchParams: Promise<{ updated?: string; error?: string }> }) {
  const session = await getCurrentSession();
  if (!session || session.user.banned) redirect("/login");
  if (!session.user.emailVerified) redirect("/login?verify=1");
  const locale = await getRequestLocale();
  const now = new Date();
  const [stats, upcoming, completed, saved, query] = await Promise.all([
    prisma.registration.groupBy({ by: ["status"], where: { userId: session.user.id }, _count: { _all: true } }),
    prisma.registration.count({ where: { userId: session.user.id, event: { startsAt: { gte: now } }, status: { in: ["APPROVED", "PAYMENT_PENDING", "AWAITING_PAYMENT"] } } }),
    prisma.registration.count({ where: { userId: session.user.id, event: { startsAt: { lt: now } }, status: "APPROVED" } }),
    prisma.savedActivity.count({ where: { userId: session.user.id } }),
    searchParams,
  ]);
  const total = stats.reduce((number, stat) => number + stat._count._all, 0);
  const initials = session.user.name.split(/\s+/).slice(0, 2).map(part => part[0]?.toUpperCase()).join("");
  const uploadedPhoto = session.user.image?.startsWith("profile-photos/") ?? false;
  const am = locale === "am";

  return <main className="mx-auto min-h-screen max-w-4xl px-4 py-6 sm:px-5 sm:py-8 md:py-12">
    <Link href="/menu" className="text-sm font-semibold text-[var(--forest)]">← {translate(locale, "menu")}</Link>
    <p className="mt-8 text-xs font-bold tracking-[.18em] text-[var(--forest)]">{am ? "የእርስዎ መለያ" : "YOUR ACCOUNT"}</p>
    <h1 className="serif mt-2 text-4xl text-[var(--deep)]">{translate(locale, "profile")}</h1>
    <section className="mt-6 flex min-w-0 items-center gap-4 rounded-3xl bg-[var(--deep)] p-4 text-white sm:p-6">
      <span className="relative grid size-16 shrink-0 place-items-center overflow-hidden rounded-full bg-[var(--gold)] text-xl font-bold text-[var(--deep)]">{uploadedPhoto ? <Image src="/api/profile-photo" alt={`${session.user.name} profile photo`} fill unoptimized sizes="64px" className="object-cover" /> : initials}</span>
      <div className="min-w-0"><h2 className="serif text-2xl">{session.user.name}</h2><p className="mt-1 truncate text-sm text-[#d5e2dc]">{session.user.email}</p><span className="mt-2 inline-block rounded-full bg-white/10 px-3 py-1 text-xs">{translate(locale, "personalAccount")}</span></div>
    </section>
    {query.updated && <p role="status" className="mt-4 rounded-xl bg-[#e5f3e9] p-3 text-sm text-[#287044]">{translate(locale, "profileUpdated")}</p>}
    {query.error && <p role="alert" className="mt-4 rounded-xl bg-[#fbe8e5] p-3 text-sm text-[#a64239]">{query.error === "photo" ? (am ? "የJPG፣ PNG ወይም WebP ፎቶ እስከ 5MB ይምረጡ።" : "Choose a valid JPG, PNG, or WebP photo under 5 MB.") : (am ? "የ2 እስከ 120 ፊደላት ስም ያስገቡ እና ስልክዎን ያረጋግጡ።" : "Enter a name between 2 and 120 characters and check your phone number.")}</p>}
    <section className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
      {[
        [Ticket, translate(locale, "totalBookings"), total],
        [CalendarClock, translate(locale, "upcoming"), upcoming],
        [CalendarCheck, translate(locale, "completed"), completed],
        [Heart, translate(locale, "saved"), saved],
      ].map(([Icon, label, value]) => {
        const I = Icon as typeof Ticket;
        return <div key={String(label)} className="rounded-2xl border border-[var(--line)] bg-white p-4"><I size={18} className="text-[var(--forest)]"/><p className="mt-3 text-xs text-[var(--muted)]">{String(label)}</p><b className="mt-1 block text-2xl text-[var(--deep)]">{Number(value)}</b></div>;
      })}
    </section>
    <section className="mt-5 grid gap-3 sm:grid-cols-2">
      <Link href="/bookings" className="flex min-h-16 items-center gap-3 rounded-2xl border border-[var(--line)] bg-white p-4 text-sm font-semibold text-[var(--deep)]"><Ticket className="text-[var(--forest)]" size={19}/><span className="flex-1">{am ? "ቦታ ማስያዣዎቼ" : "My bookings"}</span><ArrowRight size={17}/></Link>
      <Link href="/help" className="flex min-h-16 items-center gap-3 rounded-2xl border border-[var(--line)] bg-white p-4 text-sm font-semibold text-[var(--deep)]"><Headset className="text-[var(--forest)]" size={19}/><span className="flex-1">{am ? "የደንበኛ አገልግሎት" : "Customer service"}</span><ArrowRight size={17}/></Link>
    </section>
    <form action={updateProfile} className="mt-5 rounded-3xl border border-[var(--line)] bg-white p-4 sm:p-6">
      <h2 className="serif text-2xl text-[var(--deep)]">{translate(locale, "personalInfo")}</h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-semibold text-[var(--deep)]">{translate(locale, "fullNameLabel")}<input name="name" required minLength={2} maxLength={120} defaultValue={session.user.name} className="mt-1.5 h-11 w-full rounded-xl border border-[var(--line)] px-3 font-normal"/></label>
        <label className="text-sm font-semibold text-[var(--deep)]">{translate(locale, "phone")}<input name="phone" type="tel" maxLength={32} defaultValue={session.user.phone || ""} placeholder={translate(locale, "phone")} className="mt-1.5 h-11 w-full rounded-xl border border-[var(--line)] px-3 font-normal"/></label>
        <label className="text-sm font-semibold text-[var(--deep)] sm:col-span-2">{am ? "የመገለጫ ፎቶ" : "Profile photo"}<input name="photo" type="file" accept="image/jpeg,image/png,image/webp" className="mt-1.5 block min-h-12 w-full rounded-xl border border-[var(--line)] bg-white px-3 py-2 text-sm font-normal file:mr-3 file:rounded-lg file:border-0 file:bg-[#edf5ef] file:px-3 file:py-2 file:font-semibold file:text-[var(--deep)]"/><span className="mt-1 block text-xs font-normal text-[var(--muted)]">{am ? "JPG፣ PNG ወይም WebP፤ ከ5MB ያነሰ።" : "JPG, PNG, or WebP. Maximum 5 MB."}</span></label>
        {uploadedPhoto && <label className="flex items-center gap-2 text-sm text-[var(--muted)] sm:col-span-2"><input type="checkbox" name="removePhoto" value="true" className="size-4 accent-[var(--forest)]"/>{am ? "የአሁኑን ፎቶ አስወግድ" : "Remove my current profile photo"}</label>}
        <label className="text-sm font-semibold text-[var(--deep)] sm:col-span-2">{translate(locale, "emailAddress")}<div className="mt-1.5 flex h-11 items-center rounded-xl border border-[var(--line)] bg-[#f7f8f5] px-3 font-normal text-[var(--muted)]">{session.user.email}<span className="ml-auto text-xs text-[#287044]">{translate(locale, "emailVerified")}</span></div></label>
      </div>
      <button className="mt-5 min-h-11 w-full rounded-xl bg-[var(--forest)] px-5 py-3 text-sm font-semibold text-white sm:w-auto">{translate(locale, "saveProfile")}</button>
    </form>
  </main>;
}
