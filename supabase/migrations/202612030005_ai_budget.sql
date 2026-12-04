create table if not exists public.ai_budget_limits (
  id boolean primary key default true check (id), monthly_token_limit integer not null default 100000,
  monthly_cost_limit numeric(14,8) not null default 50, concurrent_limit integer not null default 2
);
insert into public.ai_budget_limits(id) values (true) on conflict (id) do nothing;
create table if not exists public.ai_budget_usage (
  month date primary key, reserved_tokens integer not null default 0, total_tokens integer not null default 0,
  estimated_cost numeric(14,8) not null default 0, reserved_cost numeric(14,8) not null default 0, active_requests integer not null default 0
);
alter table public.ai_budget_limits enable row level security;
alter table public.ai_budget_usage enable row level security;
revoke all on public.ai_budget_limits, public.ai_budget_usage from public, anon, authenticated;
create or replace function public.reserve_ai_budget(p_estimate integer, p_cost numeric) returns boolean language plpgsql security definer set search_path=public as $$
declare lim ai_budget_limits; used ai_budget_usage; current_month date := date_trunc('month', current_date)::date;
begin
 select * into lim from ai_budget_limits where id=true; insert into ai_budget_usage(month) values(current_month) on conflict(month) do nothing;
 select * into used from ai_budget_usage where month=current_month for update;
 if used.active_requests >= lim.concurrent_limit or used.reserved_tokens + greatest(p_estimate,0) > lim.monthly_token_limit or used.estimated_cost + used.reserved_cost + greatest(p_cost,0) > lim.monthly_cost_limit then return false; end if;
 update ai_budget_usage set reserved_tokens=reserved_tokens+greatest(p_estimate,0),reserved_cost=reserved_cost+greatest(p_cost,0),active_requests=active_requests+1 where month=current_month; return true;
end $$;
create or replace function public.release_ai_budget(p_tokens integer, p_cost numeric) returns void language plpgsql security definer set search_path=public as $$
begin update ai_budget_usage set reserved_tokens=greatest(0,reserved_tokens-greatest(coalesce(p_tokens,0),0)),reserved_cost=greatest(0,reserved_cost-greatest(coalesce(p_cost,0),0)),total_tokens=total_tokens+greatest(coalesce(p_tokens,0),0),estimated_cost=estimated_cost+greatest(coalesce(p_cost,0),0),active_requests=greatest(0,active_requests-1) where month=date_trunc('month', current_date)::date; end $$;
revoke all on function public.reserve_ai_budget(integer,numeric), public.release_ai_budget(integer,numeric) from public, anon, authenticated;
grant execute on function public.reserve_ai_budget(integer,numeric), public.release_ai_budget(integer,numeric) to service_role;
