-- Platform-managed event creation and publication run under the internal
-- tenant, so allow system administrators to manage that tenant explicitly.
-- Keep regular organization event rules unchanged.

DROP POLICY tiket_event_read ON public."Event";
CREATE POLICY tiket_event_read ON public."Event" FOR SELECT TO tiket_app
USING (
  tiket_security.public_event(id)
  OR tiket_security.has_org_role("organizationId")
  OR (tiket_security.is_super_admin() AND "organizationId" = 'tiket-platform')
);

DROP POLICY tiket_event_create ON public."Event";
CREATE POLICY tiket_event_create ON public."Event" FOR INSERT TO tiket_app
WITH CHECK (
  (
    tiket_security.has_org_role("organizationId", ARRAY['CHURCH_ADMIN'])
    AND status IN ('DRAFT', 'PENDING_APPROVAL')
  )
  OR (
    tiket_security.is_super_admin()
    AND "organizationId" = 'tiket-platform'
    AND status IN ('DRAFT', 'PUBLISHED')
  )
);

DROP POLICY tiket_event_approval_submit ON public."EventApproval";
CREATE POLICY tiket_event_approval_submit ON public."EventApproval" FOR INSERT TO tiket_app
WITH CHECK (
  "submittedBy" = tiket_security.actor_id()
  AND (
    tiket_security.can_manage_event("eventId")
    OR (
      tiket_security.is_super_admin()
      AND EXISTS (
        SELECT 1 FROM public."Event" e
        WHERE e.id = "eventId" AND e."organizationId" = 'tiket-platform'
      )
    )
  )
);

DROP POLICY tiket_payment_method_read ON public."PaymentMethod";
CREATE POLICY tiket_payment_method_read ON public."PaymentMethod" FOR SELECT TO tiket_app
USING (
  (active AND tiket_security.org_has_registration("organizationId"))
  OR tiket_security.has_org_role("organizationId")
  OR (tiket_security.is_super_admin() AND "organizationId" = 'tiket-platform')
);

DROP POLICY tiket_payment_method_insert ON public."PaymentMethod";
CREATE POLICY tiket_payment_method_insert ON public."PaymentMethod" FOR INSERT TO tiket_app
WITH CHECK (
  tiket_security.has_org_role("organizationId", ARRAY['CHURCH_ADMIN'])
  OR (tiket_security.is_super_admin() AND "organizationId" = 'tiket-platform')
);

DROP POLICY tiket_payment_method_update ON public."PaymentMethod";
CREATE POLICY tiket_payment_method_update ON public."PaymentMethod" FOR UPDATE TO tiket_app
USING (
  tiket_security.has_org_role("organizationId", ARRAY['CHURCH_ADMIN'])
  OR (tiket_security.is_super_admin() AND "organizationId" = 'tiket-platform')
)
WITH CHECK (
  tiket_security.has_org_role("organizationId", ARRAY['CHURCH_ADMIN'])
  OR (tiket_security.is_super_admin() AND "organizationId" = 'tiket-platform')
);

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
