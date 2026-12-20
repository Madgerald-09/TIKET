import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import { Pool, type PoolClient } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.ts";
import test, { before, after } from "node:test";

const appUrl = process.env.RLS_TEST_DATABASE_URL;
const adminUrl = process.env.RLS_TEST_ADMIN_DATABASE_URL;
const secretValue = process.env.TIKET_RLS_SECRET;
if (!appUrl || !adminUrl || !secretValue || secretValue.length < 32) {
  throw new Error("Set RLS_TEST_DATABASE_URL, RLS_TEST_ADMIN_DATABASE_URL and TIKET_RLS_SECRET for adversarial RLS integration tests.");
}
const secret = secretValue;

const app = new Pool({ connectionString: appUrl, max: 4 });
const admin = new Pool({ connectionString: adminUrl, max: 1 });
const authUrl = process.env.RLS_TEST_AUTH_DATABASE_URL;
if (!authUrl) throw new Error("Set RLS_TEST_AUTH_DATABASE_URL for adversarial RLS integration tests.");
const auth = new Pool({ connectionString: authUrl, max: 1 });
const suffix = randomUUID().replaceAll("-", "");
const ids = {
  userA: `rls_a_${suffix}`, userB: `rls_b_${suffix}`, entrance: `rls_gate_${suffix}`, reviewer: `rls_pay_${suffix}`, superAdmin: `rls_root_${suffix}`,
  orgA: `rls_org_a_${suffix}`, orgB: `rls_org_b_${suffix}`, category: `rls_cat_${suffix}`,
  eventA: `rls_event_a_${suffix}`, eventB: `rls_event_b_${suffix}`,
  ticketCategoryA: `rls_tcat_a_${suffix}`, ticketCategoryB: `rls_tcat_b_${suffix}`,
  registrationA: `rls_reg_a_${suffix}`, registrationB: `rls_reg_b_${suffix}`,
  participantA: `rls_part_a_${suffix}`, participantB: `rls_part_b_${suffix}`,
  methodA: `rls_method_a_${suffix}`, methodB: `rls_method_b_${suffix}`,
  paymentA: `rls_payment_a_${suffix}`, paymentB: `rls_payment_b_${suffix}`,
  proofA: `rls_proof_a_${suffix}`, proofB: `rls_proof_b_${suffix}`,
  ticketA: `rls_ticket_a_${suffix}`, ticketB: `rls_ticket_b_${suffix}`,
  refundA: `rls_refund_a_${suffix}`, refundB: `rls_refund_b_${suffix}`,
  checkinA: `rls_checkin_a_${suffix}`, checkinB: `rls_checkin_b_${suffix}`,
  verificationA: `rls_verify_a_${suffix}`, verificationB: `rls_verify_b_${suffix}`,
  approvalA: `rls_approval_a_${suffix}`, approvalB: `rls_approval_b_${suffix}`,
  waitlistA: `WL-${suffix}A`, waitlistB: `WL-${suffix}B`,
};
const referenceA = `TK-2026-${suffix.slice(0, 24).toUpperCase()}`;
const referenceB = `TK-2026-${suffix.slice(8, 32).toUpperCase()}`;
const ticketCodeA = `TKA-${suffix}`;
const ticketCodeB = `TKB-${suffix}`;

function signedContext(context: Record<string, string>) {
  const payload = JSON.stringify(context);
  return { payload, signature: createHmac("sha256", secret).update(payload).digest("hex") };
}

