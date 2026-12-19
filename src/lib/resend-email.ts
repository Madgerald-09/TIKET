export type ResendAttachment = {
  filename: string;
  content: Uint8Array;
  contentType: string;
};

export async function sendWithResend(input: {
  apiKey: string;
  from: string;
  to: string;
  subject: string;
  text: string;
  html: string;
  attachments: ResendAttachment[];
}, fetcher: typeof fetch = fetch): Promise<boolean> {
  try {
    const response = await fetcher("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${input.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: input.from,
        to: [input.to],
        subject: input.subject,
        text: input.text,
        html: input.html,
        attachments: input.attachments.map(attachment => ({
          filename: attachment.filename,
          content: Buffer.from(attachment.content).toString("base64"),
          content_type: attachment.contentType,
        })),
      }),
      signal: AbortSignal.timeout(12_000),
    });
    if (!response.ok) console.error("Ticket email provider returned an unsuccessful response", response.status);
    return response.ok;
  } catch (error) {
    console.error("Ticket email provider request failed", error instanceof Error ? error.name : "Unknown error");
    return false;
  }
}
