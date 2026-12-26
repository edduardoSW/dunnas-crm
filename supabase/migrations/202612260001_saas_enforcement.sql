-- Enforcement da etapa comercial: defaults, entitlements, limites e bloqueios no banco.

insert into public.saas_plan_features(plan_id, feature_key, enabled)
select p.id, f.feature_key, true
from public.saas_plans p
cross join (values
  ('crm'), ('agenda'), ('contact_sources'), ('basic_indicators'),
  ('whatsapp'), ('ai_assistant'), ('follow_ups'), ('google_calendar'), ('google_meet'), ('advanced_reports'),
  ('materials_catalog'), ('projects'), ('quotes_pdf')
) f(feature_key)
where (p.code = 'essential' and f.feature_key in ('crm','agenda','contact_sources','basic_indicators'))
   or (p.code = 'complete' and f.feature_key in ('crm','agenda','contact_sources','basic_indicators','whatsapp','ai_assistant','follow_ups','google_calendar','google_meet','advanced_reports'))
   or (p.code = 'pro' and f.feature_key in ('crm','agenda','contact_sources','basic_indicators','whatsapp','ai_assistant','follow_ups','google_calendar','google_meet','advanced_reports','materials_catalog','projects','quotes_pdf'))
on conflict (plan_id, feature_key) do update set enabled = excluded.enabled;

insert into public.saas_plan_limits(plan_id, limit_key, limit_value)
select p.id, x.limit_key, x.limit_value
from public.saas_plans p
cross join lateral (values
  ('users', case p.code when 'essential' then 4 when 'complete' then 8 when 'pro' then 20 end),
  ('contacts_monthly', case p.code when 'essential' then 100 when 'complete' then 500 when 'pro' then 2000 end),
  ('ai_messages_monthly', case p.code when 'essential' then 0 when 'complete' then 200 when 'pro' then 1000 end),
  ('ai_calls_monthly', case p.code when 'essential' then 0 when 'complete' then 50 when 'pro' then 250 end),
  ('storage_mb', case p.code when 'essential' then 1024 when 'complete' then 5120 when 'pro' then 20480 end),
  ('consumption_monthly', case p.code when 'essential' then 1000 when 'complete' then 10000 when 'pro' then 50000 end)
) x(limit_key, limit_value)
where p.code in ('essential','complete','pro')
on conflict (plan_id, limit_key) do nothing;

create or replace function public.tenant_subscription_active(p_tenant uuid)
returns boolean language sql stable security definer set search_path=public as $$
  select exists (
    select 1 from public.saas_subscriptions s
    join public.saas_plans p on p.id=s.plan_id and p.active
    join public.tenants t on t.id=s.tenant_id and t.status='active'
    where s.tenant_id=p_tenant
      and s.status in ('trialing','active','past_due')
      and (s.current_period_end is null or s.current_period_end >= current_date)
  )
$$;

create or replace function public.tenant_feature_enabled(p_feature text)
returns boolean language sql stable security definer set search_path=public set row_security=off as $$
  select public.tenant_subscription_active(public.current_tenant_id()) and (
    exists(select 1 from public.saas_tenant_entitlements e where e.tenant_id=public.current_tenant_id() and e.feature_key=p_feature and e.enabled)
    or exists(select 1 from public.saas_subscriptions s join public.saas_plan_features f on f.plan_id=s.plan_id
      where s.tenant_id=public.current_tenant_id() and s.status in ('trialing','active','past_due') and f.feature_key=p_feature and f.enabled)
  )
$$;

create or replace function public.tenant_can(p_permission text, p_feature text default null)
returns boolean language sql stable security definer set search_path=public as $$
  select public.tenant_member(public.current_tenant_id())
    and (p_permission is null or public.current_tenant_role() in ('tenant_admin','seller','member'))
    and (p_feature is null or public.tenant_feature_enabled(p_feature))
$$;

