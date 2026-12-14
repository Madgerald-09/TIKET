-- Prisma creates registrations with INSERT ... RETURNING. PostgreSQL applies
-- the Registration SELECT policy to that returned row before it is visible to
-- the actor-based lookup. The signed idempotency key is a request-scoped
-- capability and safely authorizes returning that row during this transaction.
CREATE OR REPLACE FUNCTION tiket_security.registration_access(registration_id text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, tiket_security, public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public."Registration" r
    WHERE r.id = registration_id AND (
      tiket_security.has_org_role(r."organizationId")
      OR (r."userId" IS NOT NULL AND r."userId" = tiket_security.actor_id())
      OR (r."userId" IS NULL AND r.reference = tiket_security.context()->>'registrationReference')
      OR (r."idempotencyKey" IS NOT NULL AND r."idempotencyKey" = tiket_security.context()->>'idempotencyKey')
    )
  )
$$;
ALTER FUNCTION tiket_security.registration_access(text) OWNER TO tiket_rls_owner;
GRANT EXECUTE ON FUNCTION tiket_security.registration_access(text) TO tiket_app;
