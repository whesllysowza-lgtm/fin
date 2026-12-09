-- Estado persistente da planilha. A migração de titularidade libera acesso
-- autenticado somente depois de associar cada linha a um usuário.
create table if not exists public.finance_state (
  id text primary key,
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.finance_state enable row level security;
revoke all on table public.finance_state from public, anon, authenticated;
