ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'ORGANIZATION_APPLICATION';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'ORGANIZATION_INFO_REQUESTED';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'ORGANIZATION_REVIEW';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'ORGANIZATION_RESPONSE';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'EVENT_REVIEW';

CREATE OR REPLACE FUNCTION tiket_security.is_platform_admin_user(target_user_id text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public."User"
    WHERE id = target_user_id AND "systemRole" = 'SUPER_ADMIN' AND NOT banned
  )
$$;
ALTER FUNCTION tiket_security.is_platform_admin_user(text) OWNER TO tiket_rls_owner;
REVOKE ALL ON FUNCTION tiket_security.is_platform_admin_user(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION tiket_security.is_platform_admin_user(text) TO tiket_app;

CREATE OR REPLACE FUNCTION tiket_security.notification_can_reference_registration(target_organization_id text, target_registration_id text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, tiket_security, public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public."Registration" r
    WHERE r.id = target_registration_id
      AND r."organizationId" = target_organization_id
      AND (
        r.reference = tiket_security.context()->>'registrationReference'
        OR r."idempotencyKey" = tiket_security.context()->>'idempotencyKey'
        OR tiket_security.has_org_role(target_organization_id, ARRAY['CHURCH_ADMIN','PAYMENT_VERIFIER'])
      )
  )
$$;
ALTER FUNCTION tiket_security.notification_can_reference_registration(text, text) OWNER TO tiket_rls_owner;
REVOKE ALL ON FUNCTION tiket_security.notification_can_reference_registration(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION tiket_security.notification_can_reference_registration(text, text) TO tiket_app;

CREATE OR REPLACE FUNCTION tiket_security.notification_is_org_staff(target_user_id text, target_organization_id text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public."OrganizationMember"
    WHERE "userId" = target_user_id
      AND "organizationId" = target_organization_id
      AND status = 'ACTIVE'
      AND role IN ('CHURCH_ADMIN','PAYMENT_VERIFIER')
  )
$$;
ALTER FUNCTION tiket_security.notification_is_org_staff(text, text) OWNER TO tiket_rls_owner;
REVOKE ALL ON FUNCTION tiket_security.notification_is_org_staff(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION tiket_security.notification_is_org_staff(text, text) TO tiket_app;

CREATE OR REPLACE FUNCTION tiket_security.notification_is_registration_contact(target_user_id text, target_organization_id text, target_registration_id text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public."Registration" r
    JOIN public."User" u ON lower(u.email) = lower(r."contactEmail")
    WHERE r.id = target_registration_id
      AND r."organizationId" = target_organization_id
      AND u.id = target_user_id
  )
$$;
ALTER FUNCTION tiket_security.notification_is_registration_contact(text, text, text) OWNER TO tiket_rls_owner;
REVOKE ALL ON FUNCTION tiket_security.notification_is_registration_contact(text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION tiket_security.notification_is_registration_contact(text, text, text) TO tiket_app;

CREATE OR REPLACE FUNCTION tiket_security.notification_recipients_for_registration(target_organization_id text, target_registration_id text)
RETURNS TABLE(user_id text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, tiket_security, public
AS $$
  SELECT DISTINCT m."userId"
  FROM public."OrganizationMember" m
  WHERE m."organizationId" = target_organization_id
    AND m.status = 'ACTIVE'
    AND m.role IN ('CHURCH_ADMIN','PAYMENT_VERIFIER')
    AND tiket_security.notification_can_reference_registration(target_organization_id, target_registration_id)
$$;
ALTER FUNCTION tiket_security.notification_recipients_for_registration(text, text) OWNER TO tiket_rls_owner;
REVOKE ALL ON FUNCTION tiket_security.notification_recipients_for_registration(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION tiket_security.notification_recipients_for_registration(text, text) TO tiket_app;

CREATE POLICY tiket_notification_platform_admin_create
ON public."Notification"
FOR INSERT TO tiket_app
WITH CHECK (
  tiket_security.actor_id() IS NOT NULL
  AND "organizationId" IS NOT NULL
  AND tiket_security.has_org_role("organizationId", ARRAY['CHURCH_ADMIN'])
  AND tiket_security.is_platform_admin_user("userId")
);

CREATE POLICY tiket_notification_registration_staff_create
ON public."Notification"
FOR INSERT TO tiket_app
WITH CHECK (
  "organizationId" IS NOT NULL
  AND data->>'registrationId' IS NOT NULL
  AND tiket_security.notification_is_org_staff("userId", "organizationId")
  AND tiket_security.notification_can_reference_registration("organizationId", data->>'registrationId')
);

CREATE POLICY tiket_notification_registration_contact_create
ON public."Notification"
FOR INSERT TO tiket_app
WITH CHECK (
  "organizationId" IS NOT NULL
  AND data->>'registrationId' IS NOT NULL
  AND tiket_security.has_org_role("organizationId", ARRAY['CHURCH_ADMIN','PAYMENT_VERIFIER'])
  AND tiket_security.notification_is_registration_contact("userId", "organizationId", data->>'registrationId')
);
