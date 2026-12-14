CREATE TABLE public."PaymentClarification" (
  id TEXT NOT NULL,
  "paymentId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  message VARCHAR(1000),
  "objectKey" TEXT,
  "originalName" TEXT,
  "contentType" TEXT,
  "sizeBytes" INTEGER,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PaymentClarification_pkey" PRIMARY KEY (id),
  CONSTRAINT "PaymentClarification_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES public."Payment"(id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "PaymentClarification_userId_fkey" FOREIGN KEY ("userId") REFERENCES public."User"(id) ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "PaymentClarification_objectKey_key" ON public."PaymentClarification"("objectKey");
CREATE INDEX "PaymentClarification_paymentId_createdAt_idx" ON public."PaymentClarification"("paymentId", "createdAt");
CREATE INDEX "PaymentClarification_userId_createdAt_idx" ON public."PaymentClarification"("userId", "createdAt");

ALTER TABLE public."PaymentClarification" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."PaymentClarification" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON public."PaymentClarification" TO tiket_app;
REVOKE UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public."PaymentClarification" FROM tiket_app, tiket_auth;

CREATE POLICY tiket_payment_clarification_read ON public."PaymentClarification" FOR SELECT TO tiket_app USING (
  "userId" = tiket_security.actor_id()
  OR EXISTS (
    SELECT 1 FROM public."Payment" p
    WHERE p.id = "paymentId"
      AND (tiket_security.is_super_admin() OR tiket_security.has_org_role(p."organizationId", ARRAY['CHURCH_ADMIN','PAYMENT_VERIFIER']))
  )
);

CREATE POLICY tiket_payment_clarification_create ON public."PaymentClarification" FOR INSERT TO tiket_app WITH CHECK (
  "userId" = tiket_security.actor_id()
  AND EXISTS (
    SELECT 1
    FROM public."Payment" p
    JOIN public."Registration" r ON r.id = p."registrationId"
    WHERE p.id = "paymentId"
      AND p.status = 'MORE_INFO_REQUESTED'
      AND r."userId" = tiket_security.actor_id()
  )
);
