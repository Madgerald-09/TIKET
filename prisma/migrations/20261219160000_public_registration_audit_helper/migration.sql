-- Evaluate the guest registration audit capability as the non-login RLS
-- helper owner. This avoids a nested RLS read of Registration from the
-- AuditLog policy while still requiring the signed checkout idempotency key.
CREATE OR REPLACE FUNCTION tiket_security.public_registration_audit_allowed(
  target_registration_id text,
  target_organization_id text
) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, tiket_security, public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public."Registration" r
    WHERE r.id = target_registration_id
      AND r."organizationId" = target_organization_id
      AND r."idempotencyKey" = tiket_security.context()->>'idempotencyKey'
      AND tiket_security.public_event(r."eventId")
  )
$$;

ALTER FUNCTION tiket_security.public_registration_audit_allowed(text, text)
  OWNER TO tiket_rls_owner;
REVOKE ALL ON FUNCTION tiket_security.public_registration_audit_allowed(text, text)
  FROM PUBLIC, tiket_auth;
GRANT EXECUTE ON FUNCTION tiket_security.public_registration_audit_allowed(text, text)
  TO tiket_app;

DROP POLICY tiket_audit_create ON public."AuditLog";
CREATE POLICY tiket_audit_create ON public."AuditLog"
FOR INSERT TO tiket_app
WITH CHECK (
  (
    ("actorId" IS NULL OR "actorId" = tiket_security.actor_id())
    AND (
      "organizationId" IS NULL
      OR tiket_security.has_org_role("organizationId")
      OR tiket_security.org_has_registration("organizationId")
      OR tiket_security.org_has_waitlist_entry("organizationId")
    )
  )
  OR (
    tiket_security.is_super_admin()
    AND "actorId" = tiket_security.actor_id()
    AND "organizationId" = 'tiket-platform'
  )
  OR (
    "actorId" IS NULL
    AND "organizationId" IS NOT NULL
    AND action = 'REGISTRATION_SUBMITTED'
    AND "targetType" = 'Registration'
    AND "targetId" IS NOT NULL
    AND tiket_security.public_registration_audit_allowed("targetId", "organizationId")
  )
);
