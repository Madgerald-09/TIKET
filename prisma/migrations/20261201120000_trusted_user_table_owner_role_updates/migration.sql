CREATE OR REPLACE FUNCTION tiket_security.guard_system_role() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog, tiket_security
AS $$
BEGIN
  IF NEW."systemRole"::text <> 'USER'
    AND session_user NOT IN ('tiket_migrator', 'tiket', 'postgres')
    AND current_user <> 'tiket_rls_owner'
    AND NOT EXISTS (
      SELECT 1
      FROM pg_catalog.pg_class AS user_table
      WHERE user_table.oid = 'public."User"'::pg_catalog.regclass
        AND pg_catalog.pg_has_role(session_user, user_table.relowner, 'MEMBER')
    )
  THEN
    RAISE EXCEPTION 'systemRole can only be changed by the controlled migration/admin connection' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END
$$;

ALTER FUNCTION tiket_security.guard_system_role() OWNER TO tiket_rls_owner;
