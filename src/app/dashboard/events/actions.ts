"use server";

import { notFound } from "next/navigation";

// Legacy organization event actions stay disabled. New event management lives
// behind the platform administrator routes under /admin/events.
export async function submitEventForReview(_formData: FormData) {
  void _formData;
  return { ok: false as const, message: "This event workflow is no longer available." };
}

export async function decideEventApproval(_formData: FormData): Promise<void> {
  void _formData;
  notFound();
}

export async function publishApprovedEvent(_formData: FormData): Promise<void> {
  void _formData;
  notFound();
}
