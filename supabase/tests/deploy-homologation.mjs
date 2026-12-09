import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";

export const project = "mpjkmdxqpqqnulxeplfw";

export function homologationDatabaseUrl(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error("Invalid homologation database URI.");
  }
  const direct = url.hostname === `db.${project}.supabase.co` && url.username === "postgres";
  const pooled = /^aws-\d+-[a-z0-9-]+\.pooler\.supabase\.com$/.test(url.hostname)
    && url.username === `postgres.${project}`;
  if (!(direct || pooled) || !["postgresql:", "postgres:"].includes(url.protocol)
    || (url.port && url.port !== "5432") || !url.password || url.pathname !== "/postgres") {
    throw new Error("The URI must target the dedicated Supabase homologation project using the session port.");
  }
  url.search = "";
  url.hash = "";
  url.searchParams.set("sslmode", "verify-full");
  url.searchParams.set("sslrootcert", "/etc/ssl/certs/ca-certificates.crt");
  return url.href;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const connection = homologationDatabaseUrl(process.env.FIN_HOMOLOG_DATABASE_URL);
  // GitHub's mask covers the original secret. Mask the normalized URI as well.
  if (process.env.GITHUB_ACTIONS === "true") process.stdout.write(`::add-mask::${connection}\n`);
  // The CLI rebuilds the PostgreSQL URI before connecting and may drop TLS query parameters.
  const env = {...process.env, PGSSLMODE:"verify-full", PGSSLROOTCERT:"/etc/ssl/certs/ca-certificates.crt"};
  const migration = spawnSync("supabase", ["db", "push", "--db-url", connection, "--yes"], {env, stdio:"inherit"});
  if (migration.status !== 0) process.exit(migration.status || 1);
  const check = spawnSync("psql", ["-X", "--dbname", connection, "-v", "ON_ERROR_STOP=1", "-f", "supabase/tests/finance_isolation.sql"], {env, stdio:"inherit"});
  if (check.status !== 0) process.exit(check.status || 1);
  console.log("::notice::Homologation migrations applied and synthetic isolation tests passed.");
}
