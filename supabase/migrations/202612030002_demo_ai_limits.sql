create table if not exists public.demo_ai_limits(
  visitor_key text primary key,
  day date not null default current_date,
  day_count integer not null default 0,
  month_key text not null default to_char(current_date,'YYYY-MM'),
  month_count integer not null default 0,
  in_flight integer not null default 0,
  updated_at timestamptz not null default now()
);
create table if not exists public.demo_ai_cache(
  cache_key text primary key,
  action text not null,
  content text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
alter table public.demo_ai_limits enable row level security;
alter table public.demo_ai_cache enable row level security;
revoke all on public.demo_ai_limits, public.demo_ai_cache from anon, authenticated;
grant all on public.demo_ai_limits, public.demo_ai_cache to service_role;
create or replace function public.reserve_demo_ai(p_visitor text) returns jsonb language plpgsql security definer set search_path=public as $$
declare r public.demo_ai_limits; d integer; m integer;
begin
  if p_visitor is null or length(p_visitor)<16 then raise exception 'Identificador de visitante inválido'; end if;
  insert into demo_ai_limits(visitor_key) values(p_visitor) on conflict(visitor_key) do nothing;
  select * into r from demo_ai_limits where visitor_key=p_visitor for update;
  if r.day<>current_date then update demo_ai_limits set day=current_date,day_count=0,in_flight=0,updated_at=now() where visitor_key=p_visitor; r.day_count=0;r.in_flight=0;end if;
  if r.month_key<>to_char(current_date,'YYYY-MM') then update demo_ai_limits set month_key=to_char(current_date,'YYYY-MM'),month_count=0,updated_at=now() where visitor_key=p_visitor; r.month_count=0;end if;
  select coalesce(sum(day_count),0),coalesce(sum(month_count),0) into d,m from demo_ai_limits where day=current_date or month_key=to_char(current_date,'YYYY-MM');
  if r.day_count>=10 or r.month_count>=100 or d>=1000 or m>=5000 or r.in_flight>=2 then return jsonb_build_object('allowed',false); end if;
  update demo_ai_limits set day_count=day_count+1,month_count=month_count+1,in_flight=in_flight+1,updated_at=now() where visitor_key=p_visitor returning * into r;
  return jsonb_build_object('allowed',true,'day_count',r.day_count,'month_count',r.month_count);
end $$;
create or replace function public.release_demo_ai(p_visitor text) returns void language sql security definer set search_path=public as $$ update demo_ai_limits set in_flight=greatest(0,in_flight-1),updated_at=now() where visitor_key=p_visitor $$;
revoke all on function public.reserve_demo_ai(text),public.release_demo_ai(text) from public,anon,authenticated;
grant execute on function public.reserve_demo_ai(text),public.release_demo_ai(text) to service_role;
