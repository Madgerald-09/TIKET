import { NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/authorization";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getCurrentSession();
  if (!session || session.user.banned || !session.user.emailVerified) return NextResponse.json({ count: 0 }, { status: 401, headers: { "Cache-Control": "private, no-store" } });
  const count = await prisma.notification.count({ where: { userId: session.user.id, readAt: null } });
  return NextResponse.json({ count }, { headers: { "Cache-Control": "private, no-store" } });
}
