import { redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/authorization";
import { prisma } from "@/lib/prisma";
import RegisterForm from "./register-form";

export const dynamic = "force-dynamic";

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ newOrganization?: string }> }) {
  const { newOrganization } = await searchParams;
  const session = await getCurrentSession();
  if (session && !session.user.banned && !session.user.emailVerified) redirect("/login?verify=1");

  if (session && !session.user.banned && newOrganization !== "1") {
    const pendingApplication = await prisma.organizationMember.findFirst({
      where: {
        userId: session.user.id,
        role: "CHURCH_ADMIN",
        status: "ACTIVE",
        organization: { status: "PENDING_VERIFICATION" },
      },
      select: { id: true },
    });
    if (pendingApplication) redirect("/dashboard");
  }

  return <RegisterForm />;
}