async function inAppContext<T>(context: Record<string, string>, callback: (client: PoolClient) => Promise<T>) {
  const client = await app.connect();
  const { payload, signature } = signedContext(context);
  try {
    await client.query("BEGIN");
    await client.query("SELECT set_config('tiket.context', $1, true), set_config('tiket.context_sig', $2, true)", [payload, signature]);
    const result = await callback(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

async function rows(client: PoolClient, table: string, filter = "", values: unknown[] = []) {
  const result = await client.query(`SELECT id FROM public."${table}" ${filter}`, values);
  return result.rows.map(row => row.id as string);
}

async function deniedInTransaction(client: PoolClient, statement: string, values: unknown[], code: string) {
  await client.query("SAVEPOINT expected_denial");
  await assert.rejects(client.query(statement, values), { code });
  await client.query("ROLLBACK TO SAVEPOINT expected_denial");
  await client.query("RELEASE SAVEPOINT expected_denial");
}

before(async () => {
  const adminClient = await admin.connect();
  try {
    await adminClient.query("BEGIN");
    for (const [id, role] of [[ids.userA, "USER"], [ids.userB, "USER"], [ids.entrance, "USER"], [ids.reviewer, "USER"], [ids.superAdmin, "SUPER_ADMIN"]]) {
      await adminClient.query('INSERT INTO public."User" (id, name, email, "systemRole","updatedAt") VALUES ($1,$2,$3,$4,now())', [id, id, `${id}@test.invalid`, role]);
    }
    for (const [id, name, slug, status] of [[ids.orgA, "Tenant A", `org-a-${suffix}`, "VERIFIED"], [ids.orgB, "Tenant B", `org-b-${suffix}`, "PENDING_VERIFICATION"]]) {
      await adminClient.query('INSERT INTO public."Organization" (id,name,slug,status,"verifiedAt","updatedAt") VALUES ($1,$2,$3,$4,$5,now())', [id, name, slug, status, status === "VERIFIED" ? new Date() : null]);
    }
    await adminClient.query('INSERT INTO public."OrganizationMember" (id,"organizationId","userId",role,status,"updatedAt") VALUES ($1,$2,$3,$4,$5,now()),($6,$7,$8,$9,$10,now()),($11,$12,$13,$14,$15,now()),($16,$17,$18,$19,$20,now())', [
      `mem_a_${suffix}`, ids.orgA, ids.userA, "CHURCH_ADMIN", "ACTIVE",
      `mem_b_${suffix}`, ids.orgB, ids.userB, "CHURCH_ADMIN", "ACTIVE",
      `mem_gate_${suffix}`, ids.orgA, ids.entrance, "ENTRANCE_STAFF", "ACTIVE",
      `mem_pay_${suffix}`, ids.orgA, ids.reviewer, "PAYMENT_VERIFIER", "ACTIVE",
    ]);
    await adminClient.query('INSERT INTO public."EventCategory" (id,name,slug,"isSystem") VALUES ($1,$2,$3,true)', [ids.category, "RLS Test", `rls-test-${suffix}`]);
    await adminClient.query('INSERT INTO public."Event" (id,"organizationId","categoryId",name,slug,description,"startsAt",location,"registrationDeadline",capacity,status,"updatedAt") VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,100,$10,now()),($11,$12,$13,$14,$15,$16,$17,$18,$19,100,$20,now())', [
      ids.eventA, ids.orgA, ids.category, "Public A", `public-a-${suffix}`, "Public test event for tenant A.", new Date(Date.now()+86400000), "Addis Ababa", new Date(Date.now()+43200000), "PUBLISHED",
      ids.eventB, ids.orgB, ids.category, "Private B", `private-b-${suffix}`, "Draft test event for tenant B.", new Date(Date.now()+86400000), "Bahir Dar", new Date(Date.now()+43200000), "DRAFT",
    ]);
    await adminClient.query('INSERT INTO public."TicketCategory" (id,"eventId",name,price,capacity,"updatedAt") VALUES ($1,$2,$3,10,100,now()),($4,$5,$6,10,100,now())', [ids.ticketCategoryA, ids.eventA, "Regular A", ids.ticketCategoryB, ids.eventB, "Regular B"]);
    await adminClient.query('INSERT INTO public."Registration" (id,"organizationId","eventId",reference,"contactName","contactPhone",status,"expectedAmount","updatedAt") VALUES ($1,$2,$3,$4,$5,$6,\'APPROVED\',10,now()),($7,$8,$9,$10,$11,$12,\'APPROVED\',10,now())', [
      ids.registrationA, ids.orgA, ids.eventA, referenceA, "Attendee A", "+251900000001",
      ids.registrationB, ids.orgB, ids.eventB, referenceB, "Attendee B", "+251900000002",
    ]);
    await adminClient.query('INSERT INTO public."RegistrationParticipant" (id,"registrationId","ticketCategoryId","fullName") VALUES ($1,$2,$3,$4),($5,$6,$7,$8)', [ids.participantA, ids.registrationA, ids.ticketCategoryA, "Person A", ids.participantB, ids.registrationB, ids.ticketCategoryB, "Person B"]);
    await adminClient.query('INSERT INTO public."PaymentMethod" (id,"organizationId",name,instructions,"updatedAt") VALUES ($1,$2,$3,$4,now()),($5,$6,$7,$8,now())', [ids.methodA, ids.orgA, "Bank A", "Instructions A", ids.methodB, ids.orgB, "Bank B", "Instructions B"]);
    await adminClient.query('INSERT INTO public."Payment" (id,"organizationId","registrationId","paymentMethodId","participantName","payerName",phone,amount,status) VALUES ($1,$2,$3,$4,$5,$6,$7,10,\'APPROVED\'),($8,$9,$10,$11,$12,$13,$14,10,\'APPROVED\')', [
      ids.paymentA, ids.orgA, ids.registrationA, ids.methodA, "Attendee A", "Payer A", "+251900000001",
      ids.paymentB, ids.orgB, ids.registrationB, ids.methodB, "Attendee B", "Payer B", "+251900000002",
    ]);
    await adminClient.query('INSERT INTO public."PaymentProof" (id,"paymentId","objectKey","originalName","contentType","sizeBytes",sha256) VALUES ($1,$2,$3,$4,$5,1,$6),($7,$8,$9,$10,$11,1,$12)', [ids.proofA, ids.paymentA, `payment-proofs/a-${suffix}`, "a.pdf", "application/pdf", "a", ids.proofB, ids.paymentB, `payment-proofs/b-${suffix}`, "b.pdf", "application/pdf", "b"]);
    await adminClient.query('INSERT INTO public."Ticket" (id,"organizationId","eventId","registrationId","participantId","ticketCategoryId","ticketCode","qrTokenDigest") VALUES ($1,$2,$3,$4,$5,$6,$7,$8),($9,$10,$11,$12,$13,$14,$15,$16)', [
      ids.ticketA, ids.orgA, ids.eventA, ids.registrationA, ids.participantA, ids.ticketCategoryA, ticketCodeA, `digest-a-${suffix}`,
      ids.ticketB, ids.orgB, ids.eventB, ids.registrationB, ids.participantB, ids.ticketCategoryB, ticketCodeB, `digest-b-${suffix}`,
    ]);
    await adminClient.query('INSERT INTO public."Refund" (id,"organizationId","registrationId",amount,reason,"updatedAt") VALUES ($1,$2,$3,10,$4,now()),($5,$6,$7,10,$8,now())', [ids.refundA, ids.orgA, ids.registrationA, "Reason A", ids.refundB, ids.orgB, ids.registrationB, "Reason B"]);
    await adminClient.query('INSERT INTO public."QRCheckIn" (id,"organizationId","eventId","ticketId","staffUserId") VALUES ($1,$2,$3,$4,$5),($6,$7,$8,$9,$10)', [ids.checkinA, ids.orgA, ids.eventA, ids.ticketA, ids.entrance, ids.checkinB, ids.orgB, ids.eventB, ids.ticketB, ids.userB]);
    await adminClient.query('INSERT INTO public."OrganizationVerification" (id,"organizationId",status,"submittedData","documentKeys") VALUES ($1,$2,\'PENDING\',$3,ARRAY[]::text[]),($4,$5,\'MORE_INFO_REQUESTED\',$6,ARRAY[]::text[])', [ids.verificationA, ids.orgA, JSON.stringify({ submitted: "A" }), ids.verificationB, ids.orgB, JSON.stringify({ submitted: "B" })]);
    await adminClient.query('INSERT INTO public."EventApproval" (id,"eventId",status,snapshot) VALUES ($1,$2,\'PENDING\',$3),($4,$5,\'PENDING\',$6)', [ids.approvalA, ids.eventA, JSON.stringify({ tenant: "A" }), ids.approvalB, ids.eventB, JSON.stringify({ tenant: "B" })]);
    await adminClient.query('INSERT INTO public."WaitlistEntry" (id,reference,"organizationId","eventId","ticketCategoryId","fullName",phone,position) VALUES ($1,$2,$3,$4,$5,$6,$7,1),($8,$9,$10,$11,$12,$13,$14,1)', [ids.waitlistA, ids.waitlistA, ids.orgA, ids.eventA, ids.ticketCategoryA, "Wait A", "+251911111111", ids.waitlistB, ids.waitlistB, ids.orgB, ids.eventB, ids.ticketCategoryB, "Wait B", "+251922222222"]);
    await adminClient.query('INSERT INTO public."AuditLog" (id,"organizationId","actorId",action,"targetType") VALUES ($1,$2,$3,$4,$5),($6,$7,$8,$9,$10)', [`audit_a_${suffix}`, ids.orgA, ids.userA, "TEST_A", "RLS", `audit_b_${suffix}`, ids.orgB, ids.userB, "TEST_B", "RLS"]);
    await adminClient.query("COMMIT");
  } catch (error) {
    await adminClient.query("ROLLBACK");
    throw error;
  } finally {
    adminClient.release();
  }
});

after(async () => {
  await Promise.all([app.end(), admin.end(), auth.end()]);
});

test("anonymous and forged database context cannot read private tenant rows", async () => {
  const client = await app.connect();
  try {
    const publicEvents = await rows(client, "Event", "WHERE id IN ($1,$2)", [ids.eventA, ids.eventB]);
    assert.deepEqual(publicEvents, []);
    const forged = JSON.stringify({ actorId: ids.superAdmin });
    await client.query("BEGIN");
    await client.query("SELECT set_config('tiket.context', $1, true), set_config('tiket.context_sig', $2, true)", [forged, "0".repeat(64)]);
    assert.deepEqual(await rows(client, "OrganizationMember"), []);
    assert.deepEqual(await rows(client, "EventApproval", "WHERE id IN ($1,$2)", [ids.approvalA, ids.approvalB]), []);
    assert.deepEqual(await rows(client, "Registration", "WHERE id IN ($1,$2)", [ids.registrationA, ids.registrationB]), []);
    await client.query("ROLLBACK");
    assert.deepEqual(await rows(client, "Refund"), []);
  } finally { client.release(); }
});

test("signed organization identity scopes events, members, receipts, refunds, reports and attendance", async () => {
  await inAppContext({ actorId: ids.userA }, async client => {
    assert.deepEqual(await rows(client, "Event", "WHERE id IN ($1,$2)", [ids.eventA, ids.eventB]), [ids.eventA]);
    assert.deepEqual((await rows(client, "OrganizationMember")).sort(), [`mem_a_${suffix}`, `mem_gate_${suffix}`, `mem_pay_${suffix}`].sort());
    assert.deepEqual(await rows(client, "OrganizationVerification"), [ids.verificationA]);
    assert.deepEqual(await rows(client, "EventApproval"), [ids.approvalA]);
    assert.deepEqual(await rows(client, "Registration", "WHERE id IN ($1,$2)", [ids.registrationA, ids.registrationB]), [ids.registrationA]);
    assert.deepEqual(await rows(client, "RegistrationParticipant"), [ids.participantA]);
    assert.deepEqual(await rows(client, "Payment"), [ids.paymentA]);
    assert.deepEqual(await rows(client, "PaymentProof"), [ids.proofA]);
    assert.deepEqual(await rows(client, "Refund"), [ids.refundA]);
    assert.deepEqual(await rows(client, "Ticket"), [ids.ticketA]);
    assert.deepEqual(await rows(client, "QRCheckIn"), [ids.checkinA]);
    assert.deepEqual(await rows(client, "WaitlistEntry"), [ids.waitlistA]);
    assert.deepEqual((await client.query('SELECT id FROM public."AuditLog"')).rows.map(row => row.id), [`audit_a_${suffix}`]);
  });
  await inAppContext({ actorId: ids.reviewer }, async client => {
    assert.deepEqual(await rows(client, "PaymentProof"), [ids.proofA]);
    assert.deepEqual(await rows(client, "Payment"), [ids.paymentA]);
  });
  await inAppContext({ actorId: ids.entrance }, async client => {
    assert.deepEqual(await rows(client, "PaymentProof"), []);
  });
  await inAppContext({ actorId: ids.userB }, async client => {
    assert.deepEqual(await rows(client, "PaymentProof"), [ids.proofB]);
  });
});

test("organization admins can resubmit only a verification awaiting their response", async () => {
  await inAppContext({ actorId: ids.userB }, async client => {
    const updated = await client.query(
      'UPDATE public."OrganizationVerification" SET status = \'PENDING\', "submittedData" = $2, "submittedAt" = now() WHERE id = $1 AND status = \'MORE_INFO_REQUESTED\' RETURNING id',
      [ids.verificationB, JSON.stringify({ submitted: "B updated" })],
    );
    assert.deepEqual(updated.rows.map(row => row.id), [ids.verificationB]);
  });

  await inAppContext({ actorId: ids.userA }, async client => {
    const crossTenantUpdate = await client.query(
      'UPDATE public."OrganizationVerification" SET status = \'PENDING\' WHERE id = $1 RETURNING id',
      [ids.verificationB],
    );
    assert.deepEqual(crossTenantUpdate.rows, []);
  });
});

test("organization signup can retry a slug hidden by tenant RLS", async () => {
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: appUrl, max: 1, connectionTimeoutMillis: 10_000, keepAlive: true }),
  });
  const context = JSON.stringify({ actorId: ids.userA });
  const signature = createHmac("sha256", secret).update(context).digest("hex");
  const rollback = new Error("rollback signup fixture");

  try {
    await assert.rejects(prisma.$transaction(async tx => {
      await tx.$executeRaw`SELECT set_config('tiket.context', ${context}, true), set_config('tiket.context_sig', ${signature}, true)`;

      const hiddenOrganization = await tx.organization.findUnique({
        where: { slug: `org-b-${suffix}` },
        select: { id: true },
      });
      assert.equal(hiddenOrganization, null);

      const collision = await tx.organization.createMany({
        data: [{
          id: `rls_hidden_slug_${suffix}`,
          name: "Retry Signup",
          slug: `org-b-${suffix}`,
          status: "PENDING_VERIFICATION",
          phone: "+251900000000",
          address: "Addis Ababa",
        }],
        skipDuplicates: true,
      });
      assert.equal(collision.count, 0);

      const retryId = `rls_slug_retry_${suffix}`;
      const retry = await tx.organization.createMany({
        data: [{
          id: retryId,
          name: "Retry Signup",
          slug: `org-retry-${suffix}`,
          status: "PENDING_VERIFICATION",
          phone: "+251900000000",
          address: "Addis Ababa",
        }],
        skipDuplicates: true,
      });
      assert.equal(retry.count, 1);
      await tx.organizationMember.create({
        data: {
          organizationId: retryId,
          userId: ids.userA,
          role: "CHURCH_ADMIN",
          status: "ACTIVE",
        },
      });
      throw rollback;
    }), { message: rollback.message });
  } finally {
    await prisma.$disconnect();
  }
});

