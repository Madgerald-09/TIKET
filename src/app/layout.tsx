import type { Metadata } from "next";
import { getCurrentSession } from "@/lib/authorization";
import { prisma } from "@/lib/prisma";
import GlobalNavigation from "./global-navigation";
import "./globals.css";

export const metadata: Metadata = {
  title: "የደብረ ምጥማቅ ቅዱስ ፊልጶስ ካትድራል ክብረ ሃይማኖት ሰንበት ትምህርት ቤት",
  description: "የደብረ ምጥማቅ ቅዱስ ፊልጶስ ካትድራል ክብረ ሃይማኖት ሰንበት ትምህርት ቤት",
  icons: { icon: "/church-logo.png", apple: "/church-logo.png" },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body><div className="pb-24 md:pb-0">{children}</div><GlobalNavigationSlot/></body></html>;
}

async function GlobalNavigationSlot(){const session=await getCurrentSession();const unreadCount=session&&!session.user.banned?await prisma.notification.count({where:{userId:session.user.id,readAt:null}}):0;return <GlobalNavigation unreadCount={unreadCount}/>}
