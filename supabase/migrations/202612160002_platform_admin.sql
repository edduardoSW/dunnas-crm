-- Etapa 3: control plane administrativo da EJUVV.
-- Não cria cobrança, assinatura, onboarding ou consumo fictício.

alter table public.tenants add column if not exists plan_code text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname='tenants_plan_code_check' and conrelid='public.tenants'::regclass) then
    alter table public.tenants add constraint tenants_plan_code_check check (plan_code is null or plan_code in ('essential','complete','pro'));
  end if;
end $$;

create table if not exists public.platform_audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid not null references public.profiles(id) on delete restrict,
  tenant_id uuid references public.tenants(id) on delete set null,
  operation text not null,
  result text not null check (result in ('success','failure')),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.platform_audit_logs enable row level security;
drop policy if exists platform_audit_logs_read on public.platform_audit_logs;
create index if not exists platform_audit_logs_created_at_idx on public.platform_audit_logs(created_at desc);
create index if not exists platform_audit_logs_tenant_id_idx on public.platform_audit_logs(tenant_id);

create policy platform_audit_logs_read on public.platform_audit_logs
  for select to authenticated using (public.is_platform_admin());

create or replace function public.platform_usage_summary()
returns table(tenant_id uuid, tenant_name text, ai_requests_today bigint)
language sql stable security definer set search_path=public set row_security=off as $$
  select t.id,t.name,coalesce(sum(u.count),0)::bigint
  from public.tenants t
  left join public.ai_usage u on u.tenant_id=t.id and u.day=current_date
  where public.is_platform_admin()
  group by t.id,t.name
  order by t.name
$$;
grant execute on function public.platform_usage_summary() to authenticated;

create or replace function public.platform_write_audit(
  p_tenant uuid, p_operation text, p_result text, p_metadata jsonb default '{}'::jsonb
) returns void language plpgsql security definer set search_path=public as $$
begin
  insert into public.platform_audit_logs(actor_id,tenant_id,operation,result,metadata)
  values(auth.uid(),p_tenant,p_operation,p_result,coalesce(p_metadata,'{}'::jsonb));
end $$;

create or replace function public.platform_create_tenant(
  p_name text, p_slug text, p_timezone text default 'America/Sao_Paulo', p_plan_code text default null
) returns public.tenants language plpgsql security definer set search_path=public as $$
declare created public.tenants;
begin
  if not public.is_platform_admin() then raise exception 'Acesso negado'; end if;
  if nullif(trim(p_name),'') is null then raise exception 'Nome da empresa é obrigatório'; end if;
  if p_slug !~ '^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$' then raise exception 'Slug inválido'; end if;
  insert into public.tenants(name,slug,timezone,plan_code)
  values(trim(p_name),lower(p_slug),coalesce(nullif(trim(p_timezone),''),'America/Sao_Paulo'),p_plan_code)
  returning * into created;
  perform public.platform_write_audit(created.id,'tenant.created','success',jsonb_build_object('slug',created.slug));
  return created;
exception when others then
  if public.is_platform_admin() then perform public.platform_write_audit(null,'tenant.created','failure',jsonb_build_object('error',sqlerrm)); end if;
  raise;
end $$;

create or replace function public.platform_update_tenant(
  p_tenant uuid, p_name text, p_slug text, p_timezone text, p_plan_code text default null
) returns public.tenants language plpgsql security definer set search_path=public as $$
declare updated public.tenants;
begin
  if not public.is_platform_admin() then raise exception 'Acesso negado'; end if;
  if nullif(trim(p_name),'') is null then raise exception 'Nome da empresa é obrigatório'; end if;
  if p_slug !~ '^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$' then raise exception 'Slug inválido'; end if;
  update public.tenants set name=trim(p_name),slug=lower(p_slug),timezone=coalesce(nullif(trim(p_timezone),''),'America/Sao_Paulo'),plan_code=p_plan_code,updated_at=now()
  where id=p_tenant returning * into updated;
  if updated.id is null then raise exception 'Empresa não encontrada'; end if;
  perform public.platform_write_audit(p_tenant,'tenant.updated','success',jsonb_build_object('slug',updated.slug));
  return updated;
