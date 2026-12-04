alter table public.calendar_demo_events add column if not exists summary text;
alter table public.calendar_demo_events add column if not exists description text;
alter table public.calendar_demo_events add column if not exists location text;
alter table public.calendar_demo_events add column if not exists all_day boolean not null default false;
