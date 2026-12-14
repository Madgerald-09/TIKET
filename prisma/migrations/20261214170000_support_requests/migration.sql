ALTER TYPE public."NotificationType" ADD VALUE IF NOT EXISTS 'SUPPORT_REPLY';
CREATE TYPE public."SupportRequestStatus" AS ENUM ('OPEN', 'IN_PROGRESS', 'RESOLVED');
CREATE TABLE public."SupportRequest" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "subject" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "bookingReference" TEXT,
  "status" public."SupportRequestStatus" NOT NULL DEFAULT 'OPEN',
  "adminReply" TEXT,
  "respondedById" TEXT,
  "respondedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "SupportRequest_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "SupportRequest_userId_fkey" FOREIGN KEY ("userId") REFERENCES public."User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "SupportRequest_respondedById_fkey" FOREIGN KEY ("respondedById") REFERENCES public."User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "SupportRequest_userId_createdAt_idx" ON public."SupportRequest"("userId", "createdAt");
CREATE INDEX "SupportRequest_status_createdAt_idx" ON public."SupportRequest"("status", "createdAt");
ALTER TABLE public."SupportRequest" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."SupportRequest" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON public."SupportRequest" TO tiket_app;
CREATE POLICY tiket_support_request_read ON public."SupportRequest" FOR SELECT TO tiket_app USING ("userId" = tiket_security.actor_id() OR tiket_security.is_super_admin());
CREATE POLICY tiket_support_request_create ON public."SupportRequest" FOR INSERT TO tiket_app WITH CHECK ("userId" = tiket_security.actor_id());
CREATE POLICY tiket_support_request_admin_update ON public."SupportRequest" FOR UPDATE TO tiket_app USING (tiket_security.is_super_admin()) WITH CHECK (tiket_security.is_super_admin() AND "respondedById" = tiket_security.actor_id());

CREATE OR REPLACE FUNCTION tiket_security.public_support_email() RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, tiket_security, public
AS $$ SELECT value #>> '{}' FROM public."PlatformSetting" WHERE key = 'supportEmail' $$;
ALTER FUNCTION tiket_security.public_support_email() OWNER TO tiket_rls_owner;
REVOKE ALL ON FUNCTION tiket_security.public_support_email() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION tiket_security.public_support_email() TO tiket_app;
