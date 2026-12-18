ALTER TABLE public."PaymentClarification" ALTER COLUMN "userId" DROP NOT NULL;
ALTER TABLE public."PaymentClarification" DROP CONSTRAINT "PaymentClarification_userId_fkey";
ALTER TABLE public."PaymentClarification" ADD CONSTRAINT "PaymentClarification_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES public."User"(id) ON DELETE SET NULL ON UPDATE CASCADE;

DROP POLICY IF EXISTS tiket_payment_clarification_create ON public."PaymentClarification";
CREATE POLICY tiket_payment_clarification_create ON public."PaymentClarification" FOR INSERT TO tiket_app WITH CHECK (
  EXISTS (
    SELECT 1
    FROM public."Payment" p
    JOIN public."Registration" r ON r.id = p."registrationId"
    WHERE p.id = "paymentId"
      AND p.status = 'MORE_INFO_REQUESTED'
      AND (
        ("userId" IS NOT NULL AND r."userId" = "userId" AND "userId" = tiket_security.actor_id())
        OR ("userId" IS NULL AND r.reference = tiket_security.context()->>'registrationReference')
      )
  )
);