create or replace function public.assert_tenant_feature(p_feature text)
returns void language plpgsql security definer set search_path=public as $$
begin
  if not public.tenant_member(public.current_tenant_id()) then raise exception 'Tenant não autorizado'; end if;
  if not public.tenant_feature_enabled(p_feature) then raise exception 'Funcionalidade não contratada: %', p_feature; end if;
end $$;

create or replace function public.tenant_effective_limit_for(p_tenant uuid, p_limit_key text)
returns numeric language sql stable security definer set search_path=public set row_security=off as $$
  select coalesce(
    (select o.limit_value from public.saas_tenant_limit_overrides o where o.tenant_id=p_tenant and o.limit_key=p_limit_key),
    (select l.limit_value from public.saas_subscriptions s join public.saas_plan_limits l on l.plan_id=s.plan_id
      where s.tenant_id=p_tenant and s.status in ('trialing','active','past_due') and l.limit_key=p_limit_key limit 1), -1)
$$;

create or replace function public.tenant_effective_limit(p_limit_key text)
returns numeric language sql stable security definer set search_path=public set row_security=off as $$
  select public.tenant_effective_limit_for(public.current_tenant_id(), p_limit_key)
$$;

create or replace function public.platform_save_tenant_entitlements(p_tenant uuid, p_features jsonb, p_limits jsonb)
returns void language plpgsql security definer set search_path=public as $$
declare item jsonb;
begin
  if not public.is_platform_admin() then raise exception 'Acesso negado'; end if;
  if not exists(select 1 from public.tenants where id=p_tenant) then raise exception 'Empresa não encontrada'; end if;
  delete from public.saas_tenant_entitlements where tenant_id=p_tenant;
  for item in select * from jsonb_array_elements(coalesce(p_features,'[]'::jsonb)) loop
    insert into public.saas_tenant_entitlements(tenant_id,feature_key,enabled,source)
    values(p_tenant, item->>'key', coalesce((item->>'enabled')::boolean,true), 'override');
  end loop;
  delete from public.saas_tenant_limit_overrides where tenant_id=p_tenant;
  for item in select * from jsonb_array_elements(coalesce(p_limits,'[]'::jsonb)) loop
    if (item->>'value')::numeric < 0 then raise exception 'Limite não pode ser negativo'; end if;
    insert into public.saas_tenant_limit_overrides(tenant_id,limit_key,limit_value)
    values(p_tenant, item->>'key', (item->>'value')::numeric);
  end loop;
  perform public.platform_write_audit(p_tenant,'tenant.commercial_overrides.saved','success',jsonb_build_object('features',p_features,'limits',p_limits));
end $$;
grant execute on function public.platform_save_tenant_entitlements(uuid,jsonb,jsonb) to authenticated;
grant execute on function public.tenant_subscription_active(uuid) to authenticated;
grant execute on function public.tenant_can(text,text) to authenticated;
grant execute on function public.assert_tenant_feature(text) to authenticated;
grant execute on function public.tenant_effective_limit_for(uuid,text) to authenticated;

-- Travas de servidor para módulos contratados. A UI pode ocultar, mas nunca substitui estas travas.
create or replace function public.enforce_commercial_feature() returns trigger
language plpgsql security definer set search_path=public as $$
declare feature text;
begin
  feature := case TG_TABLE_NAME
    when 'catalog_items' then 'materials_catalog'
    when 'projects' then 'projects'
    when 'project_rooms' then 'projects'
    when 'room_measurements' then 'projects'
    when 'project_references' then 'projects'
    when 'project_documents' then 'projects'
    when 'quotes' then 'quotes_pdf'
    when 'follow_ups' then 'follow_ups'
    when 'whatsapp_integrations' then 'whatsapp'
    when 'calendar_connections' then 'google_calendar'
    else null
  end;
  if feature is not null then perform public.assert_tenant_feature(feature); end if;
  return coalesce(new, old);
