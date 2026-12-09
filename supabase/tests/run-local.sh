#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
container=$(docker run -d --rm --network none -e POSTGRES_HOST_AUTH_METHOD=trust postgres:17-bookworm -c wal_level=logical)
trap 'docker stop "$container" >/dev/null' EXIT
db() { docker exec -i "$container" psql -X -U postgres -v ON_ERROR_STOP=1 "$@"; }
for attempt in {1..30}; do
  if docker logs "$container" 2>&1 | grep -F "PostgreSQL init process complete" >/dev/null && docker exec "$container" pg_isready -U postgres >/dev/null; then break; fi
  sleep 1
done
db <<'SQL'
create role anon;
create role authenticated;
create schema auth;
create table auth.users(id uuid primary key, email text);
create function auth.uid() returns uuid language sql stable
as $$select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid$$;
grant usage on schema auth to authenticated, anon;
create publication supabase_realtime;
SQL
for migration in supabase/migrations/*.sql; do
  printf 'Applying %s\n' "$migration"
  db < "$migration"
done
db < supabase/tests/finance_isolation.sql
