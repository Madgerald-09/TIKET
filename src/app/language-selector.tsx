"use client";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { setPreferredLanguage } from "./locale-actions";
import type { Locale } from "@/lib/i18n";

export default function LanguageSelector({ locale, compact = false }: { locale: Locale; compact?: boolean }) {
  const router = useRouter(); const [pending, startTransition] = useTransition();
  return <label className={`inline-flex items-center gap-2 ${compact ? "text-xs" : "text-sm"}`}><span className="sr-only">Language / ቋንቋ</span><select aria-label="Language / ቋንቋ" disabled={pending} value={locale} onChange={event => startTransition(async () => { await setPreferredLanguage(event.target.value); router.refresh(); })} className="rounded-lg border border-[var(--line)] bg-white px-2 py-2 font-semibold text-[var(--deep)]"><option value="am">አማርኛ</option><option value="en">English</option></select></label>;
}
