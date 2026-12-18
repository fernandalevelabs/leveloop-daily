-- Pega esto en Supabase > SQL Editor y dale Run (una sola vez).
create table if not exists app_state (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
alter table app_state enable row level security;
