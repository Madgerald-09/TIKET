import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/authorization";
import { prisma } from "@/lib/prisma";
import SignOutButton from "@/app/dashboard/sign-out-button";
export const dynamic="force-dynamic";
export default async function MenuPage(){const session=await getCurrentSession();if(!session||session.user.banned)redirect("/login");const unread=await prisma.notification.count({where:{userId:session.user.id,readAt:null}});const links=[["Profile", "/dashboard"],["My bookings","/dashboard#booking-lookup"],["Saved activities","/events"],[`Notifications${unread?` (${unread})`:""}`,"/notifications"],["Help & support","/contact"],["Settings","/dashboard"]];return <main className="mx-auto min-h-screen max-w-2xl px-5 py-8"><Link href="/dashboard" className="text-sm font-semibold text-[var(--forest)]">← Home</Link><h1 className="serif mt-8 text-4xl text-[var(--deep)]">Menu</h1><p className="mt-2 text-[var(--muted)]">{session.user.name} · Personal account</p><nav className="mt-6 divide-y divide-[var(--line)] rounded-2xl border border-[var(--line)] bg-white px-5">{links.map(([name,href])=><Link key={name} href={href} className="flex min-h-14 items-center justify-between text-sm font-semibold text-[var(--deep)]">{name}<span aria-hidden="true">→</span></Link>)}</nav><div className="mt-5"><SignOutButton/></div></main>}
