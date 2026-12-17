CREATE POLICY tiket_notification_support_request_admin_create
ON public."Notification"
FOR INSERT TO tiket_app
WITH CHECK (
  "type" = 'SUPPORT_REQUEST'
  AND "organizationId" = 'tiket-platform'
  AND tiket_security.actor_id() IS NOT NULL
  AND tiket_security.is_platform_admin_user("userId")
  AND EXISTS (
    SELECT 1
    FROM public."SupportRequest" request
    WHERE request.id = data->>'supportRequestId'
      AND request."userId" = tiket_security.actor_id()
  )
);
