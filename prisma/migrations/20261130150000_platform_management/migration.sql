-- Platform management is deliberately exposed through narrow, audited functions.
-- Runtime app roles remain unable to alter arbitrary roles or bypass RLS.
CREATE TABLE "PlatformSetting" (
  "key" TEXT NOT NULL,
  "value" JSONB NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedById" TEXT,
  CONSTRAINT "PlatformSetting_pkey" PRIMARY KEY ("key"),
  CONSTRAINT "PlatformSetting_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES public."User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

ALTER TABLE public."PlatformSetting" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."PlatformSetting" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public."PlatformSetting" TO tiket_app;
CREATE POLICY tiket_platform_setting_read ON public."PlatformSetting" FOR SELECT TO tiket_app USING (tiket_security.is_super_admin());
CREATE POLICY tiket_platform_setting_write ON public."PlatformSetting" FOR ALL TO tiket_app USING (tiket_security.is_super_admin()) WITH CHECK (tiket_security.is_super_admin() AND "updatedById" = tiket_security.actor_id());

CREATE OR REPLACE FUNCTION tiket_security.guard_system_role() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog, tiket_security
AS $$
BEGIN
  IF NEW."systemRole"::text <> 'USER' AND session_user NOT IN ('tiket_migrator', 'tiket', 'postgres') AND current_user <> 'tiket_rls_owner' THEN
    RAISE EXCEPTION 'systemRole can only be changed by the controlled migration/admin connection' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END
$$;
ALTER FUNCTION tiket_security.guard_system_role() OWNER TO tiket_rls_owner;

CREATE OR REPLACE FUNCTION tiket_security.set_platform_administrator(target_email text, grant_access boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, tiket_security, public
AS $$
DECLARE target_id text; existing_role "SystemRole";
BEGIN
  IF NOT tiket_security.is_super_admin() THEN RAISE EXCEPTION 'platform administrator required' USING ERRCODE = '42501'; END IF;
  SELECT id, "systemRole" INTO target_id, existing_role FROM public."User" WHERE lower(email) = lower(trim(target_email));
  IF target_id IS NULL THEN RAISE EXCEPTION 'No user exists with that email address' USING ERRCODE = 'P0002'; END IF;
  IF NOT grant_access AND existing_role = 'SUPER_ADMIN' AND (SELECT count(*) FROM public."User" WHERE "systemRole" = 'SUPER_ADMIN') <= 1 THEN
    RAISE EXCEPTION 'At least one platform administrator must remain' USING ERRCODE = '23514';
  END IF;
  UPDATE public."User" SET "systemRole" = CASE WHEN grant_access THEN 'SUPER_ADMIN'::"SystemRole" ELSE 'USER'::"SystemRole" END WHERE id = target_id;
END
$$;
ALTER FUNCTION tiket_security.set_platform_administrator(text, boolean) OWNER TO tiket_rls_owner;
GRANT EXECUTE ON FUNCTION tiket_security.set_platform_administrator(text, boolean) TO tiket_app;

CREATE OR REPLACE FUNCTION tiket_security.assign_organization_member(org_id text, target_email text, desired_role "MembershipRole") RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, tiket_security, public
AS $$
DECLARE target_id text;
BEGIN
  IF NOT (tiket_security.is_super_admin() OR tiket_security.has_org_role(org_id, ARRAY['CHURCH_ADMIN'])) THEN
    RAISE EXCEPTION 'church administrator required' USING ERRCODE = '42501';
  END IF;
  SELECT id INTO target_id FROM public."User" WHERE lower(email) = lower(trim(target_email));
  IF target_id IS NULL THEN RAISE EXCEPTION 'Ask the staff member to create a TIKET account first' USING ERRCODE = 'P0002'; END IF;
  INSERT INTO public."OrganizationMember" (id, "organizationId", "userId", role, status, "updatedAt")
  VALUES (concat('mem_', replace(gen_random_uuid()::text, '-', '')), org_id, target_id, desired_role, 'ACTIVE', now())
  ON CONFLICT ("organizationId", "userId") DO UPDATE SET role = EXCLUDED.role, status = 'ACTIVE', "updatedAt" = now();
  RETURN target_id;
END
$$;
ALTER FUNCTION tiket_security.assign_organization_member(text, text, "MembershipRole") OWNER TO tiket_rls_owner;
GRANT EXECUTE ON FUNCTION tiket_security.assign_organization_member(text, text, "MembershipRole") TO tiket_app;

DROP POLICY IF EXISTS tiket_org_read ON public."Organization";
CREATE POLICY tiket_org_read ON public."Organization" FOR SELECT TO tiket_app USING (status = 'VERIFIED' OR tiket_security.has_org_role(id) OR tiket_security.is_super_admin());
DROP POLICY IF EXISTS tiket_member_read ON public."OrganizationMember";
CREATE POLICY tiket_member_read ON public."OrganizationMember" FOR SELECT TO tiket_app USING ("userId" = tiket_security.actor_id() OR tiket_security.has_org_role("organizationId", ARRAY['CHURCH_ADMIN']) OR tiket_security.is_super_admin());
