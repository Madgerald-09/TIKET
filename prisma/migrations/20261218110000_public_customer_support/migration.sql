ALTER TABLE public."SupportRequest" ALTER COLUMN "userId" DROP NOT NULL;
ALTER TABLE public."SupportRequest" ADD COLUMN "contactName" TEXT;
ALTER TABLE public."SupportRequest" ADD COLUMN "contactEmail" TEXT;
ALTER TABLE public."SupportRequest" ADD COLUMN "contactPhone" TEXT;
ALTER TABLE public."SupportRequest" DROP CONSTRAINT "SupportRequest_userId_fkey";
ALTER TABLE public."SupportRequest" ADD CONSTRAINT "SupportRequest_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES public."User"(id) ON DELETE SET NULL ON UPDATE CASCADE;

DROP POLICY IF EXISTS tiket_support_request_create ON public."SupportRequest";
CREATE POLICY tiket_support_request_create ON public."SupportRequest" FOR INSERT TO tiket_app WITH CHECK (
  ("userId" IS NOT NULL AND "userId" = tiket_security.actor_id())
  OR (
    "userId" IS NULL
    AND id = tiket_security.context()->>'supportRequestId'
    AND "contactName" IS NOT NULL AND "contactEmail" IS NOT NULL AND "contactPhone" IS NOT NULL
  )
);

CREATE POLICY tiket_notification_public_support_admin_create
ON public."Notification" FOR INSERT TO tiket_app WITH CHECK (
  "type" = 'SUPPORT_REQUEST'
  AND "organizationId" = 'tiket-platform'
  AND tiket_security.is_platform_admin_user("userId")
  AND data->>'supportRequestId' = tiket_security.context()->>'supportRequestId'
  AND EXISTS (
    SELECT 1 FROM public."SupportRequest" request
    WHERE request.id = data->>'supportRequestId'
      AND request."contactEmail" IS NOT NULL
  )
);
