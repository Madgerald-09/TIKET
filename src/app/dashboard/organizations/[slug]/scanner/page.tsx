import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireOrganizationRole } from "@/lib/authorization";
import { prisma } from "@/lib/prisma";
import TicketScanner from "./ticket-scanner";

export const dynamic = "force-dynamic";

export default async function ScannerPage({params}:{params:Promise<{slug:string}>}){
  const {slug}=await params;
  const organization=await prisma.organization.findUnique({where:{slug},select:{id:true,name:true}});
  if(!organization)notFound();
  try{await requireOrganizationRole(organization.id,["ENTRANCE_STAFF","CHURCH_ADMIN"])}catch{redirect("/dashboard")}
  const events=await prisma.event.findMany({where:{organizationId:organization.id,status:"PUBLISHED"},select:{id:true,name:true,startsAt:true},orderBy:{startsAt:"desc"}});
  return <main className="mx-auto min-h-screen max-w-4xl px-5 py-8"><Link href="/dashboard" className="text-sm font-semibold text-[var(--forest)]">← Dashboard</Link><p className="mt-8 text-xs font-bold tracking-[.16em] text-[var(--forest)]">ENTRANCE STAFF · {organization.name}</p><h1 className="serif mt-2 text-4xl text-[var(--deep)]">Ticket scanner</h1><p className="mt-2 text-sm text-[var(--muted)]">Camera scans are validated on the server and recorded once per ticket.</p>{events.length?<TicketScanner events={events}/>:<div className="mt-6 rounded-xl border border-dashed border-[#cfd8d0] bg-white p-8 text-sm text-[var(--muted)]">No published events are ready for check-in.</div>}</main>
}
