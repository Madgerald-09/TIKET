import type { Metadata } from "next";
import { getCurrentSession } from "@/lib/authorization";
import { prisma } from "@/lib/prisma";
import { resolveLocale } from "@/lib/locale";
import GlobalNavigation from "./global-navigation";
import "./globals.css";

export const metadata: Metadata = {
  title: "የደብረ ምጥማቅ ቅዱስ ፊልጶስ ካትድራል ክብረ ሃይማኖት ሰንበት ትምህርት ቤት",
  description: "የደብረ ምጥማቅ ቅዱስ ፊልጶስ ካትድራል ክብረ ሃይማኖት ሰንበት ትምህርት ቤት",
  icons: { icon: "/church-logo.png", apple: "/church-logo.png" },
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const session = await getCurrentSession();
  const locale = await resolveLocale(session?.user.id);
  return <html lang={locale}><body><div className="pb-24 md:pb-0">{children}</div><GlobalNavigationSlot sessionUserId={session?.user.id}/></body></html>;
}

async function GlobalNavigationSlot({sessionUserId}:{sessionUserId?:string}){const locale=await resolveLocale(sessionUserId);const unreadCount=sessionUserId?await prisma.notification.count({where:{userId:sessionUserId,readAt:null}}):0;return <GlobalNavigation unreadCount={unreadCount} locale={locale}/>}
