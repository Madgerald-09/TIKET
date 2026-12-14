"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@/generated/prisma/client";
import { z } from "zod";
import { requireSystemAdministrator } from "@/lib/authorization";
import { prisma, withRlsTransaction } from "@/lib/prisma";
import { issueTicket } from "@/lib/tickets";
import { notifyRegistrationContact } from "@/lib/notifications";
import { PLATFORM_ORGANIZATION_ID } from "@/lib/platform";

const decisionSchema=z.object({paymentId:z.cuid(),decision:z.enum(["APPROVED","REJECTED","MORE_INFO_REQUESTED"]),note:z.string().trim().max(1000).optional()});

export async function decidePayment(formData:FormData){
  const parsed=decisionSchema.safeParse(Object.fromEntries(formData));
  if(!parsed.success)throw new Error("Invalid payment decision.");
  const {paymentId,decision,note}=parsed.data;
  if(decision==="REJECTED"&&!note)throw new Error("A rejection reason is required.");
  const payment=await prisma.payment.findUnique({where:{id:paymentId},select:{organizationId:true,registrationId:true}});
  if(!payment)throw new Error("Payment not found.");
  if(payment.organizationId!==PLATFORM_ORGANIZATION_ID)throw new Error("Payment not found.");
  const scope=await requireSystemAdministrator();

  await withRlsTransaction(async tx=>{
    await tx.$queryRaw`SELECT "id" FROM "Registration" WHERE "id" = ${payment.registrationId} FOR UPDATE`;
    const current=await tx.payment.findUnique({where:{id:paymentId},include:{registration:{include:{participants:true}}}});
    if(!current||current.status!=="PENDING")throw new Error("This payment is no longer awaiting review.");
    if(Number(current.amount)!==Number(current.registration.expectedAmount))throw new Error("Payment amount does not match the registration total.");
    if(decision==="MORE_INFO_REQUESTED"&&!note)throw new Error("Add a note describing the information required.");
    const nextRegistrationStatus=decision==="APPROVED"?"APPROVED":decision==="REJECTED"?"REJECTED":"PAYMENT_PENDING";
    await tx.payment.update({where:{id:paymentId},data:{status:decision,verifierId:scope.id,verificationNote:note||null,reviewedAt:new Date()}});
    await tx.paymentVerificationDecision.create({data:{paymentId,actorId:scope.id,decision,note:note||null}});
    await tx.registration.update({where:{id:current.registrationId},data:{status:nextRegistrationStatus,reservationExpiresAt:null}});
    if(decision==="APPROVED"){
      for(const participant of current.registration.participants){
        await issueTicket(tx,{organizationId:current.organizationId,eventId:current.registration.eventId,registrationId:current.registrationId,participantId:participant.id,ticketCategoryId:participant.ticketCategoryId});
      }
    }
    await tx.auditLog.create({data:{actorId:scope.id,organizationId:current.organizationId,action:`PAYMENT_${decision}`,targetType:"Payment",targetId:paymentId,metadata:{registrationId:current.registrationId,amount:Number(current.amount),note:note||null}}});
    const notificationType = decision === "APPROVED" ? "PAYMENT_APPROVED" : decision === "REJECTED" ? "PAYMENT_REJECTED" : "MORE_INFO";
    await notifyRegistrationContact(tx, current.organizationId, current.registrationId, current.registration.contactEmail, {
      type: notificationType,
      title: decision === "APPROVED" ? "Payment approved" : decision === "REJECTED" ? "Payment rejected" : "More payment information needed",
      body: decision === "APPROVED"
        ? "Your payment was approved and your tickets are ready."
        : decision === "REJECTED"
          ? `Your payment was rejected${note ? `: ${note}` : "."}`
          : `A TIKÉT administrator needs more information about your payment: ${note}`,
      href: `/registrations/${current.registration.reference}`,
      data: { reference: current.registration.reference, paymentId },
    });
    if (decision === "APPROVED") {
      await notifyRegistrationContact(tx, current.organizationId, current.registrationId, current.registration.contactEmail, {
        type: "TICKET",
        title: "Your tickets are ready",
        body: `Tickets for registration ${current.registration.reference} have been issued.`,
        href: `/registrations/${current.registration.reference}`,
        data: { reference: current.registration.reference },
      });
    }
  },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});
  revalidatePath(`/admin/payments`);
  revalidatePath(`/registrations`);
}
