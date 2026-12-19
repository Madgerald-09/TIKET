-- Let the public checkout notify platform admins without granting customers
-- general permission to create notifications for arbitrary users.
CREATE POLICY tiket_notification_public_registration_admin_create
ON public."Notification" FOR INSERT TO tiket_app WITH CHECK (
  "type" = 'REGISTRATION'
  AND "organizationId" IS NOT NULL
  AND data->>'registrationId' IS NOT NULL
  AND tiket_security.is_platform_admin_user("userId")
  AND EXISTS (
    SELECT 1
    FROM public."Registration" r
    WHERE r.id = data->>'registrationId'
      AND r."organizationId" = "Notification"."organizationId"
      AND r."idempotencyKey" = tiket_security.context()->>'idempotencyKey'
      AND tiket_security.public_event(r."eventId")
  )
);

CREATE POLICY tiket_notification_public_payment_review_admin_create
ON public."Notification" FOR INSERT TO tiket_app WITH CHECK (
  "type" = 'PAYMENT_PROOF'
  AND "organizationId" IS NOT NULL
  AND data->>'registrationId' IS NOT NULL
  AND tiket_security.is_platform_admin_user("userId")
  AND EXISTS (
    SELECT 1
    FROM public."Registration" r
    WHERE r.id = data->>'registrationId'
      AND r."organizationId" = "Notification"."organizationId"
      AND tiket_security.registration_access(r.id)
  )
);
