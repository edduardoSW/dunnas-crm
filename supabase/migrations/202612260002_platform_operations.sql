-- Operação do control plane: suporte, monitoramento e eventos de segurança.

create table if not exists public.platform_support_tickets (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid references public.tenants(id) on delete set null,
  requester_id uuid references public.profiles(id) on delete set null,
  assignee_id uuid references public.profiles(id) on delete set null,
  subject text not null,
  description text not null default '',
  category text not null default 'other' check (category in ('technical','billing','access','feature','other')),
  priority text not null default 'normal' check (priority in ('low','normal','high','urgent')),
  status text not null default 'open' check (status in ('open','in_progress','waiting_customer','resolved','closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  resolved_at timestamptz
);

create table if not exists public.platform_security_events (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  tenant_id uuid references public.tenants(id) on delete set null,
  event_type text not null,
  severity text not null default 'info' check (severity in ('info','warning','critical')),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.platform_support_tickets enable row level security;
alter table public.platform_security_events enable row level security;

create policy platform_support_all on public.platform_support_tickets for all to authenticated
  using (public.is_platform_admin()) with check (public.is_platform_admin());
create policy tenant_support_read on public.platform_support_tickets for select to authenticated
  using (tenant_id = public.current_tenant_id());
create policy platform_security_read on public.platform_security_events for select to authenticated
  using (public.is_platform_admin());

create or replace function public.platform_write_audit(
  p_tenant uuid, p_operation text, p_result text, p_metadata jsonb default '{}'::jsonb
) returns void language plpgsql security definer set search_path=public as $$
begin
  insert into public.platform_audit_logs(actor_id,tenant_id,operation,result,metadata)
  values(auth.uid(),p_tenant,p_operation,p_result,coalesce(p_metadata,'{}'::jsonb));
  if p_operation like 'tenant.%' or p_operation like 'user.%' or p_operation like 'membership.%'
     or p_operation like 'subscription.%' or p_operation like 'plan.%' or p_operation like 'support.%'
     or p_operation like 'onboarding.%' then
    insert into public.platform_security_events(actor_id,tenant_id,event_type,severity,metadata)
    values(auth.uid(),p_tenant,p_operation,case when p_result='failure' then 'warning' else 'info' end,jsonb_build_object('result',p_result,'details',coalesce(p_metadata,'{}'::jsonb)));
  end if;
end $$;

create or replace function public.platform_permission(p_permission text)
returns boolean language sql stable security definer set search_path=public as $$
  select case
    when p_permission in ('platform.read','support.read','security.read') then exists(
      select 1 from public.platform_memberships where user_id=auth.uid() and role in ('platform_admin','support_readonly'))
    when p_permission in ('platform.write','support.write','security.manage') then public.is_platform_admin()
    else false
  end
$$;
grant execute on function public.platform_permission(text) to authenticated;

create or replace function public.platform_save_support_ticket(
  p_id uuid, p_tenant uuid, p_subject text, p_description text, p_category text,
  p_priority text, p_status text, p_assignee uuid
) returns public.platform_support_tickets language plpgsql security definer set search_path=public as $$
declare saved public.platform_support_tickets;
begin
  if not public.is_platform_admin() then raise exception 'Acesso negado'; end if;
  if nullif(trim(p_subject),'') is null then raise exception 'Assunto obrigatório'; end if;
  if p_id is null then
    insert into public.platform_support_tickets(tenant_id,requester_id,assignee_id,subject,description,category,priority,status,resolved_at)
    values(p_tenant,auth.uid(),p_assignee,trim(p_subject),coalesce(p_description,''),p_category,p_priority,p_status,case when p_status in ('resolved','closed') then now() end)
    returning * into saved;
  else
    update public.platform_support_tickets set tenant_id=p_tenant,assignee_id=p_assignee,subject=trim(p_subject),description=coalesce(p_description,''),category=p_category,priority=p_priority,status=p_status,resolved_at=case when p_status in ('resolved','closed') then coalesce(resolved_at,now()) else null end,updated_at=now()
    where id=p_id returning * into saved;
    if saved.id is null then raise exception 'Chamado não encontrado'; end if;
  end if;
  perform public.platform_write_audit(saved.tenant_id,'support.ticket.saved','success',jsonb_build_object('ticket_id',saved.id,'status',saved.status));
  return saved;
end $$;
grant execute on function public.platform_save_support_ticket(uuid,uuid,text,text,text,text,text,uuid) to authenticated;

create or replace function public.platform_operations_summary()
returns table(open_tickets bigint, critical_incidents bigint, failed_integrations bigint, security_events_24h bigint, tenants_without_subscription bigint)
language sql stable security definer set search_path=public set row_security=off as $$
  select
    (select count(*) from public.platform_support_tickets where status in ('open','in_progress','waiting_customer')),
    (select count(*) from public.platform_incidents where severity in ('critical','error') and status <> 'resolved'),
    (select count(*) from public.tenant_integrations where status='error' or active=false and status='degraded'),
    (select count(*) from public.platform_security_events where created_at >= now()-interval '24 hours'),
    (select count(*) from public.tenants t where t.status='active' and not exists(select 1 from public.saas_subscriptions s where s.tenant_id=t.id and s.status in ('trialing','active','past_due')))
  where public.is_platform_admin()
$$;
grant execute on function public.platform_operations_summary() to authenticated;
