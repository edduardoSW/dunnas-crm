alter table public.calendar_connections drop constraint if exists calendar_connections_user_id_fkey;
alter table public.calendar_connections add constraint calendar_connections_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade;
alter table public.calendar_oauth_states drop constraint if exists calendar_oauth_states_user_id_fkey;
alter table public.calendar_oauth_states add constraint calendar_oauth_states_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade;

create table public.calendar_demo_events(
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  calendar_id text not null,
  event_id text not null,
  customer_name text not null,
  start_at timestamptz not null,
  end_at timestamptz not null,
  status text not null default 'Agendado',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(owner_id,event_id)
);
alter table public.calendar_demo_events enable row level security;
revoke all on public.calendar_demo_events from anon, authenticated;
grant all on public.calendar_demo_events to service_role;
