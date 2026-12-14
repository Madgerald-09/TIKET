"use server";

// Organization refund administration is retired. Refund decisions remain in
// historical records and are not exposed through an organization workflow.
export async function decideRefund(_formData: FormData): Promise<void> { void _formData; return; }
