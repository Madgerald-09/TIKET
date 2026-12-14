CREATE POLICY tiket_notification_payment_clarification_admin_create
ON public."Notification"
FOR INSERT TO tiket_app
WITH CHECK (
  "organizationId" IS NOT NULL
  AND data->>'paymentId' IS NOT NULL
  AND tiket_security.is_platform_admin_user("userId")
  AND EXISTS (
    SELECT 1
    FROM public."PaymentClarification" c
    JOIN public."Payment" p ON p.id = c."paymentId"
    WHERE c."paymentId" = data->>'paymentId'
      AND c."userId" = tiket_security.actor_id()
      AND p."organizationId" = "Notification"."organizationId"
  )
);
