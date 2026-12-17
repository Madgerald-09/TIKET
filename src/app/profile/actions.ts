"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getCurrentSession } from "@/lib/authorization";
import { authPrisma } from "@/lib/auth-prisma";
import { deletePrivateObject, isProfilePhotoObjectKey, storeProfilePhoto } from "@/lib/storage";

export async function updateProfile(formData: FormData) {
  const session = await getCurrentSession();
  if (!session || session.user.banned) redirect("/login");
  if (!session.user.emailVerified) redirect("/login?verify=1");
  const parsed = z.object({
    name: z.string().trim().min(2).max(120),
    phone: z.string().trim().max(32).optional().or(z.literal("")),
  }).safeParse({ name: formData.get("name"), phone: formData.get("phone") });
  if (!parsed.success) redirect("/profile?error=invalid");

  const photo = formData.get("photo");
  const removePhoto = formData.get("removePhoto") === "true";
  let stored: Awaited<ReturnType<typeof storeProfilePhoto>> | undefined;
  if (photo instanceof File && photo.size > 0) {
    try {
      stored = await storeProfilePhoto(photo, session.user.id);
    } catch {
      redirect("/profile?error=photo");
    }
  }
  const previous = await authPrisma.user.findUnique({ where: { id: session.user.id }, select: { image: true } });
  try {
    await authPrisma.user.update({ where: { id: session.user.id }, data: {
      name: parsed.data.name,
      phone: parsed.data.phone || null,
      ...(stored ? { image: stored.objectKey } : removePhoto ? { image: null } : {}),
    } });
  } catch (error) {
    if (stored) await deletePrivateObject(stored.objectKey).catch(() => undefined);
    throw error;
  }
  if ((stored || removePhoto) && previous?.image && isProfilePhotoObjectKey(previous.image)) {
    await deletePrivateObject(previous.image).catch(() => undefined);
  }
  revalidatePath("/profile");
  revalidatePath("/dashboard");
  redirect("/profile?updated=1");
}
