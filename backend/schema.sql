create table if not exists public.doctor (
  id int primary key default 1 check (id = 1),
  data jsonb not null default '{}'
);
create table if not exists public.visits (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  visit_date date not null,
  patient_name text not null,
  diagnosis text not null default '',
  record jsonb not null
);
-- The browser accesses these tables through the FastAPI service only.
alter table public.doctor enable row level security;
alter table public.visits enable row level security;
revoke all on table public.doctor, public.visits from anon, authenticated;
grant select, insert, update on table public.doctor to service_role;
grant select, insert on table public.visits to service_role;

-- Reversible removal. The API only needs to change the visibility timestamp.
alter table public.visits add column if not exists trashed_at timestamptz;
grant update (trashed_at) on table public.visits to service_role;
