\set ON_ERROR_STOP on
begin;

select gen_random_uuid() as owner, gen_random_uuid() as outsider \gset
insert into auth.users (id, email) values
  (:'owner', :'owner' || '@example.invalid'),
  (:'outsider', :'outsider' || '@example.invalid');

set local role anon;
do $$
begin
  if has_table_privilege('public.finance_state', 'SELECT')
     or has_table_privilege('public.finance_month_snapshots', 'SELECT')
     or has_table_privilege('public.finance_state_history', 'SELECT')
     or has_table_privilege('public.finance_month_snapshot_history', 'INSERT') then
    raise exception 'Anonymous access to finance data';
  end if;
end
$$;
reset role;

select set_config('request.jwt.claim.sub', :'owner', true);
select set_config('request.jwt.claims', json_build_object('sub', :'owner', 'role', 'authenticated')::text, true);
set local role authenticated;
insert into public.finance_state(id, user_id, payload)
  values (auth.uid()::text, auth.uid(), '{"fixture":true}');
update public.finance_state set payload = '{"fixture":true,"amount":12.34}' where user_id = auth.uid();
insert into public.finance_month_snapshots(user_id, month, payload, source_updated_at)
  values (auth.uid(), 'Janeiro 2027', '{"fixture":true}', '2027-01-01');
update public.finance_month_snapshots
  set source_updated_at = '2027-01-02'
  where user_id = auth.uid() and month = 'Janeiro 2027' and source_updated_at = '2027-01-01';
insert into public.finance_month_snapshot_history(user_id, month, payload, source_updated_at)
  values (auth.uid(), 'Janeiro 2027', '{"fixture":true}', '2027-01-02');
do $$
begin
  if (select count(*) from public.finance_state where user_id = auth.uid()) != 1
    or (select count(*) from public.finance_state_history where user_id = auth.uid()) != 2
    or not exists (select 1 from public.finance_month_snapshots where user_id = auth.uid() and source_updated_at = '2027-01-02')
    or (select count(*) from public.finance_month_snapshot_history where user_id = auth.uid()) != 1 then
    raise exception 'Owner could not persist and read all expected records';
  end if;
  if has_table_privilege('public.finance_month_snapshot_history', 'UPDATE')
     or has_table_privilege('public.finance_month_snapshot_history', 'DELETE') then
    raise exception 'Monthly history permits mutation';
  end if;
end
$$;
reset role;

select set_config('audit.owner', :'owner', true);
select set_config('request.jwt.claim.sub', :'outsider', true);
select set_config('request.jwt.claims', json_build_object('sub', :'outsider', 'role', 'authenticated')::text, true);
set local role authenticated;
do $$
declare owner uuid := current_setting('audit.owner')::uuid;
begin
  if exists (select 1 from public.finance_state where user_id = owner)
    or exists (select 1 from public.finance_state_history where user_id = owner)
    or exists (select 1 from public.finance_month_snapshots where user_id = owner)
    or exists (select 1 from public.finance_month_snapshot_history where user_id = owner) then
    raise exception 'Cross-account read succeeded';
  end if;
  update public.finance_state set payload = '{}' where user_id = owner;
  if found then raise exception 'Cross-account update succeeded'; end if;
  begin
    insert into public.finance_month_snapshot_history(user_id, month, payload)
      values (owner, 'Fevereiro 2027', '{}');
    raise exception 'Cross-account insert succeeded';
  exception when insufficient_privilege then
    null;
  end;
end
$$;
rollback;
\echo Finance schema and isolation verified with rolled-back synthetic fixtures
