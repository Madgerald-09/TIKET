"use client";

import Link from "next/link";

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <html lang="en"><body style={{ margin: 0, minHeight: "100vh", display: "grid", placeItems: "center", background: "#fbfaf7", color: "#242b27", fontFamily: "Arial, sans-serif" }}>
    <main style={{ width: "min(100% - 32px, 520px)", padding: "36px 28px", border: "1px solid #e6e8e2", borderRadius: 24, background: "white", textAlign: "center", boxShadow: "0 12px 32px #073d3614" }}>
      <p style={{ color: "#176b45", fontSize: 12, fontWeight: 700, letterSpacing: ".18em" }}>TIKÉT</p>
      <h1 style={{ color: "#073d36", fontFamily: "Georgia, serif", fontSize: 30 }}>We couldn’t load this page</h1>
      <p style={{ color: "#737d75", fontSize: 14, lineHeight: 1.7 }}>Try again. If the problem continues, return home and open the page again.</p>
      <button onClick={() => reset()} style={{ minHeight: 44, marginTop: 12, border: 0, borderRadius: 10, padding: "0 20px", background: "#176b45", color: "white", fontSize: 14, fontWeight: 700, cursor: "pointer" }}>Try again</button>
      <p><Link href="/" style={{ color: "#073d36", fontSize: 14, fontWeight: 600 }}>Return to TIKÉT home</Link></p>
    </main>
  </body></html>;
}
