-- INSERT ... RETURNING evaluates SELECT policies on the candidate row. Keep
-- this policy row-local so the signed request capability can authorize that
-- candidate before it is visible to a lookup inside registration_access().
DROP POLICY tiket_registration_read ON public."Registration";
CREATE POLICY tiket_registration_read ON public."Registration" FOR SELECT TO tiket_app USING (
  tiket_security.has_org_role("organizationId")
  OR ("userId" IS NOT NULL AND "userId" = tiket_security.actor_id())
  OR ("userId" IS NULL AND "reference" = tiket_security.context()->>'registrationReference')
  OR ("idempotencyKey" IS NOT NULL AND "idempotencyKey" = tiket_security.context()->>'idempotencyKey')
);