test("authenticated applicant can submit an organization and its verification records under RLS", async () => {
  const client = await app.connect();
  const organizationId = `rls_signup_org_${suffix}`;
  const verificationId = `rls_signup_verify_${suffix}`;
  try {
    await client.query("BEGIN");
    const { payload, signature } = signedContext({ actorId: ids.userA });
    await client.query("SELECT set_config('tiket.context', $1, true), set_config('tiket.context_sig', $2, true)", [payload, signature]);
    await deniedInTransaction(
      client,
      'INSERT INTO public."Organization" (id,name,slug,status,"updatedAt") VALUES ($1,$2,$3,\'PENDING_VERIFICATION\',now()) RETURNING id',
      [`rls_signup_returning_${suffix}`, "Hidden Until Membership", `signup-returning-${suffix}`],
      "42501",
    );
    await client.query(
      'INSERT INTO public."Organization" (id,name,slug,status,phone,address,"updatedAt") VALUES ($1,$2,$3,\'PENDING_VERIFICATION\',$4,$5,now())',
      [organizationId, "Signup Test Organization", `signup-${suffix}`, "+251900000000", "Addis Ababa"],
    );
    await client.query(
      'INSERT INTO public."OrganizationMember" (id,"organizationId","userId",role,status,"updatedAt") VALUES ($1,$2,$3,\'CHURCH_ADMIN\',\'ACTIVE\',now())',
      [`rls_signup_member_${suffix}`, organizationId, ids.userA],
    );
    await client.query(
      'INSERT INTO public."OrganizationVerification" (id,"organizationId","submittedData","documentKeys") VALUES ($1,$2,$3,ARRAY[]::text[])',
      [verificationId, organizationId, JSON.stringify({ name: "Signup Test Organization" })],
    );
    await client.query(
      'INSERT INTO public."AuditLog" (id,"organizationId","actorId",action,"targetType","targetId") VALUES ($1,$2,$3,\'ORGANIZATION_SUBMITTED\',\'Organization\',$2)',
      [`rls_signup_audit_${suffix}`, organizationId, ids.userA],
    );
    assert.equal((await client.query('SELECT id FROM public."Organization" WHERE id = $1', [organizationId])).rows[0]?.id, organizationId);
    assert.equal((await client.query('SELECT id FROM public."OrganizationVerification" WHERE id = $1', [verificationId])).rows[0]?.id, verificationId);
    await client.query("ROLLBACK");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
});

test("participant reference capability can read its own registration and financial/ticket records only", async () => {
  await inAppContext({ registrationReference: referenceA }, async client => {
    assert.deepEqual(await rows(client, "Registration"), [ids.registrationA]);
    assert.deepEqual(await rows(client, "RegistrationParticipant"), [ids.participantA]);
    assert.deepEqual(await rows(client, "Payment"), [ids.paymentA]);
    assert.deepEqual(await rows(client, "Refund"), [ids.refundA]);
    assert.deepEqual(await rows(client, "Ticket"), [ids.ticketA]);
    assert.deepEqual(await rows(client, "PaymentProof"), []);
    assert.deepEqual(await rows(client, "QRCheckIn"), []);
  });
});

test("entrance staff and Super Administrator scopes are resolved from database roles", async () => {
  await inAppContext({ actorId: ids.entrance }, async client => {
    assert.deepEqual(await rows(client, "QRCheckIn", "WHERE id IN ($1,$2)", [ids.checkinA, ids.checkinB]), [ids.checkinA]);
    assert.deepEqual(await rows(client, "Event", "WHERE id IN ($1,$2)", [ids.eventA, ids.eventB]), [ids.eventA]);
  });
  await inAppContext({ actorId: ids.superAdmin }, async client => {
    assert.deepEqual((await rows(client, "Registration", "WHERE id IN ($1,$2)", [ids.registrationA, ids.registrationB])).sort(), [ids.registrationA, ids.registrationB].sort());
    assert.deepEqual((await rows(client, "EventApproval", "WHERE id IN ($1,$2)", [ids.approvalA, ids.approvalB])).sort(), [ids.approvalA, ids.approvalB].sort());
  });
});

test("RLS and database guards block approval escalation and privileged-role access", async () => {
  await inAppContext({ actorId: ids.userA }, async client => {
    const approval = await client.query('UPDATE public."EventApproval" SET status = \'APPROVED\' WHERE id = $1', [ids.approvalA]);
    assert.equal(approval.rowCount, 0);
    await deniedInTransaction(client, 'UPDATE public."Organization" SET status = \'SUSPENDED\' WHERE id = $1', [ids.orgA], "42501");
    await deniedInTransaction(client, 'UPDATE public."User" SET "systemRole" = \'SUPER_ADMIN\' WHERE id = $1', [ids.userA], "42501");
    await deniedInTransaction(client, "SET ROLE tiket_rls_owner", [], "42501");
    await deniedInTransaction(client, "SELECT secret FROM tiket_security.rls_secret", [], "42501");
  });
  const authClient = await auth.connect();
  try {
    await assert.rejects(authClient.query('SELECT * FROM public."Payment"'), { code: "42501" });
    await assert.rejects(authClient.query('UPDATE public."User" SET "systemRole" = \'SUPER_ADMIN\' WHERE id = $1', [ids.userA]), { code: "42501" });
  } finally { authClient.release(); }
});

test("Prisma adapter handles concurrent signed-context requests without cross-request context leakage", async () => {
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: appUrl, max: 4, connectionTimeoutMillis: 10_000, idleTimeoutMillis: 30_000, keepAlive: true }),
    transactionOptions: { maxWait: 10_000, timeout: 15_000 },
  });
  try {
    const outcomes = await Promise.all(Array.from({ length: 24 }, async (_, index) => {
      const actorId = index % 2 === 0 ? ids.userA : ids.userB;
      const context = JSON.stringify({ actorId });
      const signature = createHmac("sha256", secret).update(context).digest("hex");
      return prisma.$transaction(async tx => {
        await tx.$executeRaw`SELECT set_config('tiket.context', ${context}, true), set_config('tiket.context_sig', ${signature}, true)`;
        const visible = await tx.registration.findMany({
          where: { id: { in: [ids.registrationA, ids.registrationB] } },
          select: { id: true, event: { select: { name: true } }, participants: { select: { fullName: true } }, payments: { select: { status: true } } },
          relationLoadStrategy: "join",
          orderBy: { id: "asc" },
        });
        return { actorId, ids: visible.map(row => row.id) };
      });
    }));
    for (const outcome of outcomes) {
      assert.deepEqual(outcome.ids, [outcome.actorId === ids.userA ? ids.registrationA : ids.registrationB]);
    }
  } finally {
    await prisma.$disconnect();
  }
});
