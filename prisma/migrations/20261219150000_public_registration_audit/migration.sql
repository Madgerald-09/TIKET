-- A first-time guest has no prior organization registration, so the existing
-- audit policy rejects the audit row written immediately after checkout.
-- Permit only the matching registration-submitted audit within the same
-- signed idempotency-key transaction and for a still-public event.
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
    AND EXISTS (
      SELECT 1
      FROM public."Registration" r
      WHERE r.id = "AuditLog"."targetId"
        AND r."organizationId" = "AuditLog"."organizationId"
        AND r."idempotencyKey" = tiket_security.context()->>'idempotencyKey'
        AND tiket_security.public_event(r."eventId")
    )
  )
);
