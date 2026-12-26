-- Etapa 4: catálogo comercial, assinaturas, limites, entitlements e financeiro.
-- Não cria pagamentos fictícios: apenas cadastra os planos de referência fornecidos.

create table if not exists public.saas_plans (
  id uuid primary key default gen_random_uuid(), code text not null unique,
  name text not null, description text not null default '', active boolean not null default true,
  monthly_price numeric(12,2), discount_percent numeric(5,2) not null default 0 check (discount_percent between 0 and 100),
  max_users integer, max_admins integer, max_sellers integer,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.saas_plan_features (
  plan_id uuid not null references public.saas_plans(id) on delete cascade, feature_key text not null,
  enabled boolean not null default true, primary key(plan_id,feature_key)
);
create table if not exists public.saas_plan_limits (
  plan_id uuid not null references public.saas_plans(id) on delete cascade, limit_key text not null,
  limit_value numeric(14,2) not null, primary key(plan_id,limit_key)
);
create table if not exists public.saas_addons (
  id uuid primary key default gen_random_uuid(), code text not null unique, name text not null,
  description text not null default '', billing_type text not null check (billing_type in ('recurring','one_time')),
  unit_price numeric(12,2) not null default 0, active boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.saas_subscriptions (
  id uuid primary key default gen_random_uuid(), tenant_id uuid not null references public.tenants(id) on delete restrict,
  plan_id uuid not null references public.saas_plans(id) on delete restrict,
  status text not null check (status in ('trialing','active','past_due','delinquent','suspended','canceled')),
  contracted_at timestamptz not null default now(), trial_ends_at timestamptz,
  current_period_start date, current_period_end date, monthly_price numeric(12,2) not null default 0,
  discount_percent numeric(5,2) not null default 0 check (discount_percent between 0 and 100),
  canceled_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create unique index if not exists saas_one_open_subscription_per_tenant on public.saas_subscriptions(tenant_id)
  where status in ('trialing','active','past_due','delinquent','suspended');
create table if not exists public.saas_subscription_addons (
  id uuid primary key default gen_random_uuid(), subscription_id uuid not null references public.saas_subscriptions(id) on delete cascade,
  addon_id uuid not null references public.saas_addons(id) on delete restrict, quantity numeric(12,2) not null default 1 check (quantity > 0),
  unit_price numeric(12,2) not null default 0, status text not null default 'active' check (status in ('active','ended')),
  started_at timestamptz not null default now(), ended_at timestamptz
);
create table if not exists public.saas_subscription_payments (
  id uuid primary key default gen_random_uuid(), subscription_id uuid not null references public.saas_subscriptions(id) on delete cascade,
  due_at date not null, paid_at timestamptz, amount numeric(12,2) not null check (amount >= 0),
  status text not null check (status in ('pending','paid','failed','refunded')), external_reference text,
  created_at timestamptz not null default now()
);
create table if not exists public.saas_subscription_history (
  id uuid primary key default gen_random_uuid(), subscription_id uuid not null references public.saas_subscriptions(id) on delete cascade,
  actor_id uuid not null references public.profiles(id) on delete restrict, operation text not null,
  before_data jsonb not null default '{}'::jsonb, after_data jsonb not null default '{}'::jsonb, created_at timestamptz not null default now()
);
create table if not exists public.saas_tenant_entitlements (
  tenant_id uuid not null references public.tenants(id) on delete cascade, feature_key text not null,
  enabled boolean not null, source text not null check (source in ('plan','override')),
  updated_at timestamptz not null default now(), primary key(tenant_id,feature_key)
);
create table if not exists public.saas_tenant_limit_overrides (
  tenant_id uuid not null references public.tenants(id) on delete cascade, limit_key text not null,
  limit_value numeric(14,2) not null, updated_at timestamptz not null default now(), primary key(tenant_id,limit_key)
);
create table if not exists public.saas_usage_periods (
  tenant_id uuid not null references public.tenants(id) on delete cascade, period_start date not null,
  metric_key text not null, used_value numeric(14,2) not null default 0 check (used_value >= 0), updated_at timestamptz not null default now(),
  primary key(tenant_id,period_start,metric_key)
);

insert into public.saas_plans(code,name,description,monthly_price,max_users,max_admins,max_sellers)
values ('essential','Essencial','Plano inicial para organizar a operação comercial.',487,4,1,3),
       ('complete','Completo','Plano para equipes comerciais em crescimento.',589,6,2,4),
       ('pro','Pro','Plano configurável para operações mais complexas.',null,null,null,null)
on conflict(code) do nothing;
insert into public.saas_addons(code,name,description,billing_type,unit_price)
values ('extra_user','Usuário adicional','Ampliação da quantidade contratada de usuários.','recurring',0),
       ('extra_messages','Mensagens adicionais','Pacote de mensagens automatizadas.','recurring',0),
       ('extra_storage','Armazenamento adicional','Armazenamento adicional de arquivos.','recurring',0),
       ('extra_ai','Consumo adicional de IA','Franquia adicional de inteligência artificial.','recurring',0),
       ('custom_integration','Integração personalizada','Projeto ou integração sob medida.','one_time',0),
       ('chatbot_implementation','Implementação de chatbot','Configuração e implantação de chatbot.','one_time',0),
       ('customization','Personalização do sistema','Personalização de experiência e identidade.','one_time',0),
       ('extra_support','Suporte adicional','Pacote de chamados de suporte.','recurring',0)
on conflict(code) do nothing;

alter table public.saas_plans enable row level security;
alter table public.saas_plan_features enable row level security;
alter table public.saas_plan_limits enable row level security;
alter table public.saas_addons enable row level security;
alter table public.saas_subscriptions enable row level security;
alter table public.saas_subscription_addons enable row level security;
alter table public.saas_subscription_payments enable row level security;
alter table public.saas_subscription_history enable row level security;
alter table public.saas_tenant_entitlements enable row level security;
alter table public.saas_tenant_limit_overrides enable row level security;
alter table public.saas_usage_periods enable row level security;

drop policy if exists saas_platform_plans on public.saas_plans;
drop policy if exists saas_platform_plan_features on public.saas_plan_features;
drop policy if exists saas_platform_plan_limits on public.saas_plan_limits;
drop policy if exists saas_platform_addons on public.saas_addons;
drop policy if exists saas_platform_subscriptions on public.saas_subscriptions;
drop policy if exists saas_platform_subscription_addons on public.saas_subscription_addons;
drop policy if exists saas_platform_payments on public.saas_subscription_payments;
drop policy if exists saas_platform_history on public.saas_subscription_history;
drop policy if exists saas_platform_entitlements on public.saas_tenant_entitlements;
drop policy if exists saas_platform_limit_overrides on public.saas_tenant_limit_overrides;
drop policy if exists saas_platform_usage on public.saas_usage_periods;

create policy saas_platform_plans on public.saas_plans for all to authenticated using(public.is_platform_admin()) with check(public.is_platform_admin());
create policy saas_platform_plan_features on public.saas_plan_features for all to authenticated using(public.is_platform_admin()) with check(public.is_platform_admin());
create policy saas_platform_plan_limits on public.saas_plan_limits for all to authenticated using(public.is_platform_admin()) with check(public.is_platform_admin());
create policy saas_platform_addons on public.saas_addons for all to authenticated using(public.is_platform_admin()) with check(public.is_platform_admin());
create policy saas_platform_subscriptions on public.saas_subscriptions for all to authenticated using(public.is_platform_admin()) with check(public.is_platform_admin());
create policy saas_platform_subscription_addons on public.saas_subscription_addons for all to authenticated using(public.is_platform_admin()) with check(public.is_platform_admin());
create policy saas_platform_payments on public.saas_subscription_payments for all to authenticated using(public.is_platform_admin()) with check(public.is_platform_admin());
create policy saas_platform_history on public.saas_subscription_history for select to authenticated using(public.is_platform_admin());
create policy saas_platform_entitlements on public.saas_tenant_entitlements for all to authenticated using(public.is_platform_admin()) with check(public.is_platform_admin());
create policy saas_platform_limit_overrides on public.saas_tenant_limit_overrides for all to authenticated using(public.is_platform_admin()) with check(public.is_platform_admin());
create policy saas_platform_usage on public.saas_usage_periods for select to authenticated using(public.is_platform_admin());

create or replace function public.platform_save_plan(
  p_id uuid, p_code text, p_name text, p_description text, p_monthly_price numeric, p_discount numeric,
  p_max_users integer, p_max_admins integer, p_max_sellers integer, p_active boolean, p_features jsonb, p_limits jsonb
) returns public.saas_plans language plpgsql security definer set search_path=public as $$
declare saved public.saas_plans; feature jsonb; lim jsonb;
begin
  if not public.is_platform_admin() then raise exception 'Acesso negado'; end if;
  if nullif(trim(p_code),'') is null or p_code !~ '^[a-z0-9][a-z0-9_-]{1,62}$' then raise exception 'Código de plano inválido'; end if;
  if nullif(trim(p_name),'') is null then raise exception 'Nome do plano é obrigatório'; end if;
  if p_monthly_price is not null and p_monthly_price < 0 then raise exception 'Mensalidade inválida'; end if;
  if p_discount < 0 or p_discount > 100 then raise exception 'Desconto inválido'; end if;
  if p_id is null then
    insert into public.saas_plans(code,name,description,monthly_price,discount_percent,max_users,max_admins,max_sellers,active)
    values(lower(trim(p_code)),trim(p_name),coalesce(p_description,''),p_monthly_price,coalesce(p_discount,0),p_max_users,p_max_admins,p_max_sellers,coalesce(p_active,true)) returning * into saved;
  else
    update public.saas_plans set code=lower(trim(p_code)),name=trim(p_name),description=coalesce(p_description,''),monthly_price=p_monthly_price,discount_percent=coalesce(p_discount,0),max_users=p_max_users,max_admins=p_max_admins,max_sellers=p_max_sellers,active=coalesce(p_active,true),updated_at=now() where id=p_id returning * into saved;
    if saved.id is null then raise exception 'Plano não encontrado'; end if;
  end if;
  delete from public.saas_plan_features where plan_id=saved.id;
  for feature in select * from jsonb_array_elements(coalesce(p_features,'[]'::jsonb)) loop
    insert into public.saas_plan_features(plan_id,feature_key,enabled) values(saved.id,feature->>'key',coalesce((feature->>'enabled')::boolean,true));
  end loop;
  delete from public.saas_plan_limits where plan_id=saved.id;
  for lim in select * from jsonb_array_elements(coalesce(p_limits,'[]'::jsonb)) loop
    insert into public.saas_plan_limits(plan_id,limit_key,limit_value) values(saved.id,lim->>'key',(lim->>'value')::numeric);
  end loop;
  perform public.platform_write_audit(null,'plan.saved','success',jsonb_build_object('plan_id',saved.id,'code',saved.code));
  return saved;
exception when others then
  if public.is_platform_admin() then perform public.platform_write_audit(null,'plan.saved','failure',jsonb_build_object('error',sqlerrm)); end if;
  raise;
end $$;

create or replace function public.platform_save_subscription(
  p_id uuid, p_tenant uuid, p_plan uuid, p_status text, p_contracted_at timestamptz, p_trial_ends_at timestamptz,
  p_period_start date, p_period_end date, p_monthly_price numeric, p_discount numeric
) returns public.saas_subscriptions language plpgsql security definer set search_path=public as $$
declare saved public.saas_subscriptions; before_data jsonb;
begin
  if not public.is_platform_admin() then raise exception 'Acesso negado'; end if;
  if p_status not in ('trialing','active','past_due','delinquent','suspended','canceled') then raise exception 'Status de assinatura inválido'; end if;
  if p_monthly_price < 0 or p_discount < 0 or p_discount > 100 then raise exception 'Valores financeiros inválidos'; end if;
  if p_id is null then
    insert into public.saas_subscriptions(tenant_id,plan_id,status,contracted_at,trial_ends_at,current_period_start,current_period_end,monthly_price,discount_percent,canceled_at)
    values(p_tenant,p_plan,p_status,coalesce(p_contracted_at,now()),p_trial_ends_at,p_period_start,p_period_end,p_monthly_price,coalesce(p_discount,0),case when p_status='canceled' then now() end) returning * into saved;
  else
    select to_jsonb(s) into before_data from public.saas_subscriptions s where id=p_id;
    update public.saas_subscriptions set tenant_id=p_tenant,plan_id=p_plan,status=p_status,contracted_at=coalesce(p_contracted_at,contracted_at),trial_ends_at=p_trial_ends_at,current_period_start=p_period_start,current_period_end=p_period_end,monthly_price=p_monthly_price,discount_percent=coalesce(p_discount,0),canceled_at=case when p_status='canceled' then coalesce(canceled_at,now()) else null end,updated_at=now() where id=p_id returning * into saved;
    if saved.id is null then raise exception 'Assinatura não encontrada'; end if;
  end if;
  -- tenants.plan_code é legado da Etapa 3 e aceita apenas os códigos iniciais;
  -- a assinatura é a fonte canônica para qualquer catálogo configurável.
  update public.tenants set plan_code=(select code from public.saas_plans where id=saved.plan_id and code in ('essential','complete','pro')),updated_at=now() where id=saved.tenant_id;
  insert into public.saas_subscription_history(subscription_id,actor_id,operation,before_data,after_data) values(saved.id,auth.uid(),case when before_data is null then 'subscription.created' else 'subscription.updated' end,coalesce(before_data,'{}'::jsonb),to_jsonb(saved));
  perform public.platform_write_audit(saved.tenant_id,'subscription.saved','success',jsonb_build_object('subscription_id',saved.id,'status',saved.status));
  return saved;
exception when others then
  if public.is_platform_admin() then perform public.platform_write_audit(p_tenant,'subscription.saved','failure',jsonb_build_object('error',sqlerrm)); end if;
  raise;
end $$;

create or replace function public.platform_finance_summary(p_from date default null,p_to date default null,p_tenant uuid default null,p_plan uuid default null,p_status text default null)
returns table(mrr numeric,arr numeric,average_ticket numeric,active_subscriptions bigint,delinquent_subscriptions bigint,canceled_subscriptions bigint,contracting_tenants bigint,expected_amount numeric,received_amount numeric,pending_amount numeric)
language sql stable security definer set search_path=public set row_security=off as $$
with filtered as (
 select s.*, (s.monthly_price*(1-s.discount_percent/100)+coalesce((select sum(a.quantity*a.unit_price) from public.saas_subscription_addons a where a.subscription_id=s.id and a.status='active'),0)) as recurring_total
 from public.saas_subscriptions s where public.is_platform_admin() and (p_tenant is null or s.tenant_id=p_tenant) and (p_plan is null or s.plan_id=p_plan) and (p_status is null or s.status=p_status)
), payments as (select coalesce(sum(case when p.status='paid' then p.amount else 0 end),0) received,coalesce(sum(case when p.status='pending' then p.amount else 0 end),0) pending from public.saas_subscription_payments p join filtered s on s.id=p.subscription_id where (p_from is null or p.due_at>=p_from) and (p_to is null or p.due_at<=p_to))
select coalesce(sum(case when status in ('trialing','active','past_due','delinquent','suspended') then recurring_total else 0 end),0),coalesce(sum(case when status in ('trialing','active','past_due','delinquent','suspended') then recurring_total else 0 end)*12,0),coalesce(avg(case when status in ('trialing','active','past_due','delinquent','suspended') then recurring_total end),0),count(*) filter(where status in ('trialing','active')),count(*) filter(where status in ('past_due','delinquent')),count(*) filter(where status='canceled'),count(distinct tenant_id),coalesce(sum(case when status in ('trialing','active','past_due','delinquent','suspended') then recurring_total else 0 end),0),payments.received,payments.pending from filtered cross join payments group by payments.received,payments.pending
$$;

revoke all on function public.platform_save_plan(uuid,text,text,text,numeric,numeric,integer,integer,integer,boolean,jsonb,jsonb) from public;
revoke all on function public.platform_save_subscription(uuid,uuid,uuid,text,timestamptz,timestamptz,date,date,numeric,numeric) from public;
grant execute on function public.platform_save_plan(uuid,text,text,text,numeric,numeric,integer,integer,integer,boolean,jsonb,jsonb) to authenticated;
grant execute on function public.platform_save_subscription(uuid,uuid,uuid,text,timestamptz,timestamptz,date,date,numeric,numeric) to authenticated;

create or replace function public.platform_save_addon(p_id uuid,p_code text,p_name text,p_description text,p_billing_type text,p_unit_price numeric,p_active boolean)
returns public.saas_addons language plpgsql security definer set search_path=public as $$
declare saved public.saas_addons;
begin
  if not public.is_platform_admin() then raise exception 'Acesso negado'; end if;
  if p_billing_type not in ('recurring','one_time') or p_unit_price < 0 then raise exception 'Configuração de adicional inválida'; end if;
  if p_id is null then insert into public.saas_addons(code,name,description,billing_type,unit_price,active) values(lower(trim(p_code)),trim(p_name),coalesce(p_description,''),p_billing_type,p_unit_price,coalesce(p_active,true)) returning * into saved;
  else update public.saas_addons set code=lower(trim(p_code)),name=trim(p_name),description=coalesce(p_description,''),billing_type=p_billing_type,unit_price=p_unit_price,active=coalesce(p_active,true),updated_at=now() where id=p_id returning * into saved; end if;
  if saved.id is null then raise exception 'Adicional não encontrado'; end if;
  perform public.platform_write_audit(null,'addon.saved','success',jsonb_build_object('addon_id',saved.id,'code',saved.code)); return saved;
exception when others then if public.is_platform_admin() then perform public.platform_write_audit(null,'addon.saved','failure',jsonb_build_object('error',sqlerrm)); end if; raise;
end $$;
grant execute on function public.platform_save_addon(uuid,text,text,text,text,numeric,boolean) to authenticated;
grant execute on function public.platform_finance_summary(date,date,uuid,uuid,text) to authenticated;

create or replace function public.tenant_feature_enabled(p_feature text)
returns boolean language sql stable security definer set search_path=public set row_security=off as $$
  select exists(select 1 from public.saas_tenant_entitlements e where e.tenant_id=public.current_tenant_id() and e.feature_key=p_feature and e.enabled)
      or exists(select 1 from public.saas_subscriptions s join public.saas_plan_features f on f.plan_id=s.plan_id where s.tenant_id=public.current_tenant_id() and s.status in ('trialing','active','past_due','delinquent','suspended') and f.feature_key=p_feature and f.enabled)
$$;

create or replace function public.tenant_effective_limit(p_limit_key text)
returns numeric language sql stable security definer set search_path=public set row_security=off as $$
  select coalesce((select o.limit_value from public.saas_tenant_limit_overrides o where o.tenant_id=public.current_tenant_id() and o.limit_key=p_limit_key), (select l.limit_value from public.saas_subscriptions s join public.saas_plan_limits l on l.plan_id=s.plan_id where s.tenant_id=public.current_tenant_id() and s.status in ('trialing','active','past_due','delinquent','suspended') and l.limit_key=p_limit_key limit 1), -1)
$$;

create or replace function public.consume_tenant_usage(p_metric_key text, p_amount numeric default 1, p_period_start date default date_trunc('month',current_date)::date)
returns numeric language plpgsql security definer set search_path=public as $$
declare current_value numeric; max_value numeric; tenant uuid;
begin
  tenant:=public.current_tenant_id();
  if tenant is null or not public.tenant_member(tenant) then raise exception 'Tenant não autorizado'; end if;
  if p_amount <= 0 then raise exception 'Quantidade inválida'; end if;
  max_value:=public.tenant_effective_limit(p_metric_key);
  select used_value into current_value from public.saas_usage_periods where tenant_id=tenant and period_start=p_period_start and metric_key=p_metric_key for update;
  current_value:=coalesce(current_value,0);
  if max_value >= 0 and current_value+p_amount > max_value then raise exception 'Limite atingido para %',p_metric_key; end if;
  insert into public.saas_usage_periods(tenant_id,period_start,metric_key,used_value) values(tenant,p_period_start,p_metric_key,p_amount)
  on conflict(tenant_id,period_start,metric_key) do update set used_value=public.saas_usage_periods.used_value+excluded.used_value,updated_at=now();
  return current_value+p_amount;
end $$;

revoke all on function public.tenant_feature_enabled(text) from public;
revoke all on function public.tenant_effective_limit(text) from public;
revoke all on function public.consume_tenant_usage(text,numeric,date) from public;
grant execute on function public.tenant_feature_enabled(text) to authenticated;
grant execute on function public.tenant_effective_limit(text) to authenticated;
grant execute on function public.consume_tenant_usage(text,numeric,date) to authenticated;
