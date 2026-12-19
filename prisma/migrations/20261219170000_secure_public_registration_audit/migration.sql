-- Keep the regular AuditLog RLS policy unchanged. A first-time guest cannot
-- satisfy its existing organization-history predicates, so write this one
-- fixed audit action through a narrowly validated SECURITY DEFINER function.
CREATE OR REPLACE FUNCTION tiket_security.log_public_registration(
  target_registration_id text
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, tiket_security, public
AS $$
DECLARE
  registration_row record;
BEGIN
  SELECT r.id,
         r."organizationId",
         r."eventId",
         r.reference,
         r.status,
         r."idempotencyKey",
         count(p.id)::integer AS quantity
  INTO registration_row
  FROM public."Registration" r
  LEFT JOIN public."RegistrationParticipant" p ON p."registrationId" = r.id
  WHERE r.id = target_registration_id
  GROUP BY r.id;

  IF NOT FOUND
     OR registration_row."idempotencyKey" IS DISTINCT FROM tiket_security.context()->>'idempotencyKey'
     OR NOT tiket_security.public_event(registration_row."eventId") THEN
    RAISE EXCEPTION 'Public registration audit is not authorized' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public."AuditLog"
    (id, "organizationId", "actorId", action, "targetType", "targetId", metadata)
  VALUES
    (
      'c' || substring(md5(random()::text || clock_timestamp()::text || registration_row.id) FROM 1 FOR 24),
      registration_row."organizationId",
      NULL,
      'REGISTRATION_SUBMITTED',
      'Registration',
      registration_row.id,
      jsonb_build_object(
        'reference', registration_row.reference,
        'quantity', registration_row.quantity,
        'status', registration_row.status
      )
    );
END
$$;

ALTER FUNCTION tiket_security.log_public_registration(text) OWNER TO tiket_rls_owner;
GRANT INSERT ON public."AuditLog" TO tiket_rls_owner;
REVOKE ALL ON FUNCTION tiket_security.log_public_registration(text) FROM PUBLIC, tiket_auth;
GRANT EXECUTE ON FUNCTION tiket_security.log_public_registration(text) TO tiket_app;

-- Restore the pre-guest audit policy. Guest submissions use only the function
-- above; all existing admin and organization audit rules remain unchanged.
DROP POLICY tiket_audit_create ON public."AuditLog";
CREATE POLICY tiket_audit_create ON public."AuditLog" FOR INSERT TO tiket_app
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
);
