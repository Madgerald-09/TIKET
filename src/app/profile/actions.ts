"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getCurrentSession } from "@/lib/authorization";
import { authPrisma } from "@/lib/auth-prisma";

export async function updateProfile(formData:FormData){const session=await getCurrentSession();if(!session||session.user.banned)redirect("/login");if(!session.user.emailVerified)redirect("/login?verify=1");const parsed=z.object({name:z.string().trim().min(2).max(120),phone:z.string().trim().max(32).optional().or(z.literal("") )}).safeParse(Object.fromEntries(formData));if(!parsed.success)redirect("/profile?error=invalid");await authPrisma.user.update({where:{id:session.user.id},data:{name:parsed.data.name,phone:parsed.data.phone||null}});revalidatePath("/profile");revalidatePath("/dashboard");redirect("/profile?updated=1")}
