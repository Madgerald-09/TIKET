"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireSystemAdministrator } from "@/lib/authorization";
import { withRlsTransaction } from "@/lib/prisma";
export async function respondToSupportRequest(formData:FormData){let actor;try{actor=await requireSystemAdministrator()}catch{redirect("/dashboard")}const input=z.object({requestId:z.cuid(),status:z.enum(["IN_PROGRESS","RESOLVED"]),reply:z.string().trim().min(3).max(4000)}).parse(Object.fromEntries(formData));await withRlsTransaction(async tx=>{const request=await tx.supportRequest.findUnique({where:{id:input.requestId},select:{id:true,userId:true,subject:true}});if(!request)return;const now=new Date();await tx.supportRequest.update({where:{id:request.id},data:{status:input.status,adminReply:input.reply,respondedById:actor.id,respondedAt:now}});await tx.notification.create({data:{userId:request.userId,type:"SUPPORT_REPLY",title:"TIKÉT support replied",body:`There is an update to your support request: ${request.subject}`,data:{href:"/help",supportRequestId:request.id}}});await tx.auditLog.create({data:{actorId:actor.id,action:"SUPPORT_REQUEST_REPLIED",targetType:"SupportRequest",targetId:request.id,metadata:{status:input.status}}})});revalidatePath("/admin/support");revalidatePath("/help")}
