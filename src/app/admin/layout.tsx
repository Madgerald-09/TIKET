import type { Metadata } from "next";
import AdminNavigation from "./navigation";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className="-mb-24 min-h-screen bg-[#f7f8f5] md:mb-0">
      <AdminNavigation>{children}</AdminNavigation>
    </div>
  );
}
