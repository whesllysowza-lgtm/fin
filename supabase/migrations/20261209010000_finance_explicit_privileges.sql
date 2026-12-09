-- Explicit access grants are required on new projects that do not grant
-- public-schema tables to API roles automatically.
revoke all on public.finance_state,
  public.finance_state_history,
  public.finance_month_snapshots,
  public.finance_month_snapshot_history
  from public, anon, authenticated;

grant select, insert, update on public.finance_state, public.finance_month_snapshots to authenticated;
grant select on public.finance_state_history to authenticated;
grant select, insert on public.finance_month_snapshot_history to authenticated;
grant usage on sequence public.finance_month_snapshot_history_id_seq to authenticated;

alter policy "Users can read their monthly snapshots" on public.finance_month_snapshots to authenticated;
alter policy "Users can insert their monthly snapshots" on public.finance_month_snapshots to authenticated;
alter policy "Users can update their monthly snapshots" on public.finance_month_snapshots to authenticated;
alter policy "Users can read their monthly snapshot history" on public.finance_month_snapshot_history to authenticated;
alter policy "Users can append their monthly snapshot history" on public.finance_month_snapshot_history to authenticated;
alter policy "finance_state_history_user_read" on public.finance_state_history to authenticated;

revoke execute on function public.set_finance_month_snapshots_updated_at() from public, anon, authenticated;
revoke execute on function public.prevent_finance_month_snapshot_history_mutation() from public, anon, authenticated;
do $$
begin
  if to_regprocedure('public.claim_legacy_finance_state()') is not null then
    revoke execute on function public.claim_legacy_finance_state() from public, anon, authenticated;
  end if;
end
$$;
