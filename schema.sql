create table if not exists public.flow_requests (
  id uuid primary key,
  payload jsonb not null
);
alter table public.flow_requests enable row level security;
revoke all on public.flow_requests from public;
-- For Supabase, use the server-side owner connection. No browser access policies.
