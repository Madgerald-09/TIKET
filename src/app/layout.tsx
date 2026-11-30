import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "TIKÉT — Your Journey. Your Event. Your Ticket.",
  description: "Discover church trips, spiritual gatherings, conferences, and meaningful events across Ethiopia.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
