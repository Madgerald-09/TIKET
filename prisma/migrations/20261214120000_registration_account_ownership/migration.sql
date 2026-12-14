-- New registrations are account-owned. Existing rows remain NULL and retain the
-- existing reference-and-phone recovery path; ownership is never inferred.
ALTER TABLE public."Registration" ADD COLUMN "userId" TEXT;
CREATE INDEX "Registration_userId_createdAt_idx" ON public."Registration"("userId", "createdAt");
ALTER TABLE public."Registration"
  ADD CONSTRAINT "Registration_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES public."User"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

CREATE OR REPLACE FUNCTION tiket_security.registration_access(registration_id text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, tiket_security, public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public."Registration" r
    WHERE r.id = registration_id AND (
      tiket_security.has_org_role(r."organizationId")
      OR (r."userId" IS NOT NULL AND r."userId" = tiket_security.actor_id())
      OR (r."userId" IS NULL AND r.reference = tiket_security.context()->>'registrationReference')
    )
  )
$$;
ALTER FUNCTION tiket_security.registration_access(text) OWNER TO tiket_rls_owner;
GRANT EXECUTE ON FUNCTION tiket_security.registration_access(text) TO tiket_app;

DROP POLICY tiket_registration_create ON public."Registration";
CREATE POLICY tiket_registration_create ON public."Registration" FOR INSERT TO tiket_app WITH CHECK (
  "userId" = tiket_security.actor_id()
  AND (
    (tiket_security.public_event("eventId") AND "idempotencyKey" = tiket_security.context()->>'idempotencyKey')
    OR tiket_security.has_org_role("organizationId", ARRAY['CHURCH_ADMIN'])
  )
);

CREATE OR REPLACE FUNCTION tiket_security.notification_is_registration_contact(target_user_id text, target_organization_id text, target_registration_id text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, tiket_security, public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public."Registration" r
    LEFT JOIN public."User" u ON lower(u.email) = lower(r."contactEmail")
    WHERE r.id = target_registration_id
      AND r."organizationId" = target_organization_id
      AND (r."userId" = target_user_id OR u.id = target_user_id)
  )
$$;
ALTER FUNCTION tiket_security.notification_is_registration_contact(text, text, text) OWNER TO tiket_rls_owner;
GRANT EXECUTE ON FUNCTION tiket_security.notification_is_registration_contact(text, text, text) TO tiket_app;
