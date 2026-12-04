create table if not exists public.marketing_integrations (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id) on delete cascade,
  provider text not null check (provider in ('instagram','meta_ads','ga4','search_console','google_ads')),
  status text not null default 'disconnected', tokens_encrypted text, config jsonb not null default '{}'::jsonb,
  last_sync timestamptz, last_error text, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique(user_id, provider)
);
create table if not exists public.marketing_metric_snapshots (
  id uuid primary key default gen_random_uuid(), provider text not null, period_from date not null, period_to date not null,
  metrics jsonb not null default '{}'::jsonb, source text not null default 'official_api', fetched_at timestamptz not null default now(),
  unique(provider, period_from, period_to)
);
create table if not exists public.strategic_analyses (
  id uuid primary key default gen_random_uuid(), cache_key text not null unique, period_from date not null, period_to date not null,
  indicators_hash text not null, content text not null, model text not null, input_tokens integer, output_tokens integer,
  total_tokens integer, estimated_cost numeric(14,8), created_by uuid references public.profiles(id), created_at timestamptz not null default now()
);
alter table public.marketing_integrations enable row level security;
alter table public.marketing_metric_snapshots enable row level security;
alter table public.strategic_analyses enable row level security;
create policy marketing_integrations_admin on public.marketing_integrations for all to authenticated using (public.current_role()='admin') with check (public.current_role()='admin');
create policy marketing_snapshots_admin on public.marketing_metric_snapshots for select to authenticated using (public.current_role()='admin');
create policy strategic_analyses_read on public.strategic_analyses for select to authenticated using (public.current_role()='admin');
create policy strategic_analyses_write on public.strategic_analyses for insert to authenticated with check (public.current_role()='admin');
create or replace function public.acquisition_snapshot(p_from date, p_to date) returns jsonb language sql security invoker set search_path=public as $$
  with channels as (
    select coalesce(nullif(c.source,''),'Não identificada') as channel, count(distinct c.id)::integer as leads,
      count(distinct q.id)::integer as quotes, count(distinct case when ps.kind='won' then d.id end)::integer as contracts,
      coalesce(sum(case when ps.kind='won' then d.value else 0 end),0)::numeric as revenue
    from customers c left join quotes q on q.customer_id=c.id and q.created_at::date between p_from and p_to
      left join deals d on d.customer_id=c.id and d.created_at::date between p_from and p_to
      left join pipeline_stages ps on ps.id=d.stage_id
    where c.created_at::date between p_from and p_to group by 1
  ) select jsonb_build_object('period_from',p_from,'period_to',p_to,'channels',coalesce((select jsonb_agg(channels order by leads desc) from channels),'[]'::jsonb));
$$;
revoke all on function public.acquisition_snapshot(date,date) from public;
grant execute on function public.acquisition_snapshot(date,date) to authenticated;
