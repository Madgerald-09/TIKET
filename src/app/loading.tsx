import Image from "next/image";

export default function Loading() {
  return (
    <main className="route-loading" role="status" aria-live="polite" aria-label="Loading page">
      <Image className="route-loading-image" src="/loading-pattern.svg" alt="" width={769} height={402} priority unoptimized />
      <span className="sr-only">Loading page…</span>
    </main>
  );
}
