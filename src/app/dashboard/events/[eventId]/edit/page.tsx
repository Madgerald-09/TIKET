import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireOrganizationRole } from "@/lib/authorization";
import { prisma } from "@/lib/prisma";
import EventForm from "../../new/form";

export const dynamic="force-dynamic";

function localDate(value:Date|null){if(!value)return "";const adjusted=new Date(value.getTime()-value.getTimezoneOffset()*60000);return adjusted.toISOString().slice(0,16)}

export default async function EditEventPage({params}:{params:Promise<{eventId:string}>}){
  const {eventId}=await params;
  const event=await prisma.event.findUnique({where:{id:eventId},include:{category:{select:{name:true}},organization:{select:{id:true,name:true,slug:true}},ticketCategories:{where:{active:true},orderBy:{price:"asc"}},approvals:{where:{status:"REJECTED"},orderBy:{reviewedAt:"desc"},take:1,select:{reason:true}}}});
  if(!event)notFound();
  try{await requireOrganizationRole(event.organizationId,["CHURCH_ADMIN"])}catch{redirect("/dashboard")}
  if(event.status==="PENDING_APPROVAL")redirect(`/dashboard/organizations/${event.organization.slug}`);
  return <main className="mx-auto min-h-screen max-w-3xl px-5 py-8"><Link href={`/dashboard/organizations/${event.organization.slug}`} className="text-sm font-semibold text-[var(--forest)]">← {event.organization.name}</Link><p className="mt-8 text-xs font-bold tracking-[.16em] text-[var(--forest)]">EVENT REVIEW</p><h1 className="serif mt-2 text-4xl text-[var(--deep)]">Edit event</h1><p className="mt-2 text-sm text-[var(--muted)]">Changes to a published event are reviewed before they replace its public details.</p>{event.approvals[0]?.reason&&<div className="mt-4 rounded-lg bg-[#fbe8e5] p-4 text-sm text-[#8b3f38]"><b>Previous review note</b><p className="mt-1">{event.approvals[0].reason}</p></div>}<EventForm organizations={[event.organization]} directUploads={process.env.STORAGE_DRIVER === "r2"} initial={{eventId:event.id,organizationId:event.organizationId,name:event.name,description:event.description,category:event.category.name,startsAt:localDate(event.startsAt),endsAt:localDate(event.endsAt),registrationDeadline:localDate(event.registrationDeadline),location:event.location,contactInfo:event.contactInfo||"",terms:event.terms||"",ticketTypes:event.ticketCategories.map(ticket=>({name:ticket.name,description:ticket.description,price:Number(ticket.price),capacity:ticket.capacity})),posterKey:event.posterKey,posterContentType:event.posterContentType,posterUrl:event.posterKey?`/api/events/${event.slug}/assets/poster`:null,posterFileName:null,termsFileKey:event.termsFileKey,termsFileUrl:event.termsFileKey?`/api/events/${event.slug}/assets/terms`:null,termsFileName:event.termsFileName}}/></main>;
}
