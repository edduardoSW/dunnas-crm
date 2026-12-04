alter table public.strategic_analyses add column if not exists sources jsonb not null default '[]'::jsonb;
alter table public.strategic_analyses add column if not exists grounded_searches integer not null default 0;
