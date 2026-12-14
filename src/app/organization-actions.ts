"use server";

// Organization onboarding and profile actions are retired. Legacy records stay
// in the database for historical integrity, but these actions cannot mutate them.
export async function submitOrganizationApplication(_formData: FormData) {
  void _formData;
  return { ok: false as const, message: "Organization registration is no longer available." };
}

export async function respondToOrganizationInfo(_formData: FormData): Promise<void> {
  void _formData;
  return;
}
