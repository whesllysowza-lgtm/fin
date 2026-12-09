import test from "node:test";
import assert from "node:assert/strict";
import { homologationDatabaseUrl, project } from "../supabase/tests/deploy-homologation.mjs";

test("administrative connection is limited to homologation with verified TLS", () => {
  const direct = new URL(homologationDatabaseUrl(`postgresql://postgres:fake@db.${project}.supabase.co:5432/postgres?sslmode=disable`));
  assert.equal(direct.searchParams.get("sslmode"), "verify-full");
  assert.equal(direct.searchParams.get("sslrootcert"), "/etc/ssl/certs/ca-certificates.crt");
  assert.doesNotThrow(() => homologationDatabaseUrl(`postgresql://postgres.${project}:fake@aws-0-sa-east-1.pooler.supabase.com:5432/postgres`));
  assert.throws(() => homologationDatabaseUrl("postgresql://postgres:fake@db.wtljuwxyuamuhnhbfbgz.supabase.co/postgres"));
  assert.throws(() => homologationDatabaseUrl(`postgresql://postgres.production:fake@aws-0-sa-east-1.pooler.supabase.com/postgres`));
  assert.throws(() => homologationDatabaseUrl(`postgresql://postgres.${project}:fake@aws-0-sa-east-1.pooler.supabase.com:6543/postgres`));
  assert.throws(() => homologationDatabaseUrl(`postgresql://postgres.${project}:fake@aws-0-sa-east-1.pooler.supabase.com.example.invalid/postgres`));
});
