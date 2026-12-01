import Link from "next/link";
import { redirect } from "next/navigation";
import { requireSystemAdministrator } from "@/lib/authorization";
import { prisma } from "@/lib/prisma";
import { reviewOrganization } from "./actions";

export const dynamic = "force-dynamic";

export default async function OrganizationReviewPage({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const { notice } = await searchParams;
  try {
    await requireSystemAdministrator();
  } catch {
    redirect("/dashboard");
  }

  const [requests, waitingForApplicant] = await Promise.all([
    prisma.organizationVerification.findMany({
      where: { status: "PENDING" },
      include: { organization: { select: { id: true, name: true, slug: true, description: true, email: true, phone: true, address: true } } },
      orderBy: { submittedAt: "asc" },
    }),
    prisma.organizationVerification.findMany({
      where: { status: "MORE_INFO_REQUESTED" },
      include: { organization: { select: { id: true, name: true, slug: true, email: true, phone: true, address: true } } },
      orderBy: { submittedAt: "asc" },
    }),
  ]);

  return (
    <main className="mx-auto min-h-screen max-w-6xl px-5 py-10">
      <header className="flex items-center justify-between">
        <Link href="/dashboard" className="font-bold text-[var(--deep)]">TIKÉT · Platform administration</Link>
        <span className="rounded-full bg-[#fff4d7] px-3 py-1 text-xs font-bold text-[#866314]">SUPER ADMIN</span>
      </header>
      <p className="mt-12 text-xs font-bold tracking-[.18em] text-[var(--forest)]">TRUST AND SAFETY</p>
      <h1 className="serif mt-2 text-4xl text-[var(--deep)]">Organization verification</h1>
      <p className="mt-2 text-[var(--muted)]">Review submissions before organizations can publish public events.</p>
      {notice === "reviewed" && <p role="status" className="mt-5 rounded-lg bg-[#e6f3e8] p-3 text-sm text-[#287044]">Review saved. The applicant’s dashboard now reflects your decision.</p>}
      {notice === "already-reviewed" && <p role="status" className="mt-5 rounded-lg bg-[#fff4d7] p-3 text-sm text-[#866314]">This request changed before your decision was saved. The list has been refreshed.</p>}

      <section className="mt-8" aria-labelledby="pending-organizations">
        <h2 id="pending-organizations" className="serif text-2xl text-[var(--deep)]">Awaiting your review</h2>
        <div className="mt-4 space-y-4">
          {requests.map(request => (
            <article key={request.id} className="rounded-xl border border-[var(--line)] bg-white p-5 md:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="serif text-2xl text-[var(--deep)]">{request.organization.name}</h3>
                  <p className="mt-1 text-xs text-[var(--muted)]">Submitted {request.submittedAt.toLocaleString()} · {request.organization.slug}</p>
                </div>
                <span className="rounded-full bg-[#fff4d7] px-2.5 py-1 text-[10px] font-bold text-[#866314]">
                  {request.reviewNote ? "APPLICANT RESPONDED" : "PENDING REVIEW"}
                </span>
              </div>
              {request.reviewNote && (
                <p className="mt-4 rounded-lg bg-[#f5f2e9] p-3 text-sm leading-6 text-[#5b6257]">
                  Previous information requested: {request.reviewNote}
                </p>
              )}
              <p className="mt-4 max-w-3xl whitespace-pre-wrap text-sm leading-6 text-[#5d685f]">{request.organization.description || "No description provided."}</p>
              <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
                <div><dt className="text-xs text-[var(--muted)]">Contact email</dt><dd className="mt-1 break-words">{request.organization.email || "Not provided"}</dd></div>
                <div><dt className="text-xs text-[var(--muted)]">Phone</dt><dd className="mt-1">{request.organization.phone || "Not provided"}</dd></div>
                <div><dt className="text-xs text-[var(--muted)]">Address</dt><dd className="mt-1">{request.organization.address || "Not provided"}</dd></div>
              </dl>
              <div className="mt-5 grid gap-3 border-t border-[var(--line)] pt-4 lg:grid-cols-[1fr_1fr_auto]">
                <form action={reviewOrganization} className="grid gap-2 sm:flex">
                  <input type="hidden" name="organizationId" value={request.organization.id} />
                  <input type="hidden" name="verificationId" value={request.id} />
                  <input type="hidden" name="submittedAt" value={request.submittedAt.toISOString()} />
                  <input type="hidden" name="decision" value="MORE_INFO_REQUESTED" />
                  <input name="reason" required maxLength={1000} placeholder="What should the applicant provide?" className="min-w-0 flex-1 rounded-lg border border-[#dce2dc] px-3 py-2 text-sm" />
                  <button className="rounded-lg border border-[#d8ded8] px-3 py-2 text-sm font-semibold text-[var(--deep)]">Request info</button>
                </form>
                <form action={reviewOrganization} className="grid gap-2 sm:flex">
                  <input type="hidden" name="organizationId" value={request.organization.id} />
                  <input type="hidden" name="verificationId" value={request.id} />
                  <input type="hidden" name="submittedAt" value={request.submittedAt.toISOString()} />
                  <input type="hidden" name="decision" value="REJECTED" />
                  <input name="reason" required maxLength={1000} placeholder="Reason for rejection" className="min-w-0 flex-1 rounded-lg border border-[#dce2dc] px-3 py-2 text-sm" />
                  <button className="rounded-lg border border-[#e7c8c5] px-3 py-2 text-sm font-semibold text-[#a64239]">Reject</button>
                </form>
                <form action={reviewOrganization}>
                  <input type="hidden" name="organizationId" value={request.organization.id} />
                  <input type="hidden" name="verificationId" value={request.id} />
                  <input type="hidden" name="submittedAt" value={request.submittedAt.toISOString()} />
                  <input type="hidden" name="decision" value="APPROVED" />
                  <button className="w-full rounded-lg bg-[var(--forest)] px-4 py-2 text-sm font-semibold text-white">Approve</button>
                </form>
              </div>
            </article>
          ))}
          {!requests.length && <div className="rounded-xl border border-dashed border-[#cfd8d0] bg-white p-8 text-center text-sm text-[var(--muted)]">No organizations are waiting for your review.</div>}
        </div>
      </section>

      <section className="mt-10" aria-labelledby="waiting-applicant">
        <h2 id="waiting-applicant" className="serif text-2xl text-[var(--deep)]">Waiting for applicant response</h2>
        <p className="mt-1 text-sm text-[var(--muted)]">These applications return to your review queue when the applicant submits the requested details.</p>
        <div className="mt-4 space-y-3">
          {waitingForApplicant.map(request => (
            <article key={request.id} className="rounded-xl border border-[#eadba6] bg-[#fffdf6] p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="serif text-xl text-[var(--deep)]">{request.organization.name}</h3>
                  <p className="mt-1 text-xs text-[var(--muted)]">Requested {request.reviewedAt?.toLocaleString() || request.submittedAt.toLocaleString()} · {request.organization.slug}</p>
                </div>
                <span className="rounded-full bg-[#fff4d7] px-2.5 py-1 text-[10px] font-bold text-[#866314]">ACTION REQUIRED FROM APPLICANT</span>
              </div>
              <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-[#5b6257]">{request.reviewNote}</p>
              <p className="mt-3 text-xs text-[var(--muted)]">
                Contact: {request.organization.email || "Email not provided"} · {request.organization.phone || "Phone not provided"} · {request.organization.address || "Address not provided"}
              </p>
            </article>
          ))}
          {!waitingForApplicant.length && <div className="rounded-xl border border-dashed border-[#cfd8d0] bg-white p-8 text-center text-sm text-[var(--muted)]">No applicants are currently being asked for more information.</div>}
        </div>
      </section>
    </main>
  );
}
