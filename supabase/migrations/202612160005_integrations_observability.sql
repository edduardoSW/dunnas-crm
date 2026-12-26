-- Etapa 6: contratos comuns para integrações, automações, consumo e custos.

create table if not exists public.tenant_integrations (
  id uuid primary key default gen_random_uuid(), tenant_id uuid not null references public.tenants(id) on delete cascade,
  provider text not null, integration_type text not null, display_name text not null, status text not null default 'disconnected' check(status in ('connected','degraded','disconnected','error','disabled')),
  active boolean not null default false, last_sync_at timestamptz, last_error text, config jsonb not null default '{}'::jsonb, secret_ref text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique(tenant_id,provider,integration_type)
);
create table if not exists public.integration_events (
  id uuid primary key default gen_random_uuid(), tenant_id uuid not null references public.tenants(id) on delete cascade,
  integration_id uuid references public.tenant_integrations(id) on delete set null, event_type text not null, severity text not null default 'info' check(severity in ('info','warning','error','critical')),
  status text not null default 'success' check(status in ('success','failed','pending')), message text not null default '', duration_ms integer, metadata jsonb not null default '{}'::jsonb, created_at timestamptz not null default now()
);
create table if not exists public.integration_webhook_events (
  id uuid primary key default gen_random_uuid(), tenant_id uuid not null references public.tenants(id) on delete cascade, provider text not null, external_event_id text not null,
  payload_hash text not null, status text not null default 'received' check(status in ('received','processed','failed','ignored')), received_at timestamptz not null default now(), processed_at timestamptz, last_error text,
  unique(tenant_id,provider,external_event_id)
);
create table if not exists public.tenant_chatbot_configs (
  tenant_id uuid primary key references public.tenants(id) on delete cascade, assistant_name text not null default 'Assistente', tone text not null default 'profissional', welcome_message text not null default '', business_hours jsonb not null default '{}'::jsonb,
  qualification_questions jsonb not null default '[]'::jsonb, flows jsonb not null default '[]'::jsonb, faq jsonb not null default '[]'::jsonb, handoff_rules jsonb not null default '{}'::jsonb, interaction_limit numeric(14,2) not null default 0, active boolean not null default false, updated_at timestamptz not null default now()
);
create table if not exists public.tenant_automation_rules (
  id uuid primary key default gen_random_uuid(), tenant_id uuid not null references public.tenants(id) on delete cascade, name text not null, trigger_key text not null, conditions jsonb not null default '[]'::jsonb, actions jsonb not null default '[]'::jsonb, allowed_hours jsonb not null default '{}'::jsonb, max_executions numeric(14,2), active boolean not null default true, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.tenant_automation_executions (
  id uuid primary key default gen_random_uuid(), rule_id uuid not null references public.tenant_automation_rules(id) on delete cascade, tenant_id uuid not null references public.tenants(id) on delete cascade, idempotency_key text not null, status text not null check(status in ('pending','running','success','failed','canceled')), attempts integer not null default 0, error text, started_at timestamptz, finished_at timestamptz, created_at timestamptz not null default now(), unique(tenant_id,idempotency_key)
);
create table if not exists public.saas_usage_events (
  id uuid primary key default gen_random_uuid(), tenant_id uuid not null references public.tenants(id) on delete cascade, resource_key text not null, provider text not null default 'internal', quantity numeric(14,4) not null check(quantity >= 0), estimated_cost numeric(14,6) not null default 0, effective_cost numeric(14,6), operation_status text not null default 'success' check(operation_status in ('success','failed','pending')), metadata jsonb not null default '{}'::jsonb, created_at timestamptz not null default now()
);
create table if not exists public.saas_cost_rates (
  id uuid primary key default gen_random_uuid(), resource_key text not null, provider text not null, unit_cost numeric(14,6) not null check(unit_cost >= 0), currency text not null default 'BRL', valid_from date not null, valid_to date, active boolean not null default true, created_at timestamptz not null default now(), unique(resource_key,provider,valid_from)
);
create table if not exists public.platform_incidents (
  id uuid primary key default gen_random_uuid(), tenant_id uuid references public.tenants(id) on delete set null, integration_id uuid references public.tenant_integrations(id) on delete set null, severity text not null check(severity in ('info','warning','error','critical')), status text not null default 'open' check(status in ('open','acknowledged','resolved')), title text not null, description text not null default '', created_at timestamptz not null default now(), resolved_at timestamptz
);

alter table public.tenant_integrations enable row level security; alter table public.integration_events enable row level security; alter table public.integration_webhook_events enable row level security; alter table public.tenant_chatbot_configs enable row level security; alter table public.tenant_automation_rules enable row level security; alter table public.tenant_automation_executions enable row level security; alter table public.saas_usage_events enable row level security; alter table public.saas_cost_rates enable row level security; alter table public.platform_incidents enable row level security;
drop policy if exists platform_integrations on public.tenant_integrations; drop policy if exists tenant_integrations_read on public.tenant_integrations;
drop policy if exists platform_integration_events on public.integration_events; drop policy if exists tenant_integration_events_read on public.integration_events;
drop policy if exists platform_webhooks on public.integration_webhook_events; drop policy if exists platform_chatbot on public.tenant_chatbot_configs; drop policy if exists tenant_chatbot_read on public.tenant_chatbot_configs;
drop policy if exists platform_automation_rules on public.tenant_automation_rules; drop policy if exists tenant_automation_rules_read on public.tenant_automation_rules;
drop policy if exists platform_automation_executions on public.tenant_automation_executions; drop policy if exists tenant_automation_executions_read on public.tenant_automation_executions;
drop policy if exists platform_usage_events on public.saas_usage_events; drop policy if exists platform_cost_rates on public.saas_cost_rates; drop policy if exists platform_incident_policy on public.platform_incidents;
create policy platform_integrations on public.tenant_integrations for all to authenticated using(public.is_platform_admin()) with check(public.is_platform_admin());
create policy tenant_integrations_read on public.tenant_integrations for select to authenticated using(public.tenant_member(tenant_id));
create policy platform_integration_events on public.integration_events for all to authenticated using(public.is_platform_admin()) with check(public.is_platform_admin());
create policy tenant_integration_events_read on public.integration_events for select to authenticated using(public.tenant_member(tenant_id));
create policy platform_webhooks on public.integration_webhook_events for all to authenticated using(public.is_platform_admin()) with check(public.is_platform_admin());
create policy platform_chatbot on public.tenant_chatbot_configs for all to authenticated using(public.is_platform_admin()) with check(public.is_platform_admin());
create policy tenant_chatbot_read on public.tenant_chatbot_configs for select to authenticated using(public.tenant_member(tenant_id));
create policy platform_automation_rules on public.tenant_automation_rules for all to authenticated using(public.is_platform_admin()) with check(public.is_platform_admin());
create policy tenant_automation_rules_read on public.tenant_automation_rules for select to authenticated using(public.tenant_member(tenant_id));
create policy platform_automation_executions on public.tenant_automation_executions for select to authenticated using(public.is_platform_admin());
create policy tenant_automation_executions_read on public.tenant_automation_executions for select to authenticated using(public.tenant_member(tenant_id));
create policy platform_usage_events on public.saas_usage_events for select to authenticated using(public.is_platform_admin());
create policy platform_cost_rates on public.saas_cost_rates for all to authenticated using(public.is_platform_admin()) with check(public.is_platform_admin());
create policy platform_incident_policy on public.platform_incidents for all to authenticated using(public.is_platform_admin()) with check(public.is_platform_admin());

create or replace function public.record_saas_usage(p_resource text,p_provider text,p_quantity numeric,p_status text default 'success',p_metadata jsonb default '{}'::jsonb)
returns public.saas_usage_events language plpgsql security definer set search_path=public as $$
declare tenant uuid; rate numeric:=0; event public.saas_usage_events;
begin
  tenant:=public.current_tenant_id(); if tenant is null or not public.tenant_member(tenant) then raise exception 'Tenant não autorizado'; end if;
  if p_quantity <= 0 then raise exception 'Quantidade de consumo inválida'; end if;
  select unit_cost into rate from public.saas_cost_rates where resource_key=p_resource and provider=p_provider and active and valid_from<=current_date and (valid_to is null or valid_to>=current_date) order by valid_from desc limit 1;
  insert into public.saas_usage_events(tenant_id,resource_key,provider,quantity,estimated_cost,operation_status,metadata) values(tenant,p_resource,p_provider,p_quantity,p_quantity*coalesce(rate,0),coalesce(p_status,'success'),coalesce(p_metadata,'{}'::jsonb)) returning * into event;
  if p_status='success' then perform public.consume_tenant_usage(p_resource,p_quantity); end if;
  return event;
end $$;

create or replace function public.accept_integration_webhook(p_tenant uuid,p_provider text,p_event_id text,p_payload_hash text)
returns public.integration_webhook_events language plpgsql security definer set search_path=public as $$
declare event public.integration_webhook_events;
begin
  if not public.is_platform_admin() and not public.tenant_member(p_tenant) then raise exception 'Tenant não autorizado'; end if;
  insert into public.integration_webhook_events(tenant_id,provider,external_event_id,payload_hash) values(p_tenant,p_provider,p_event_id,p_payload_hash) on conflict(tenant_id,provider,external_event_id) do update set last_error=public.integration_webhook_events.last_error returning * into event;
  return event;
end $$;

create or replace function public.claim_automation_execution(p_rule uuid,p_idempotency text)
returns public.tenant_automation_executions language plpgsql security definer set search_path=public as $$
declare tenant uuid; execution public.tenant_automation_executions;
begin
  select tenant_id into tenant from public.tenant_automation_rules where id=p_rule and active;
  if tenant is null or (not public.is_platform_admin() and not public.tenant_member(tenant)) then raise exception 'Automação não autorizada'; end if;
  insert into public.tenant_automation_executions(rule_id,tenant_id,idempotency_key,status,attempts,started_at) values(p_rule,tenant,p_idempotency,'running',1,now()) on conflict(tenant_id,idempotency_key) do update set attempts=public.tenant_automation_executions.attempts+1 where public.tenant_automation_executions.status='failed' and public.tenant_automation_executions.attempts<3 returning * into execution;
  if execution.id is null then select * into execution from public.tenant_automation_executions where tenant_id=tenant and idempotency_key=p_idempotency; end if;
  return execution;
end $$;

grant execute on function public.record_saas_usage(text,text,numeric,text,jsonb) to authenticated,service_role;
grant execute on function public.accept_integration_webhook(uuid,text,text,text) to authenticated,service_role;
grant execute on function public.claim_automation_execution(uuid,text) to authenticated,service_role;
