import type { Metadata } from "next";
import { resolveLocale } from "@/lib/locale";
import GlobalNavigation from "./global-navigation";
import GlobalFooter from "./global-footer";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "TIKÉT — Discover events across Ethiopia", template: "%s | TIKÉT" },
  description: "Discover meaningful events and gatherings across Ethiopia. Compare ticket options, reserve your place, and receive your ticket securely.",
  icons: { icon: "/church-logo.png", apple: "/church-logo.png" },
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const locale = await resolveLocale();
  return <html lang={locale}><body>
    <a href="#main-content" className="skip-link">Skip to main content</a>
    <GlobalNavigation locale={locale}/>
    <div id="main-content">{children}</div>
    <GlobalFooter locale={locale}/>
  </body></html>;
}
