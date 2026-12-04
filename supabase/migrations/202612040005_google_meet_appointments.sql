alter table public.appointments add column if not exists google_meet_url text;
alter table public.appointments add column if not exists guest_emails text;
alter table public.appointments add column if not exists guests_confirmed boolean not null default false;
alter table public.calendar_event_links add column if not exists google_meet_url text;
alter table public.calendar_event_links add column if not exists attendees jsonb not null default '[]'::jsonb;
alter table public.calendar_connections add column if not exists google_email text;
alter table public.calendar_connections add column if not exists google_name text;
alter table public.appointments add column if not exists guest_statuses text;
alter table public.calendar_demo_events add column if not exists google_meet_url text;
