-- Application and authentication connections must not be database owners or superusers.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'tiket_app') THEN CREATE ROLE tiket_app LOGIN NOBYPASSRLS; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'tiket_auth') THEN CREATE ROLE tiket_auth LOGIN NOBYPASSRLS; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'tiket_rls_owner') THEN CREATE ROLE tiket_rls_owner NOLOGIN BYPASSRLS; END IF;
END $$;

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA public;
CREATE SCHEMA IF NOT EXISTS tiket_security;
GRANT USAGE, CREATE ON SCHEMA tiket_security TO tiket_rls_owner;
REVOKE ALL ON SCHEMA tiket_security FROM PUBLIC;
CREATE TABLE tiket_security.rls_secret (
  id integer PRIMARY KEY CHECK (id = 1),
  secret text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON ALL TABLES IN SCHEMA tiket_security FROM PUBLIC, tiket_app, tiket_auth;
ALTER TABLE tiket_security.rls_secret OWNER TO tiket_rls_owner;
GRANT USAGE ON SCHEMA tiket_security TO tiket_app;

CREATE OR REPLACE FUNCTION tiket_security.context() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = pg_catalog, tiket_security
AS $$
DECLARE payload text; supplied text; key_value text;
BEGIN
  payload := current_setting('tiket.context', true);
  supplied := current_setting('tiket.context_sig', true);
  IF payload IS NULL OR supplied IS NULL OR length(payload) > 2048 THEN RETURN '{}'::jsonb; END IF;
  SELECT secret INTO key_value FROM tiket_security.rls_secret WHERE id = 1;
  IF key_value IS NULL OR supplied <> encode(public.hmac(convert_to(payload, 'UTF8'), convert_to(key_value, 'UTF8'), 'sha256'), 'hex') THEN RETURN '{}'::jsonb; END IF;
  RETURN payload::jsonb;
EXCEPTION WHEN OTHERS THEN
  RETURN '{}'::jsonb;
END;
$$;

CREATE OR REPLACE FUNCTION tiket_security.actor_id() RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, tiket_security
AS $$ SELECT nullif(tiket_security.context()->>'actorId', '') $$;

CREATE OR REPLACE FUNCTION tiket_security.is_super_admin() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, tiket_security, public
AS $$ SELECT EXISTS (SELECT 1 FROM public."User" u WHERE u.id = tiket_security.actor_id() AND u."systemRole" = 'SUPER_ADMIN') $$;

CREATE OR REPLACE FUNCTION tiket_security.has_org_role(org_id text, allowed_roles text[] DEFAULT NULL) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, tiket_security, public
AS $$
  SELECT tiket_security.is_super_admin() OR EXISTS (
    SELECT 1 FROM public."OrganizationMember" m
    WHERE m."organizationId" = org_id AND m."userId" = tiket_security.actor_id() AND m.status = 'ACTIVE'
      AND (allowed_roles IS NULL OR m.role::text = ANY(allowed_roles))
  )
$$;

CREATE OR REPLACE FUNCTION tiket_security.public_event(event_id text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, tiket_security, public
AS $$ SELECT EXISTS (SELECT 1 FROM public."Event" e JOIN public."Organization" o ON o.id = e."organizationId" WHERE e.id = event_id AND e.status = 'PUBLISHED' AND o.status = 'VERIFIED') $$;

CREATE OR REPLACE FUNCTION tiket_security.organization_pending(org_id text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, tiket_security, public
AS $$ SELECT EXISTS (SELECT 1 FROM public."Organization" o WHERE o.id = org_id AND o.status = 'PENDING_VERIFICATION') $$;

CREATE OR REPLACE FUNCTION tiket_security.org_for_event(event_id text, org_id text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, tiket_security, public
AS $$ SELECT EXISTS (SELECT 1 FROM public."Event" e WHERE e.id = event_id AND e."organizationId" = org_id) $$;

CREATE OR REPLACE FUNCTION tiket_security.registration_access(registration_id text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, tiket_security, public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public."Registration" r
    WHERE r.id = registration_id AND (
      tiket_security.has_org_role(r."organizationId") OR r.reference = tiket_security.context()->>'registrationReference'
      OR r."idempotencyKey" = tiket_security.context()->>'idempotencyKey'
    )
  )
$$;

CREATE OR REPLACE FUNCTION tiket_security.can_manage_registration(registration_id text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, tiket_security, public
AS $$ SELECT EXISTS (SELECT 1 FROM public."Registration" r WHERE r.id = registration_id AND tiket_security.has_org_role(r."organizationId", ARRAY['CHURCH_ADMIN'])) $$;

CREATE OR REPLACE FUNCTION tiket_security.waitlist_access(waitlist_id text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, tiket_security, public
AS $$ SELECT EXISTS (SELECT 1 FROM public."WaitlistEntry" w WHERE w.id = waitlist_id AND (tiket_security.has_org_role(w."organizationId") OR w.reference = tiket_security.context()->>'waitlistReference')) $$;

CREATE OR REPLACE FUNCTION tiket_security.next_waitlist_position(event_id text) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, tiket_security, public
AS $$
DECLARE next_position integer;
BEGIN
  IF NOT tiket_security.public_event(event_id) THEN RAISE EXCEPTION 'Event is not accepting waitlist entries' USING ERRCODE = '42501'; END IF;
  SELECT COALESCE(MAX(position), 0) + 1 INTO next_position FROM public."WaitlistEntry" WHERE "eventId" = event_id;
  RETURN next_position;
END
$$;

CREATE OR REPLACE FUNCTION tiket_security.ticket_access(ticket_id text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, tiket_security, public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public."Ticket" t
    WHERE t.id = ticket_id AND (
      tiket_security.registration_access(t."registrationId") OR t."ticketCode" = tiket_security.context()->>'ticketCode'
    )
  )
$$;

CREATE OR REPLACE FUNCTION tiket_security.org_has_registration(org_id text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, tiket_security, public
AS $$ SELECT EXISTS (SELECT 1 FROM public."Registration" r WHERE r."organizationId" = org_id AND (r.reference = tiket_security.context()->>'registrationReference' OR r."idempotencyKey" = tiket_security.context()->>'idempotencyKey')) $$;

CREATE OR REPLACE FUNCTION tiket_security.org_has_waitlist_entry(org_id text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, tiket_security, public
AS $$ SELECT EXISTS (SELECT 1 FROM public."WaitlistEntry" w WHERE w."organizationId" = org_id AND w.reference = tiket_security.context()->>'waitlistReference') $$;

CREATE OR REPLACE FUNCTION tiket_security.user_visible(target_user_id text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, tiket_security, public
AS $$
  SELECT target_user_id = tiket_security.actor_id() OR tiket_security.is_super_admin() OR EXISTS (
    SELECT 1 FROM public."OrganizationMember" mine JOIN public."OrganizationMember" theirs ON theirs."organizationId" = mine."organizationId"
    WHERE mine."userId" = tiket_security.actor_id() AND mine.status = 'ACTIVE' AND theirs."userId" = target_user_id AND theirs.status = 'ACTIVE'
  )
$$;

CREATE OR REPLACE FUNCTION tiket_security.guard_system_role() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog, tiket_security
AS $$
BEGIN
  IF NEW."systemRole"::text <> 'USER' AND session_user NOT IN ('tiket_migrator', 'tiket', 'postgres') THEN
    RAISE EXCEPTION 'systemRole can only be changed by the controlled migration/admin connection' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER tiket_guard_system_role BEFORE INSERT OR UPDATE OF "systemRole" ON public."User" FOR EACH ROW EXECUTE FUNCTION tiket_security.guard_system_role();

CREATE OR REPLACE FUNCTION tiket_security.guard_organization_status() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog, tiket_security
AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status AND NOT tiket_security.is_super_admin() THEN
    RAISE EXCEPTION 'organization verification status is platform-admin controlled' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER tiket_guard_organization_status BEFORE UPDATE OF status ON public."Organization" FOR EACH ROW EXECUTE FUNCTION tiket_security.guard_organization_status();

CREATE OR REPLACE FUNCTION tiket_security.guard_event_status() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog, tiket_security
AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status AND NOT tiket_security.is_super_admin() THEN
    IF NOT (NEW.status = 'PENDING_APPROVAL' AND tiket_security.has_org_role(NEW."organizationId", ARRAY['CHURCH_ADMIN']))
      AND NOT (NEW.status = 'PUBLISHED' AND OLD.status = 'APPROVED' AND tiket_security.has_org_role(NEW."organizationId", ARRAY['CHURCH_ADMIN'])) THEN
      RAISE EXCEPTION 'event review and status transition is not authorized' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER tiket_guard_event_status BEFORE UPDATE OF status ON public."Event" FOR EACH ROW EXECUTE FUNCTION tiket_security.guard_event_status();

ALTER FUNCTION tiket_security.context() OWNER TO tiket_rls_owner;
ALTER FUNCTION tiket_security.actor_id() OWNER TO tiket_rls_owner;
ALTER FUNCTION tiket_security.is_super_admin() OWNER TO tiket_rls_owner;
ALTER FUNCTION tiket_security.has_org_role(text, text[]) OWNER TO tiket_rls_owner;
ALTER FUNCTION tiket_security.public_event(text) OWNER TO tiket_rls_owner;
ALTER FUNCTION tiket_security.organization_pending(text) OWNER TO tiket_rls_owner;
ALTER FUNCTION tiket_security.org_for_event(text, text) OWNER TO tiket_rls_owner;
ALTER FUNCTION tiket_security.registration_access(text) OWNER TO tiket_rls_owner;
ALTER FUNCTION tiket_security.can_manage_registration(text) OWNER TO tiket_rls_owner;
ALTER FUNCTION tiket_security.waitlist_access(text) OWNER TO tiket_rls_owner;
ALTER FUNCTION tiket_security.next_waitlist_position(text) OWNER TO tiket_rls_owner;
ALTER FUNCTION tiket_security.ticket_access(text) OWNER TO tiket_rls_owner;
ALTER FUNCTION tiket_security.org_has_registration(text) OWNER TO tiket_rls_owner;
ALTER FUNCTION tiket_security.org_has_waitlist_entry(text) OWNER TO tiket_rls_owner;
ALTER FUNCTION tiket_security.user_visible(text) OWNER TO tiket_rls_owner;
ALTER FUNCTION tiket_security.guard_system_role() OWNER TO tiket_rls_owner;
ALTER FUNCTION tiket_security.guard_organization_status() OWNER TO tiket_rls_owner;
ALTER FUNCTION tiket_security.guard_event_status() OWNER TO tiket_rls_owner;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA tiket_security TO tiket_app;

-- The application role receives DML only. In particular, it cannot TRUNCATE,
-- create objects, alter policies, read the signing key, or change system roles.
GRANT USAGE ON SCHEMA public TO tiket_app, tiket_auth;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO tiket_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON "User", "Session", "Account", "Verification", "RateLimit" TO tiket_auth;
GRANT SELECT ON "User" TO tiket_app;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON "User" FROM tiket_app;
REVOKE ALL ON "Session", "Account", "Verification" FROM tiket_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON "RateLimit" TO tiket_app;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON ALL TABLES IN SCHEMA public FROM tiket_app, tiket_auth;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO tiket_rls_owner;
REVOKE ALL ON public."_prisma_migrations" FROM tiket_app, tiket_auth;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO tiket_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE TRUNCATE, REFERENCES, TRIGGER ON TABLES FROM tiket_app;

-- Authentication tables are isolated by SQL grants and are not available to the tenant application role.
ALTER TABLE public."User" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."User" FORCE ROW LEVEL SECURITY;
CREATE POLICY tiket_user_read ON public."User" FOR SELECT TO tiket_app USING (tiket_security.user_visible(id));
CREATE POLICY tiket_auth_user_access ON public."User" FOR ALL TO tiket_auth USING (true) WITH CHECK (true);

-- Tenant and participant data policies. FORCE applies even to table owners; app/auth roles are never owners.
DO $$ DECLARE table_name text; BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'Organization','OrganizationMember','OrganizationVerification','EventCategory','Event','EventApproval','TicketCategory',
    'Registration','RegistrationParticipant','PaymentMethod','Payment','PaymentVerificationDecision','PaymentProof','Ticket',
    'TicketStatusHistory','QRCheckIn','OfflineCheckInRecord','WaitlistEntry','Refund','RefundHistory','Notification','SmsDelivery',
    'CertificateTemplate','Certificate','CertificateVerification','AuditLog'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', table_name);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', table_name);
  END LOOP;
END $$;

CREATE POLICY tiket_org_read ON public."Organization" FOR SELECT TO tiket_app USING (status = 'VERIFIED' OR tiket_security.has_org_role(id));
CREATE POLICY tiket_org_create ON public."Organization" FOR INSERT TO tiket_app WITH CHECK (tiket_security.actor_id() IS NOT NULL AND status = 'PENDING_VERIFICATION' AND "verifiedAt" IS NULL);
CREATE POLICY tiket_org_update ON public."Organization" FOR UPDATE TO tiket_app USING (tiket_security.has_org_role(id, ARRAY['CHURCH_ADMIN'])) WITH CHECK (tiket_security.has_org_role(id, ARRAY['CHURCH_ADMIN']) OR tiket_security.is_super_admin());
CREATE POLICY tiket_org_admin_delete ON public."Organization" FOR DELETE TO tiket_app USING (tiket_security.is_super_admin());

CREATE POLICY tiket_member_read ON public."OrganizationMember" FOR SELECT TO tiket_app USING ("userId" = tiket_security.actor_id() OR tiket_security.has_org_role("organizationId", ARRAY['CHURCH_ADMIN']));
CREATE POLICY tiket_member_create ON public."OrganizationMember" FOR INSERT TO tiket_app WITH CHECK (
  ("userId" = tiket_security.actor_id() AND role = 'CHURCH_ADMIN' AND status = 'ACTIVE' AND tiket_security.organization_pending("organizationId"))
  OR tiket_security.has_org_role("organizationId", ARRAY['CHURCH_ADMIN'])
);
CREATE POLICY tiket_member_update ON public."OrganizationMember" FOR UPDATE TO tiket_app USING (tiket_security.has_org_role("organizationId", ARRAY['CHURCH_ADMIN'])) WITH CHECK (tiket_security.has_org_role("organizationId", ARRAY['CHURCH_ADMIN']));
CREATE POLICY tiket_member_delete ON public."OrganizationMember" FOR DELETE TO tiket_app USING (tiket_security.has_org_role("organizationId", ARRAY['CHURCH_ADMIN']));

CREATE POLICY tiket_org_verification_access ON public."OrganizationVerification" FOR SELECT TO tiket_app USING (tiket_security.has_org_role("organizationId", ARRAY['CHURCH_ADMIN']) OR tiket_security.is_super_admin());
CREATE POLICY tiket_org_verification_insert ON public."OrganizationVerification" FOR INSERT TO tiket_app WITH CHECK (tiket_security.has_org_role("organizationId", ARRAY['CHURCH_ADMIN']));
CREATE POLICY tiket_org_verification_decide ON public."OrganizationVerification" FOR UPDATE TO tiket_app USING (tiket_security.is_super_admin()) WITH CHECK (tiket_security.is_super_admin());

CREATE POLICY tiket_category_read ON public."EventCategory" FOR SELECT TO tiket_app USING (("organizationId" IS NULL AND "isSystem") OR tiket_security.has_org_role("organizationId"));
CREATE POLICY tiket_category_write ON public."EventCategory" FOR INSERT TO tiket_app WITH CHECK (tiket_security.is_super_admin() OR tiket_security.has_org_role("organizationId", ARRAY['CHURCH_ADMIN']));
CREATE POLICY tiket_category_change ON public."EventCategory" FOR UPDATE TO tiket_app USING (tiket_security.is_super_admin() OR tiket_security.has_org_role("organizationId", ARRAY['CHURCH_ADMIN'])) WITH CHECK (tiket_security.is_super_admin() OR tiket_security.has_org_role("organizationId", ARRAY['CHURCH_ADMIN']));
CREATE POLICY tiket_category_delete ON public."EventCategory" FOR DELETE TO tiket_app USING (tiket_security.is_super_admin() OR tiket_security.has_org_role("organizationId", ARRAY['CHURCH_ADMIN']));

CREATE POLICY tiket_event_read ON public."Event" FOR SELECT TO tiket_app USING (tiket_security.public_event(id) OR tiket_security.has_org_role("organizationId"));
CREATE POLICY tiket_event_create ON public."Event" FOR INSERT TO tiket_app WITH CHECK (tiket_security.has_org_role("organizationId", ARRAY['CHURCH_ADMIN']) AND status IN ('DRAFT','PENDING_APPROVAL'));
CREATE POLICY tiket_event_change ON public."Event" FOR UPDATE TO tiket_app USING (tiket_security.has_org_role("organizationId", ARRAY['CHURCH_ADMIN']) OR tiket_security.is_super_admin()) WITH CHECK (tiket_security.has_org_role("organizationId", ARRAY['CHURCH_ADMIN']) OR tiket_security.is_super_admin());
CREATE POLICY tiket_event_delete ON public."Event" FOR DELETE TO tiket_app USING (tiket_security.has_org_role("organizationId", ARRAY['CHURCH_ADMIN']) OR tiket_security.is_super_admin());

CREATE POLICY tiket_event_approval_read ON public."EventApproval" FOR SELECT TO tiket_app USING (tiket_security.has_org_role("eventId"::text) OR tiket_security.is_super_admin());
-- The helper below uses the parent event's organization, avoiding client-provided tenant claims.
CREATE OR REPLACE FUNCTION tiket_security.can_manage_event(event_id text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, tiket_security, public
AS $$ SELECT EXISTS (SELECT 1 FROM public."Event" e WHERE e.id = event_id AND tiket_security.has_org_role(e."organizationId", ARRAY['CHURCH_ADMIN'])) $$;
ALTER FUNCTION tiket_security.can_manage_event(text) OWNER TO tiket_rls_owner;
GRANT EXECUTE ON FUNCTION tiket_security.can_manage_event(text) TO tiket_app;
DROP POLICY tiket_event_approval_read ON public."EventApproval";
CREATE POLICY tiket_event_approval_read ON public."EventApproval" FOR SELECT TO tiket_app USING (tiket_security.can_manage_event("eventId") OR tiket_security.is_super_admin());
CREATE POLICY tiket_event_approval_submit ON public."EventApproval" FOR INSERT TO tiket_app WITH CHECK (tiket_security.can_manage_event("eventId") AND "submittedBy" = tiket_security.actor_id());
CREATE POLICY tiket_event_approval_decide ON public."EventApproval" FOR UPDATE TO tiket_app USING (tiket_security.is_super_admin()) WITH CHECK (tiket_security.is_super_admin());

CREATE POLICY tiket_ticket_category_read ON public."TicketCategory" FOR SELECT TO tiket_app USING (
  (active AND tiket_security.public_event("eventId")) OR tiket_security.can_manage_event("eventId") OR tiket_security.is_super_admin()
);
CREATE POLICY tiket_ticket_category_create ON public."TicketCategory" FOR INSERT TO tiket_app WITH CHECK (tiket_security.can_manage_event("eventId") OR tiket_security.is_super_admin());
CREATE POLICY tiket_ticket_category_change ON public."TicketCategory" FOR UPDATE TO tiket_app USING (tiket_security.can_manage_event("eventId") OR tiket_security.is_super_admin()) WITH CHECK (tiket_security.can_manage_event("eventId") OR tiket_security.is_super_admin());
CREATE POLICY tiket_ticket_category_delete ON public."TicketCategory" FOR DELETE TO tiket_app USING (tiket_security.can_manage_event("eventId") OR tiket_security.is_super_admin());

CREATE POLICY tiket_registration_read ON public."Registration" FOR SELECT TO tiket_app USING (tiket_security.registration_access(id));
CREATE POLICY tiket_registration_create ON public."Registration" FOR INSERT TO tiket_app WITH CHECK (
  (tiket_security.public_event("eventId") AND "idempotencyKey" = tiket_security.context()->>'idempotencyKey')
  OR tiket_security.has_org_role("organizationId", ARRAY['CHURCH_ADMIN'])
);
CREATE POLICY tiket_registration_change ON public."Registration" FOR UPDATE TO tiket_app USING (tiket_security.registration_access(id)) WITH CHECK (tiket_security.registration_access(id));
CREATE POLICY tiket_registration_delete ON public."Registration" FOR DELETE TO tiket_app USING (tiket_security.has_org_role("organizationId", ARRAY['CHURCH_ADMIN']));

CREATE POLICY tiket_participant_read ON public."RegistrationParticipant" FOR SELECT TO tiket_app USING (tiket_security.registration_access("registrationId"));
CREATE POLICY tiket_participant_create ON public."RegistrationParticipant" FOR INSERT TO tiket_app WITH CHECK (tiket_security.registration_access("registrationId"));
CREATE POLICY tiket_participant_change ON public."RegistrationParticipant" FOR UPDATE TO tiket_app USING (tiket_security.registration_access("registrationId")) WITH CHECK (tiket_security.registration_access("registrationId"));
CREATE POLICY tiket_participant_delete ON public."RegistrationParticipant" FOR DELETE TO tiket_app USING (tiket_security.can_manage_registration("registrationId"));

CREATE POLICY tiket_payment_method_read ON public."PaymentMethod" FOR SELECT TO tiket_app USING ((active AND tiket_security.org_has_registration("organizationId")) OR tiket_security.has_org_role("organizationId"));
CREATE POLICY tiket_payment_method_insert ON public."PaymentMethod" FOR INSERT TO tiket_app WITH CHECK (tiket_security.has_org_role("organizationId", ARRAY['CHURCH_ADMIN']));
CREATE POLICY tiket_payment_method_update ON public."PaymentMethod" FOR UPDATE TO tiket_app USING (tiket_security.has_org_role("organizationId", ARRAY['CHURCH_ADMIN'])) WITH CHECK (tiket_security.has_org_role("organizationId", ARRAY['CHURCH_ADMIN']));
CREATE POLICY tiket_payment_method_delete ON public."PaymentMethod" FOR DELETE TO tiket_app USING (tiket_security.has_org_role("organizationId", ARRAY['CHURCH_ADMIN']));

CREATE POLICY tiket_payment_read ON public."Payment" FOR SELECT TO tiket_app USING (tiket_security.registration_access("registrationId"));
CREATE POLICY tiket_payment_create ON public."Payment" FOR INSERT TO tiket_app WITH CHECK (tiket_security.registration_access("registrationId"));
CREATE POLICY tiket_payment_update ON public."Payment" FOR UPDATE TO tiket_app USING (tiket_security.has_org_role("organizationId", ARRAY['CHURCH_ADMIN','PAYMENT_VERIFIER']) OR tiket_security.is_super_admin()) WITH CHECK (tiket_security.has_org_role("organizationId", ARRAY['CHURCH_ADMIN','PAYMENT_VERIFIER']) OR tiket_security.is_super_admin());
CREATE POLICY tiket_payment_delete ON public."Payment" FOR DELETE TO tiket_app USING (tiket_security.has_org_role("organizationId", ARRAY['CHURCH_ADMIN']));

CREATE POLICY tiket_payment_decision_read ON public."PaymentVerificationDecision" FOR SELECT TO tiket_app USING (EXISTS (SELECT 1 FROM public."Payment" p WHERE p.id = "paymentId" AND tiket_security.has_org_role(p."organizationId", ARRAY['CHURCH_ADMIN','PAYMENT_VERIFIER'])) OR tiket_security.is_super_admin());
CREATE POLICY tiket_payment_decision_create ON public."PaymentVerificationDecision" FOR INSERT TO tiket_app WITH CHECK ("actorId" = tiket_security.actor_id() AND (EXISTS (SELECT 1 FROM public."Payment" p WHERE p.id = "paymentId" AND tiket_security.has_org_role(p."organizationId", ARRAY['CHURCH_ADMIN','PAYMENT_VERIFIER'])) OR tiket_security.is_super_admin()));

CREATE POLICY tiket_proof_read ON public."PaymentProof" FOR SELECT TO tiket_app USING (
  "objectKey" = tiket_security.context()->>'proofObjectKey' OR EXISTS (
    SELECT 1 FROM public."Payment" p WHERE p.id = "paymentId" AND tiket_security.has_org_role(p."organizationId", ARRAY['CHURCH_ADMIN','PAYMENT_VERIFIER'])
  ) OR tiket_security.is_super_admin()
);
CREATE POLICY tiket_proof_create ON public."PaymentProof" FOR INSERT TO tiket_app WITH CHECK (EXISTS (SELECT 1 FROM public."Payment" p WHERE p.id = "paymentId" AND tiket_security.registration_access(p."registrationId")));
CREATE POLICY tiket_proof_delete ON public."PaymentProof" FOR DELETE TO tiket_app USING (tiket_security.is_super_admin());

CREATE POLICY tiket_ticket_read ON public."Ticket" FOR SELECT TO tiket_app USING (tiket_security.ticket_access(id) OR tiket_security.can_manage_event("eventId") OR tiket_security.is_super_admin());
CREATE POLICY tiket_ticket_create ON public."Ticket" FOR INSERT TO tiket_app WITH CHECK (tiket_security.registration_access("registrationId"));
CREATE POLICY tiket_ticket_update ON public."Ticket" FOR UPDATE TO tiket_app USING (tiket_security.can_manage_event("eventId") OR tiket_security.is_super_admin()) WITH CHECK (tiket_security.can_manage_event("eventId") OR tiket_security.is_super_admin());
CREATE POLICY tiket_ticket_history_read ON public."TicketStatusHistory" FOR SELECT TO tiket_app USING (tiket_security.ticket_access("ticketId") OR EXISTS (SELECT 1 FROM public."Ticket" t WHERE t.id = "ticketId" AND tiket_security.can_manage_event(t."eventId")) OR tiket_security.is_super_admin());
CREATE POLICY tiket_ticket_history_create ON public."TicketStatusHistory" FOR INSERT TO tiket_app WITH CHECK ("actorId" = tiket_security.actor_id() OR tiket_security.registration_access((SELECT t."registrationId" FROM public."Ticket" t WHERE t.id = "ticketId")));

CREATE POLICY tiket_checkin_read ON public."QRCheckIn" FOR SELECT TO tiket_app USING (tiket_security.has_org_role("organizationId", ARRAY['CHURCH_ADMIN','ENTRANCE_STAFF']) OR tiket_security.is_super_admin());
CREATE POLICY tiket_checkin_create ON public."QRCheckIn" FOR INSERT TO tiket_app WITH CHECK ("staffUserId" = tiket_security.actor_id() AND tiket_security.has_org_role("organizationId", ARRAY['CHURCH_ADMIN','ENTRANCE_STAFF']));
CREATE POLICY tiket_offline_read ON public."OfflineCheckInRecord" FOR SELECT TO tiket_app USING (tiket_security.has_org_role("organizationId", ARRAY['CHURCH_ADMIN','ENTRANCE_STAFF']) OR tiket_security.is_super_admin());
CREATE POLICY tiket_offline_create ON public."OfflineCheckInRecord" FOR INSERT TO tiket_app WITH CHECK ("staffUserId" = tiket_security.actor_id() AND tiket_security.has_org_role("organizationId", ARRAY['CHURCH_ADMIN','ENTRANCE_STAFF']));
CREATE POLICY tiket_offline_update ON public."OfflineCheckInRecord" FOR UPDATE TO tiket_app USING (tiket_security.has_org_role("organizationId", ARRAY['CHURCH_ADMIN','ENTRANCE_STAFF']) OR tiket_security.is_super_admin()) WITH CHECK (tiket_security.has_org_role("organizationId", ARRAY['CHURCH_ADMIN','ENTRANCE_STAFF']) OR tiket_security.is_super_admin());

CREATE POLICY tiket_waitlist_read ON public."WaitlistEntry" FOR SELECT TO tiket_app USING (tiket_security.has_org_role("organizationId") OR "reference" = tiket_security.context()->>'waitlistReference' OR tiket_security.is_super_admin());
CREATE POLICY tiket_waitlist_create ON public."WaitlistEntry" FOR INSERT TO tiket_app WITH CHECK (tiket_security.public_event("eventId"));
CREATE POLICY tiket_waitlist_update ON public."WaitlistEntry" FOR UPDATE TO tiket_app USING (tiket_security.has_org_role("organizationId", ARRAY['CHURCH_ADMIN']) OR "reference" = tiket_security.context()->>'waitlistReference') WITH CHECK (tiket_security.has_org_role("organizationId", ARRAY['CHURCH_ADMIN']) OR "reference" = tiket_security.context()->>'waitlistReference');

CREATE POLICY tiket_refund_read ON public."Refund" FOR SELECT TO tiket_app USING (tiket_security.registration_access("registrationId"));
CREATE POLICY tiket_refund_create ON public."Refund" FOR INSERT TO tiket_app WITH CHECK (tiket_security.registration_access("registrationId"));
CREATE POLICY tiket_refund_update ON public."Refund" FOR UPDATE TO tiket_app USING (tiket_security.has_org_role("organizationId", ARRAY['CHURCH_ADMIN']) OR tiket_security.is_super_admin()) WITH CHECK (tiket_security.has_org_role("organizationId", ARRAY['CHURCH_ADMIN']) OR tiket_security.is_super_admin());
CREATE POLICY tiket_refund_history_read ON public."RefundHistory" FOR SELECT TO tiket_app USING (EXISTS (SELECT 1 FROM public."Refund" r WHERE r.id = "refundId" AND tiket_security.registration_access(r."registrationId")));
CREATE POLICY tiket_refund_history_create ON public."RefundHistory" FOR INSERT TO tiket_app WITH CHECK (EXISTS (SELECT 1 FROM public."Refund" r WHERE r.id = "refundId" AND tiket_security.registration_access(r."registrationId")) AND ("actorId" IS NULL OR "actorId" = tiket_security.actor_id()));

CREATE POLICY tiket_notification_read ON public."Notification" FOR SELECT TO tiket_app USING ("userId" = tiket_security.actor_id() OR tiket_security.has_org_role("organizationId", ARRAY['CHURCH_ADMIN']));
CREATE POLICY tiket_notification_update ON public."Notification" FOR UPDATE TO tiket_app USING ("userId" = tiket_security.actor_id()) WITH CHECK ("userId" = tiket_security.actor_id());
CREATE POLICY tiket_notification_create ON public."Notification" FOR INSERT TO tiket_app WITH CHECK ("userId" = tiket_security.actor_id() OR tiket_security.is_super_admin());
CREATE POLICY tiket_sms_read ON public."SmsDelivery" FOR SELECT TO tiket_app USING (tiket_security.has_org_role("organizationId", ARRAY['CHURCH_ADMIN']) OR tiket_security.is_super_admin());
CREATE POLICY tiket_sms_write ON public."SmsDelivery" FOR INSERT TO tiket_app WITH CHECK (tiket_security.is_super_admin() OR tiket_security.has_org_role("organizationId", ARRAY['CHURCH_ADMIN']));
CREATE POLICY tiket_sms_update ON public."SmsDelivery" FOR UPDATE TO tiket_app USING (tiket_security.is_super_admin() OR tiket_security.has_org_role("organizationId", ARRAY['CHURCH_ADMIN'])) WITH CHECK (tiket_security.is_super_admin() OR tiket_security.has_org_role("organizationId", ARRAY['CHURCH_ADMIN']));

CREATE POLICY tiket_certificate_template_read ON public."CertificateTemplate" FOR SELECT TO tiket_app USING (tiket_security.has_org_role("organizationId", ARRAY['CHURCH_ADMIN']) OR tiket_security.is_super_admin());
CREATE POLICY tiket_certificate_template_write ON public."CertificateTemplate" FOR INSERT TO tiket_app WITH CHECK (tiket_security.has_org_role("organizationId", ARRAY['CHURCH_ADMIN']) OR tiket_security.is_super_admin());
CREATE POLICY tiket_certificate_template_update ON public."CertificateTemplate" FOR UPDATE TO tiket_app USING (tiket_security.has_org_role("organizationId", ARRAY['CHURCH_ADMIN']) OR tiket_security.is_super_admin()) WITH CHECK (tiket_security.has_org_role("organizationId", ARRAY['CHURCH_ADMIN']) OR tiket_security.is_super_admin());
CREATE POLICY tiket_certificate_read ON public."Certificate" FOR SELECT TO tiket_app USING (tiket_security.has_org_role("organizationId", ARRAY['CHURCH_ADMIN']) OR tiket_security.is_super_admin());
CREATE POLICY tiket_certificate_create ON public."Certificate" FOR INSERT TO tiket_app WITH CHECK (tiket_security.has_org_role("organizationId", ARRAY['CHURCH_ADMIN']) AND "issuedById" = tiket_security.actor_id());
CREATE POLICY tiket_certificate_update ON public."Certificate" FOR UPDATE TO tiket_app USING (tiket_security.has_org_role("organizationId", ARRAY['CHURCH_ADMIN']) OR tiket_security.is_super_admin()) WITH CHECK (tiket_security.has_org_role("organizationId", ARRAY['CHURCH_ADMIN']) OR tiket_security.is_super_admin());
CREATE POLICY tiket_certificate_verification_read ON public."CertificateVerification" FOR SELECT TO tiket_app USING (tiket_security.is_super_admin());
-- Certificate verification remains deny-by-default until its capability-checked endpoint is implemented.

CREATE POLICY tiket_audit_read ON public."AuditLog" FOR SELECT TO tiket_app USING (tiket_security.is_super_admin() OR tiket_security.has_org_role("organizationId", ARRAY['CHURCH_ADMIN']));
CREATE POLICY tiket_audit_create ON public."AuditLog" FOR INSERT TO tiket_app WITH CHECK (("actorId" IS NULL OR "actorId" = tiket_security.actor_id()) AND ("organizationId" IS NULL OR tiket_security.has_org_role("organizationId") OR tiket_security.org_has_registration("organizationId") OR tiket_security.org_has_waitlist_entry("organizationId")));

-- Never let the normal authentication service or app role grant itself a platform role.
REVOKE UPDATE ("systemRole") ON public."User" FROM tiket_auth, tiket_app;
