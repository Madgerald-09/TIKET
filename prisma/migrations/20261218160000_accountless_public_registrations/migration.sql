-- Public attendees use a booking reference and contact details; customer
-- accounts are not required. Keep the platform admin login and roles intact.
DROP POLICY IF EXISTS tiket_registration_create ON public."Registration";
CREATE POLICY tiket_registration_create ON public."Registration"
FOR INSERT TO tiket_app WITH CHECK (
  (
    ("userId" IS NULL OR "userId" = tiket_security.actor_id())
    AND tiket_security.public_event("eventId")
    AND "idempotencyKey" = tiket_security.context()->>'idempotencyKey'
  )
  OR tiket_security.has_org_role("organizationId", ARRAY['CHURCH_ADMIN'])
);

