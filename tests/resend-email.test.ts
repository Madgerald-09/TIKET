import assert from "node:assert/strict";
import test from "node:test";
import { sendWithResend } from "../src/lib/resend-email.ts";

test("Resend sends ticket attachments over HTTPS as base64 content", async () => {
  let request: RequestInit | undefined;
  const sent = await sendWithResend({
    apiKey: "test-api-key",
    from: "tickets@example.test",
    to: "attendee@example.test",
    subject: "Your ticket",
    text: "Ticket attached",
    html: "<p>Ticket attached</p>",
    attachments: [{ filename: "ticket.pdf", content: Buffer.from("pdf-bytes"), contentType: "application/pdf" }],
  }, async (_url, init) => {
    request = init;
    return new Response("{}", { status: 200 });
  });

  assert.equal(sent, true);
  assert.equal(new Headers(request?.headers).get("authorization"), "Bearer test-api-key");
  const body = JSON.parse(String(request?.body)) as { to: string[]; attachments: Array<{ filename: string; content: string; content_type: string }> };
  assert.deepEqual(body.to, ["attendee@example.test"]);
  assert.equal(body.attachments[0]?.filename, "ticket.pdf");
  assert.equal(Buffer.from(body.attachments[0]!.content, "base64").toString(), "pdf-bytes");
  assert.equal(body.attachments[0]?.content_type, "application/pdf");
});

test("Resend failures are reported so the configured SMTP fallback can run", async () => {
  const sent = await sendWithResend({
    apiKey: "test-api-key",
    from: "tickets@example.test",
    to: "attendee@example.test",
    subject: "Your ticket",
    text: "Ticket attached",
    html: "<p>Ticket attached</p>",
    attachments: [],
  }, async () => new Response("{}", { status: 422 }));

  assert.equal(sent, false);
});
