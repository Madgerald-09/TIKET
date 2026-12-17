import type { Metadata } from "next";
import { resolveLocale } from "@/lib/locale";
import GlobalNavigation from "./global-navigation";
import "./globals.css";

export const metadata: Metadata = {
  title: "የደብረ ምጥማቅ ቅዱስ ፊልጶስ ካትድራል ክብረ ሃይማኖት ሰንበት ትምህርት ቤት",
  description: "የደብረ ምጥማቅ ቅዱስ ፊልጶስ ካትድራል ክብረ ሃይማኖት ሰንበት ትምህርት ቤት",
  icons: { icon: "/church-logo.png", apple: "/church-logo.png" },
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const locale = await resolveLocale();
  return <html lang={locale}><body>
    <a href="#main-content" className="skip-link">Skip to main content</a>
    <div id="main-content">{children}</div>
    <GlobalNavigation unreadCount={0} locale={locale}/>
  </body></html>;
}