exception when others then
  if public.is_platform_admin() then perform public.platform_write_audit(p_tenant,'tenant.updated','failure',jsonb_build_object('error',sqlerrm)); end if;
  raise;
end $$;

create or replace function public.platform_set_tenant_status(p_tenant uuid, p_status text)
returns public.tenants language plpgsql security definer set search_path=public as $$
declare updated public.tenants;
begin
  if not public.is_platform_admin() then raise exception 'Acesso negado'; end if;
  if p_status not in ('active','suspended','archived') then raise exception 'Status inválido'; end if;
  update public.tenants set status=p_status,updated_at=now() where id=p_tenant returning * into updated;
  if updated.id is null then raise exception 'Empresa não encontrada'; end if;
  perform public.platform_write_audit(p_tenant,'tenant.status_changed','success',jsonb_build_object('status',p_status));
  return updated;
exception when others then
  if public.is_platform_admin() then perform public.platform_write_audit(p_tenant,'tenant.status_changed','failure',jsonb_build_object('error',sqlerrm)); end if;
  raise;
end $$;

create or replace function public.platform_set_membership(
  p_tenant uuid, p_user uuid, p_role text, p_status text default 'active'
) returns public.tenant_memberships language plpgsql security definer set search_path=public as $$
declare changed public.tenant_memberships;
begin
  if not public.is_platform_admin() then raise exception 'Acesso negado'; end if;
  if p_role not in ('tenant_admin','seller','member') then raise exception 'Papel inválido'; end if;
  if p_status not in ('active','invited','suspended','revoked') then raise exception 'Status inválido'; end if;
  if not exists(select 1 from public.tenants where id=p_tenant) then raise exception 'Empresa não encontrada'; end if;
  if not exists(select 1 from public.profiles where id=p_user) then raise exception 'Usuário não encontrado'; end if;
  insert into public.tenant_memberships(tenant_id,user_id,role,status)
  values(p_tenant,p_user,p_role,p_status)
  on conflict(tenant_id,user_id) do update set role=excluded.role,status=excluded.status,updated_at=now()
  returning * into changed;
  perform public.platform_write_audit(p_tenant,'membership.changed','success',jsonb_build_object('user_id',p_user,'role',p_role,'status',p_status));
  return changed;
exception when others then
  if public.is_platform_admin() then perform public.platform_write_audit(p_tenant,'membership.changed','failure',jsonb_build_object('user_id',p_user,'error',sqlerrm)); end if;
  raise;
end $$;

create or replace function public.platform_set_user_status(p_user uuid, p_active boolean)
returns boolean language plpgsql security definer set search_path=public as $$
begin
  if not public.is_platform_admin() then raise exception 'Acesso negado'; end if;
  update public.profiles set active=p_active,updated_at=now() where id=p_user;
  if not found then raise exception 'Usuário não encontrado'; end if;
  update public.tenant_memberships set status=case when p_active and status='suspended' then 'active' when not p_active and status='active' then 'suspended' else status end,updated_at=now() where user_id=p_user;
  perform public.platform_write_audit(null,'user.status_changed','success',jsonb_build_object('user_id',p_user,'active',p_active));
  return p_active;
exception when others then
  if public.is_platform_admin() then perform public.platform_write_audit(null,'user.status_changed','failure',jsonb_build_object('user_id',p_user,'error',sqlerrm)); end if;
  raise;
end $$;

revoke all on function public.platform_create_tenant(text,text,text,text) from public;
revoke all on function public.platform_update_tenant(uuid,text,text,text,text) from public;
revoke all on function public.platform_set_tenant_status(uuid,text) from public;
revoke all on function public.platform_set_membership(uuid,uuid,text,text) from public;
revoke all on function public.platform_set_user_status(uuid,boolean) from public;
grant execute on function public.platform_create_tenant(text,text,text,text) to authenticated;
grant execute on function public.platform_update_tenant(uuid,text,text,text,text) to authenticated;
grant execute on function public.platform_set_tenant_status(uuid,text) to authenticated;
grant execute on function public.platform_set_membership(uuid,uuid,text,text) to authenticated;
grant execute on function public.platform_set_user_status(uuid,boolean) to authenticated;
grant execute on function public.is_platform_admin() to authenticated;
