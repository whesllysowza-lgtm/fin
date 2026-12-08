-- Optional AI quota. NOT applied until owner approves cloud costs.
create table if not exists public.batata_ai_quota (
  day date not null,
  user_id uuid not null,
  requests integer not null default 0 check(requests>=0),
  primary key(day,user_id)
);
alter table public.batata_ai_quota enable row level security;
revoke all on public.batata_ai_quota from public,anon,authenticated;
create or replace function public.reserve_batata_ai(p_user uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare d date := (now() at time zone 'UTC')::date;
begin
 if p_user is null then return false; end if;
 perform pg_advisory_xact_lock(870193);
 if (select coalesce(sum(requests),0) from public.batata_ai_quota where day=d)>=100 then return false; end if;
 if (select coalesce(max(requests),0) from public.batata_ai_quota where day=d and user_id=p_user)>=20 then return false; end if;
 insert into public.batata_ai_quota(day,user_id,requests) values(d,p_user,1)
 on conflict(day,user_id) do update set requests=public.batata_ai_quota.requests+1;
 return true;
end;
$$;
revoke all on function public.reserve_batata_ai(uuid) from public,anon,authenticated;
grant execute on function public.reserve_batata_ai(uuid) to service_role;
