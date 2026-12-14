import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/authorization";
import { prisma } from "@/lib/prisma";
import { markAllNotificationsRead, markNotificationRead, openNotification } from "./actions";
import { getRequestLocale } from "@/lib/locale";
import { translate } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export default async function NotificationsPage({searchParams}:{searchParams:Promise<{filter?:string}>}) {
  const session = await getCurrentSession();
  if (!session || session.user.banned) redirect("/login");
  if (!session.user.emailVerified) redirect("/login?verify=1");
  const locale = await getRequestLocale();

  const {filter: activeFilter="all"} = await searchParams;
  const [notifications, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where: { userId: session.user.id, ...(activeFilter==="unread"?{readAt:null}:{}) },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: { id: true, type: true, title: true, body: true, data: true, readAt: true, createdAt: true },
    }),
    prisma.notification.count({ where: { userId: session.user.id, readAt: null } }),
  ]);

  return (
    <main className="mx-auto min-h-screen max-w-3xl px-4 py-8 sm:px-5 sm:py-10">
      <header className="flex items-center justify-between gap-4">
        <div>
          <Link href="/dashboard" className="text-sm font-semibold text-[var(--forest)] hover:underline">← {translate(locale, "home")}</Link>
          <h1 className="serif mt-3 text-3xl text-[var(--deep)]">{translate(locale, "notifications")}</h1>
          <p className="mt-1 text-sm text-[var(--muted)]">
            {unreadCount ? `${unreadCount} ${translate(locale, "unread")}` : translate(locale, "caughtUp")}
          </p>
        </div>
        {unreadCount > 0 && (
          <form action={markAllNotificationsRead}>
            <button className="rounded-lg border border-[#d8ded8] px-3 py-2 text-sm font-semibold text-[var(--deep)]">
              {translate(locale, "markAllRead")}
            </button>
          </form>
        )}
      </header>

      <nav className="mt-5 flex gap-2" aria-label={translate(locale, "notifications")}>
        {[ ["all",translate(locale, "allNotifications")], ["unread",translate(locale, "unread")] ].map(([value,label])=><Link key={value} href={`/notifications?filter=${value}`} aria-current={activeFilter===value?"page":undefined} className={`rounded-full px-4 py-2 text-sm font-semibold ${activeFilter===value?"bg-[var(--deep)] text-white":"border border-[var(--line)] bg-white text-[var(--deep)]"}`}>{label}</Link>)}
      </nav>

      <section className="mt-6 space-y-3" aria-label="Your notifications">
        {notifications.length ? notifications.map(notification => (
          <article
            key={notification.id}
            className={`rounded-xl border p-4 ${notification.readAt ? "border-[var(--line)] bg-white" : "border-[#eadba6] bg-[#fff9e7]"}`}
          >
            <div className="flex items-start gap-3">
              <span className={`mt-1.5 size-2 shrink-0 rounded-full ${notification.readAt ? "bg-transparent" : "bg-[var(--forest)]"}`} aria-label={notification.readAt ? translate(locale, "read") : translate(locale, "unread")} />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold tracking-wide text-[var(--forest)]">{notification.type.replaceAll("_", " ")}</p>
                <h2 className="mt-1 font-semibold text-[var(--deep)]">{notification.title}</h2>
                <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-[var(--muted)]">{notification.body}</p>
                <p className="mt-2 text-xs text-[#7b837c]">{notification.createdAt.toLocaleString()}</p>
                <div className="mt-3 flex flex-wrap gap-3">
                  <form action={openNotification}>
                    <input type="hidden" name="notificationId" value={notification.id} />
                    <button className="text-sm font-semibold text-[var(--forest)] hover:underline">{translate(locale, "viewDetails")} →</button>
                  </form>
                  {!notification.readAt && (
                    <form action={markNotificationRead}>
                      <input type="hidden" name="notificationId" value={notification.id} />
                      <button className="text-sm font-medium text-[var(--muted)] hover:underline">{translate(locale, "markRead")}</button>
                    </form>
                  )}
                </div>
              </div>
            </div>
          </article>
        )) : (
          <div className="rounded-xl border border-dashed border-[#cfd8d0] bg-white p-8 text-center text-sm text-[var(--muted)]">
            {translate(locale, "noNotifications")}
          </div>
        )}
      </section>
    </main>
  );
}
