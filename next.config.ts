import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  serverExternalPackages: ["@pdf-lib/fontkit", "exceljs"],
  images: {
    minimumCacheTTL: 86400,
    localPatterns: [
      { pathname: "/api/events/*/assets/poster" },
      { pathname: "/church-logo.png" },
    ],
  },
  experimental: {
    serverActions: { bodySizeLimit: "16mb" },
    // The managed build runner does not capture stdout from child tsc processes;
    // use the compiler API directly so production builds can type-check normally.
    useTypeScriptCli: false,
  },
  async headers() {
    const securityHeaders = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
      { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
      { key: "Content-Security-Policy", value: "base-uri 'self'; object-src 'none'; frame-ancestors 'none'" },
      ...(process.env.NODE_ENV === "production" ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }] : []),
    ];
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
