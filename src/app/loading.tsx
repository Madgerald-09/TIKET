import Image from "next/image";

export default function Loading() {
  return (
    <main className="route-loading" role="status" aria-live="polite" aria-label="Loading TIKÉT">
      <div className="route-loading-brand">
        <span className="route-loading-mark">
          <Image src="/church-logo.png" alt="" width={64} height={64} priority unoptimized />
        </span>
        <p className="route-loading-name" lang="am">
          የደብረ ምጥማቅ ቅዱስ ፊልጶስ<br />
          ካትድራል ክብረ ሃይማኖት<br />
          ሰንበት ትምህርት ቤት
        </p>
        <span className="sr-only">Loading page…</span>
      </div>
    </main>
  );
}
