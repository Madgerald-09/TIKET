-- Guests need to read the active receiving instructions for a published event
-- before they can create their first registration. Keep organization-level
-- and inactive payment methods private to their existing authorized readers.
DROP POLICY tiket_payment_method_read ON public."PaymentMethod";

CREATE POLICY tiket_payment_method_read ON public."PaymentMethod"
FOR SELECT TO tiket_app
USING (
  (active AND tiket_security.org_has_registration("organizationId"))
  OR tiket_security.has_org_role("organizationId")
  OR (tiket_security.is_super_admin() AND "organizationId" = 'tiket-platform')
  OR (
    active
    AND "eventId" IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public."Event" e
      WHERE e.id = "PaymentMethod"."eventId"
        AND e."organizationId" = "PaymentMethod"."organizationId"
        AND tiket_security.public_event(e.id)
    )
  )
);
