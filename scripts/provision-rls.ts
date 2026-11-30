import "dotenv/config";
import { Pool } from "pg";
import { securePostgresConnectionString } from "../src/lib/postgres-connection.ts";

const connectionString = process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL;
const signingSecret = process.env.TIKET_RLS_SECRET;
const appPassword = process.env.TIKET_APP_DB_PASSWORD;
const authPassword = process.env.TIKET_AUTH_DB_PASSWORD;

if (!connectionString) throw new Error("MIGRATION_DATABASE_URL is required for RLS provisioning.");
if (!signingSecret || signingSecret.length < 32) throw new Error("TIKET_RLS_SECRET must contain at least 32 characters.");
if (!appPassword || appPassword.length < 24 || !authPassword || authPassword.length < 24) throw new Error("Set separate TIKET_APP_DB_PASSWORD and TIKET_AUTH_DB_PASSWORD values of at least 24 characters.");
if (appPassword.includes("\0") || authPassword.includes("\0")) throw new Error("Database passwords may not contain null bytes.");

function quoteLiteral(value: string) {
  return `'${value.replaceAll("'", "''")}'`;
}

const pool = new Pool({ connectionString: securePostgresConnectionString(connectionString), max: 1, connectionTimeoutMillis: 10_000, idleTimeoutMillis: 30_000, keepAlive: true });
try {
  await pool.query(`ALTER ROLE tiket_app LOGIN NOBYPASSRLS PASSWORD ${quoteLiteral(appPassword)}`);
  await pool.query(`ALTER ROLE tiket_auth LOGIN NOBYPASSRLS PASSWORD ${quoteLiteral(authPassword)}`);
  await pool.query(
    `INSERT INTO tiket_security.rls_secret (id, secret) VALUES (1, $1)
     ON CONFLICT (id) DO UPDATE SET secret = EXCLUDED.secret, created_at = now()`,
    [signingSecret],
  );

  const checks = await pool.query<{
    rolname: string;
    rolsuper: boolean;
    rolbypassrls: boolean;
    owns_public_relations: boolean;
    member_of_rls_owner: boolean;
    can_truncate_registrations: boolean;
    can_read_rls_secret: boolean;
  }>(`SELECT r.rolname, r.rolsuper, r.rolbypassrls,
      EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relowner = r.oid) AS owns_public_relations,
      pg_has_role(r.oid, 'tiket_rls_owner', 'MEMBER') AS member_of_rls_owner,
      has_table_privilege(r.rolname, 'public."Registration"', 'TRUNCATE') AS can_truncate_registrations,
      has_table_privilege(r.rolname, 'tiket_security.rls_secret', 'SELECT') AS can_read_rls_secret
    FROM pg_roles r WHERE r.rolname IN ('tiket_app', 'tiket_auth') ORDER BY r.rolname`);
  if (checks.rowCount !== 2) throw new Error("Expected both restricted runtime roles to exist.");
  for (const role of checks.rows) {
    if (role.rolsuper || role.rolbypassrls || role.owns_public_relations || role.member_of_rls_owner || role.can_truncate_registrations || role.can_read_rls_secret) {
      throw new Error(`RLS role privilege audit failed for ${role.rolname}.`);
    }
  }
  console.log("RLS signing key provisioned; app/auth roles are non-superuser, NOBYPASSRLS, non-owner, and least-privilege checked.");
} finally {
  await pool.end();
}