end $$;
do $$ declare t text; begin
  foreach t in array array['catalog_items','projects','project_rooms','room_measurements','project_references','project_documents','quotes','follow_ups','whatsapp_integrations','calendar_connections'] loop
    if to_regclass('public.'||t) is not null then
      execute format('drop trigger if exists enforce_commercial_feature on public.%I', t);
      execute format('create trigger enforce_commercial_feature before insert or update or delete on public.%I for each row execute function public.enforce_commercial_feature()', t);
    end if;
  end loop;
end $$;

-- Cota de usuários aplicada também ao caminho administrativo.
create or replace function public.platform_set_membership(p_tenant uuid, p_user uuid, p_role text, p_status text default 'active')
returns public.tenant_memberships language plpgsql security definer set search_path=public as $$
declare changed public.tenant_memberships; max_users numeric;
begin
  if not public.is_platform_admin() then raise exception 'Acesso negado'; end if;
  if p_role not in ('tenant_admin','seller','member') or p_status not in ('active','invited','suspended','revoked') then raise exception 'Vínculo inválido'; end if;
  if p_status in ('active','invited') and not exists(select 1 from public.tenant_memberships where tenant_id=p_tenant and user_id=p_user) then
    max_users:=public.tenant_effective_limit_for(p_tenant,'users');
    if max_users >= 0 and (select count(*) from public.tenant_memberships where tenant_id=p_tenant and status in ('active','invited')) >= max_users then raise exception 'Limite de usuários atingido'; end if;
  end if;
  insert into public.tenant_memberships(tenant_id,user_id,role,status) values(p_tenant,p_user,p_role,p_status)
  on conflict(tenant_id,user_id) do update set role=excluded.role,status=excluded.status,updated_at=now() returning * into changed;
  perform public.platform_write_audit(p_tenant,'membership.changed','success',jsonb_build_object('user_id',p_user,'role',p_role,'status',p_status));
  return changed;
end $$;

-- IA usa a franquia mensal contratada e não o limite fixo do perfil legado.
create or replace function public.reserve_ai_usage(p_user uuid) returns integer
language plpgsql security definer set search_path=public as $$
declare selected_tenant uuid; current_value numeric; max_value numeric; result integer;
begin
  select tenant_id into selected_tenant from public.user_tenant_context where user_id=p_user;
  if selected_tenant is null then select min(tenant_id) into selected_tenant from public.tenant_memberships where user_id=p_user and status='active'; end if;
  if selected_tenant is null or not public.tenant_subscription_active(selected_tenant) then raise exception 'Assinatura sem acesso ativo'; end if;
  if not exists(select 1 from public.saas_plan_features f join public.saas_subscriptions s on s.plan_id=f.plan_id where s.tenant_id=selected_tenant and s.status in ('trialing','active','past_due') and f.feature_key='ai_assistant' and f.enabled) then raise exception 'Assistente de IA não contratado'; end if;
  max_value:=public.tenant_effective_limit_for(selected_tenant,'ai_messages_monthly') + public.tenant_effective_limit_for(selected_tenant,'ai_calls_monthly');
  select used_value into current_value from public.saas_usage_periods where tenant_id=selected_tenant and period_start=date_trunc('month',current_date)::date and metric_key='ai_requests' for update;
  current_value:=coalesce(current_value,0);
  if max_value >= 0 and current_value+1 > max_value then raise exception 'Limite mensal de IA atingido'; end if;
  insert into public.saas_usage_periods(tenant_id,period_start,metric_key,used_value) values(selected_tenant,date_trunc('month',current_date)::date,'ai_requests',1)
  on conflict(tenant_id,period_start,metric_key) do update set used_value=public.saas_usage_periods.used_value+1,updated_at=now();
  result:=current_value+1; return result;
end $$;
grant execute on function public.reserve_ai_usage(uuid) to service_role;
