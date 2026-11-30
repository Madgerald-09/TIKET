import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma, withDatabaseContext } from "@/lib/prisma";
import PaymentProofForm from "./payment-proof-form";

export const dynamic = "force-dynamic";

export default async function PaymentInstructionsPage({ params, searchParams }: { params: Promise<{ reference: string }>; searchParams: Promise<{ method?: string }> }) {
  const [{ reference }, query] = await Promise.all([params, searchParams]);
  const registration = await withDatabaseContext({ registrationReference: reference }, () => prisma.registration.findUnique({
    where: { reference },
    include: { event: { select: { name: true, startsAt: true, location: true } }, organization: { select: { name: true, phone: true, email: true } }, payments: { orderBy: { submittedAt: "desc" }, take: 1, select: { status: true } } },
  }));
  if (!registration) notFound();
  const methods = await withDatabaseContext({ registrationReference: reference }, () => prisma.paymentMethod.findMany({ where: { organizationId: registration.organizationId, active: true }, orderBy: { name: "asc" } }));
  const selected = methods.find(method=>method.id===query.method) || methods[0] || null;
  const canSubmit = registration.status === "AWAITING_PAYMENT" || registration.payments[0]?.status === "MORE_INFO_REQUESTED";

  return <main className="mx-auto min-h-screen max-w-3xl px-5 py-8"><Link href={`/registrations/${reference}`} className="text-sm font-semibold text-[var(--forest)]">← Registration status</Link><p className="mt-8 text-xs font-bold tracking-[.15em] text-[var(--forest)]">PAYMENT INSTRUCTIONS</p><h1 className="serif mt-2 text-3xl text-[var(--deep)]">Pay the event organizer</h1><div className="mt-4 rounded-xl border border-[var(--line)] bg-white p-5"><p className="font-semibold text-[var(--deep)]">{registration.event.name}</p><p className="mt-1 text-sm text-[var(--muted)]">Registration {registration.reference}</p><div className="mt-4 flex justify-between border-t border-[var(--line)] pt-3"><span className="text-sm text-[var(--muted)]">Amount due</span><b className="text-lg text-[var(--forest)]">ETB {Number(registration.expectedAmount).toLocaleString()}</b></div></div>
    {methods.length===0?<div className="mt-5 rounded-lg bg-[#fff4d7] p-4 text-sm leading-6 text-[#6c551b]">The organizer has not configured an active payment method yet. Contact {registration.organization.phone||registration.organization.email||registration.organization.name}.</div>:<><div className="mt-6 flex flex-wrap gap-2">{methods.map(method=><Link key={method.id} href={`/registrations/${reference}/payment?method=${method.id}`} className={`rounded-lg px-4 py-2.5 text-sm font-semibold ${selected?.id===method.id?"bg-[var(--deep)] text-white":"border border-[#d8ded8] bg-white text-[var(--deep)]"}`}>{method.name}</Link>)}</div>{selected&&<section className="mt-4 rounded-xl border border-[var(--line)] bg-white p-5"><h2 className="serif text-xl text-[var(--deep)]">{selected.name}</h2>{selected.accountHolder&&<Detail label="Account holder" value={selected.accountHolder} />}{selected.accountNumber&&<Detail label="Account number" value={selected.accountNumber} />}<p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-[#59645e]">{selected.instructions}</p>{selected.externalUrl&&<a href={selected.externalUrl} target="_blank" rel="noreferrer" className="mt-3 inline-block font-semibold text-[var(--forest)] underline">Open external payment page ↗</a>}<p className="mt-4 rounded-lg bg-[#f5f2e9] p-3 text-xs leading-5 text-[#5b6257]">Complete payment outside TIKÉT. Never share a PIN, password, or OTP. Opening an external payment link does not confirm that payment succeeded.</p></section>}</>}
    {canSubmit&&selected&&<section className="mt-7"><h2 className="serif text-2xl text-[var(--deep)]">Submit payment proof</h2><p className="mt-1 text-sm text-[var(--muted)]">The organizer checks your transfer independently. Uploaded screenshots are not automatic confirmation.</p><PaymentProofForm reference={reference} methodId={selected.id} expectedAmount={Number(registration.expectedAmount)} registeredPhone={registration.contactPhone}/></section>}
    {!canSubmit&&<div className="mt-6 rounded-lg bg-[#fff4d7] p-4 text-sm leading-6 text-[#6c551b]">Your latest proof is being reviewed. Check your registration status for updates.</div>}
  </main>;
}

function Detail({label,value}:{label:string;value:string}) {return <div className="mt-3"><p className="text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">{label}</p><p className="mt-1 font-mono text-sm text-[var(--deep)]">{value}</p></div>}
