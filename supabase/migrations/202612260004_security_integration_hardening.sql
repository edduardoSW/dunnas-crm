-- Consolidação da Sprint 0: operações de integração e auditoria de segurança.

create or replace function public.platform_write_audit(
  p_tenant uuid, p_operation text, p_result text, p_metadata jsonb default '{}'::jsonb
) returns void language plpgsql security definer set search_path=public as $$
begin
  insert into public.platform_audit_logs(actor_id,tenant_id,operation,result,metadata)
  values(auth.uid(),p_tenant,p_operation,p_result,coalesce(p_metadata,'{}'::jsonb));
  if p_operation like 'tenant.%' or p_operation like 'user.%' or p_operation like 'membership.%'
     or p_operation like 'subscription.%' or p_operation like 'plan.%' or p_operation like 'addon.%'
     or p_operation like 'support.%' or p_operation like 'onboarding.%' or p_operation like 'integration.%'
     or p_operation like 'security.%' or p_operation like 'auth.%' then
    insert into public.platform_security_events(actor_id,tenant_id,event_type,severity,metadata)
    values(auth.uid(),p_tenant,p_operation,case when p_result='failure' then 'warning' else 'info' end,
      jsonb_build_object('result',p_result,'details',coalesce(p_metadata,'{}'::jsonb)));
  end if;
end $$;

create or replace function public.record_security_event(
  p_event_type text, p_severity text default 'info', p_tenant uuid default null, p_metadata jsonb default '{}'::jsonb
) returns public.platform_security_events language plpgsql security definer set search_path=public as $$
declare saved public.platform_security_events;
begin
  if auth.uid() is null or (not public.is_platform_admin() and (p_tenant is null or not public.tenant_member(p_tenant))) then
    raise exception 'Acesso negado';
  end if;
  if p_severity not in ('info','warning','critical') then raise exception 'Severidade inválida'; end if;
  insert into public.platform_security_events(actor_id,tenant_id,event_type,severity,metadata)
  values(auth.uid(),p_tenant,trim(p_event_type),p_severity,coalesce(p_metadata,'{}'::jsonb)) returning * into saved;
  perform public.platform_write_audit(p_tenant,'security.event_recorded','success',jsonb_build_object('event_type',p_event_type,'severity',p_severity));
  return saved;
end $$;
grant execute on function public.record_security_event(text,text,uuid,jsonb) to authenticated;

create or replace function public.platform_save_integration(
  p_id uuid, p_tenant uuid, p_provider text, p_integration_type text, p_display_name text,
  p_status text default 'disconnected', p_active boolean default false, p_config jsonb default '{}'::jsonb, p_secret_ref text default null
) returns public.tenant_integrations language plpgsql security definer set search_path=public as $$
declare saved public.tenant_integrations; normalized text;
begin
  if not public.is_platform_admin() then raise exception 'Acesso negado'; end if;
  if not exists(select 1 from public.tenants where id=p_tenant) then raise exception 'Empresa não encontrada'; end if;
  if nullif(trim(p_display_name),'') is null or nullif(trim(p_provider),'') is null or nullif(trim(p_integration_type),'') is null then raise exception 'Configuração de integração inválida'; end if;
  if p_status not in ('connected','degraded','disconnected','error','disabled') then raise exception 'Status de integração inválido'; end if;
  normalized := lower(coalesce(p_config,'{}'::jsonb)::text);
  if normalized ~ '(password|passwd|token|secret|api[_-]?key|access[_-]?token|client[_-]?secret)' then raise exception 'Credenciais devem ser armazenadas em secret_ref, não no config'; end if;
  if p_id is null then
    insert into public.tenant_integrations(tenant_id,provider,integration_type,display_name,status,active,config,secret_ref)
    values(p_tenant,lower(trim(p_provider)),lower(trim(p_integration_type)),trim(p_display_name),p_status,coalesce(p_active,false),coalesce(p_config,'{}'::jsonb),p_secret_ref)
    on conflict(tenant_id,provider,integration_type) do update set display_name=excluded.display_name,status=excluded.status,active=excluded.active,config=excluded.config,secret_ref=excluded.secret_ref,updated_at=now()
    returning * into saved;
  else
    update public.tenant_integrations set display_name=trim(p_display_name),status=p_status,active=coalesce(p_active,false),config=coalesce(p_config,'{}'::jsonb),secret_ref=p_secret_ref,updated_at=now() where id=p_id returning * into saved;
  end if;
  if saved.id is null then raise exception 'Integração não encontrada'; end if;
  perform public.platform_write_audit(saved.tenant_id,'integration.saved','success',jsonb_build_object('integration_id',saved.id,'provider',saved.provider,'active',saved.active,'status',saved.status));
  return saved;
exception when others then
  if public.is_platform_admin() then perform public.platform_write_audit(p_tenant,'integration.saved','failure',jsonb_build_object('provider',p_provider,'error',sqlerrm)); end if;
  raise;
end $$;
grant execute on function public.platform_save_integration(uuid,uuid,text,text,text,text,boolean,jsonb,text) to authenticated;
