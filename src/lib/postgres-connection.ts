const localDatabaseHosts = new Set(["localhost", "127.0.0.1", "::1", "postgres"]);

/** Normalize remote PostgreSQL SSL options without weakening certificate checks. */
export function securePostgresConnectionString(connectionString: string): string {
  let url: URL;
  try {
    url = new URL(connectionString);
  } catch {
    throw new Error("A valid PostgreSQL connection URL is required.");
  }
  if (url.protocol !== "postgres:" && url.protocol !== "postgresql:") {
    throw new Error("The database connection URL must use PostgreSQL.");
  }

  const hostname = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (localDatabaseHosts.has(hostname)) return connectionString;

  const sslmode = url.searchParams.get("sslmode")?.toLowerCase();
  if (sslmode === "disable") {
    throw new Error("Remote PostgreSQL connections must verify TLS certificates.");
  }
  if (sslmode !== "verify-full") url.searchParams.set("sslmode", "verify-full");
  return url.toString();
}
