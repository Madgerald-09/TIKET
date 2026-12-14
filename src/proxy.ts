import { NextResponse, type NextRequest } from "next/server";

const retiredPrefixes = [
  "/organizations",
  "/api/organizations",
  "/dashboard/organizations",
  "/dashboard/events",
  "/admin/organizations",
  "/admin/administrators",
  "/admin/analytics",
];

export function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  if (retiredPrefixes.some(prefix => pathname === prefix || pathname.startsWith(`${prefix}/`))) {
    return new NextResponse("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/organizations", "/organizations/:path*", "/api/organizations", "/api/organizations/:path*", "/dashboard/organizations", "/dashboard/organizations/:path*", "/dashboard/events", "/dashboard/events/:path*", "/admin/organizations", "/admin/organizations/:path*", "/admin/administrators", "/admin/administrators/:path*", "/admin/analytics", "/admin/analytics/:path*"],
};
