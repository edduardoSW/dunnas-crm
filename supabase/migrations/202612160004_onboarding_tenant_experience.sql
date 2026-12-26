-- Etapa 5: onboarding, identidade e experiência configurável por tenant.

create table if not exists public.tenant_business_profiles (
  tenant_id uuid primary key references public.tenants(id) on delete cascade,
  legal_name text not null default '', trade_name text not null default '', cnpj text not null default '',
  segment text not null default 'custom', contact_email text not null default '', contact_phone text not null default '',
  responsible_name text not null default '', responsible_email text not null default '', primary_admin_id uuid references public.profiles(id) on delete set null,
  onboarding_status text not null default 'started' check (onboarding_status in ('started','awaiting_information','configuring','awaiting_validation','ready','active')),
  onboarding_step integer not null default 1 check (onboarding_step between 1 and 8), created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.tenant_onboarding_checklist (
  tenant_id uuid not null references public.tenants(id) on delete cascade, item_key text not null, completed boolean not null default false,
  required boolean not null default true, completed_at timestamptz, updated_at timestamptz not null default now(), primary key(tenant_id,item_key)
);
create table if not exists public.tenant_experience_configs (
  tenant_id uuid primary key references public.tenants(id) on delete cascade,
  draft jsonb not null default '{}'::jsonb, published jsonb not null default '{}'::jsonb, version integer not null default 1,
  updated_by uuid references public.profiles(id) on delete set null, published_at timestamptz, updated_at timestamptz not null default now()
);
create table if not exists public.tenant_experience_versions (
  id uuid primary key default gen_random_uuid(), tenant_id uuid not null references public.tenants(id) on delete cascade,
  version integer not null, config jsonb not null default '{}'::jsonb, actor_id uuid not null references public.profiles(id) on delete restrict,
  action text not null check (action in ('draft_saved','published','restored','template_applied')), created_at timestamptz not null default now(), unique(tenant_id,version)
);
create table if not exists public.saas_segment_templates (
  id uuid primary key default gen_random_uuid(), code text not null unique, name text not null, segment text not null,
  description text not null default '', config jsonb not null default '{}'::jsonb, active boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.tenant_invites (
  id uuid primary key default gen_random_uuid(), tenant_id uuid not null references public.tenants(id) on delete cascade,
  email text not null, role text not null check(role in ('tenant_admin','seller','member')), status text not null default 'pending' check(status in ('pending','sent','accepted','expired','revoked')),
  invited_by uuid not null references public.profiles(id) on delete restrict, created_at timestamptz not null default now(), accepted_at timestamptz
);

insert into public.saas_segment_templates(code,name,segment,description,config) values
('custom_furniture','Marcenarias e móveis planejados','furniture','Projetos, orçamento e instalação.', '{"home_page":"overview","labels":{"customers":"Clientes","deals":"Projetos comerciais","quotes":"Orçamentos"},"funnel":[{"key":"qualification","label":"Qualificação"},{"key":"design","label":"Projeto e planta"},{"key":"quote","label":"Orçamento"},{"key":"installation","label":"Instalação"}],"menu_order":["overview","deals","customers","projects","quotes","appointments"]}'),
('service_provider','Prestadores de serviços','services','Atendimento, agenda e follow-up.', '{"home_page":"overview","labels":{"deals":"Oportunidades","projects":"Serviços"},"funnel":[{"key":"new","label":"Novo contato"},{"key":"proposal","label":"Proposta"},{"key":"scheduled","label":"Agendado"},{"key":"completed","label":"Concluído"}],"menu_order":["overview","customers","deals","appointments","follow_ups"]}'),
('commerce','Empresas comerciais','commerce','Funil, clientes e relatórios comerciais.', '{"home_page":"deals","labels":{"deals":"Vendas","quotes":"Propostas"},"funnel":[{"key":"lead","label":"Lead"},{"key":"qualified","label":"Qualificado"},{"key":"won","label":"Ganho"}],"menu_order":["overview","deals","customers","reports","campaigns"]}'),
('professional_services','Empresas de serviços profissionais','professional_services','Relacionamento e carteira de clientes.', '{"home_page":"customers","labels":{"customers":"Carteira","deals":"Oportunidades"},"funnel":[{"key":"contact","label":"Contato"},{"key":"diagnosis","label":"Diagnóstico"},{"key":"proposal","label":"Proposta"},{"key":"contracted","label":"Contratado"}],"menu_order":["overview","customers","deals","appointments","reports"]}')
on conflict(code) do nothing;

alter table public.tenant_business_profiles enable row level security;
alter table public.tenant_onboarding_checklist enable row level security;
alter table public.tenant_experience_configs enable row level security;
alter table public.tenant_experience_versions enable row level security;
alter table public.saas_segment_templates enable row level security;
alter table public.tenant_invites enable row level security;
drop policy if exists platform_business_profiles on public.tenant_business_profiles;
drop policy if exists tenant_business_profile_read on public.tenant_business_profiles;
drop policy if exists platform_checklist on public.tenant_onboarding_checklist;
drop policy if exists tenant_checklist_read on public.tenant_onboarding_checklist;
drop policy if exists platform_experience on public.tenant_experience_configs;
drop policy if exists tenant_experience_read on public.tenant_experience_configs;
drop policy if exists platform_experience_versions on public.tenant_experience_versions;
drop policy if exists platform_segment_templates on public.saas_segment_templates;
drop policy if exists platform_invites on public.tenant_invites;
create policy platform_business_profiles on public.tenant_business_profiles for all to authenticated using(public.is_platform_admin()) with check(public.is_platform_admin());
create policy tenant_business_profile_read on public.tenant_business_profiles for select to authenticated using(public.tenant_member(tenant_id));
create policy platform_checklist on public.tenant_onboarding_checklist for all to authenticated using(public.is_platform_admin()) with check(public.is_platform_admin());
create policy tenant_checklist_read on public.tenant_onboarding_checklist for select to authenticated using(public.tenant_member(tenant_id));
create policy platform_experience on public.tenant_experience_configs for all to authenticated using(public.is_platform_admin()) with check(public.is_platform_admin());
create policy tenant_experience_read on public.tenant_experience_configs for select to authenticated using(public.tenant_member(tenant_id));
create policy platform_experience_versions on public.tenant_experience_versions for select to authenticated using(public.is_platform_admin());
create policy platform_segment_templates on public.saas_segment_templates for all to authenticated using(public.is_platform_admin()) with check(public.is_platform_admin());
create policy platform_invites on public.tenant_invites for all to authenticated using(public.is_platform_admin()) with check(public.is_platform_admin());

create or replace function public.platform_start_onboarding(p_name text,p_slug text,p_segment text,p_plan uuid)
returns public.tenants language plpgsql security definer set search_path=public as $$
declare created public.tenants; item text;
begin
  if not public.is_platform_admin() then raise exception 'Acesso negado'; end if;
  insert into public.tenants(name,slug,status) values(trim(p_name),lower(trim(p_slug)),'suspended') returning * into created;
  insert into public.tenant_business_profiles(tenant_id,trade_name,segment) values(created.id,trim(p_name),coalesce(nullif(p_segment,''),'custom'));
  foreach item in array array['business_profile','plan','branding','primary_admin','users','features','integrations','validated'] loop insert into public.tenant_onboarding_checklist(tenant_id,item_key,required) values(created.id,item,item not in ('integrations')); end loop;
  if p_plan is not null then insert into public.saas_subscriptions(tenant_id,plan_id,status,monthly_price) select created.id,id,'trialing',coalesce(monthly_price,0) from public.saas_plans where id=p_plan; update public.tenant_onboarding_checklist set completed=true,completed_at=now() where tenant_id=created.id and item_key='plan'; end if;
  insert into public.tenant_experience_configs(tenant_id,draft,published) values(created.id,'{}'::jsonb,'{}'::jsonb);
  perform public.platform_write_audit(created.id,'onboarding.started','success',jsonb_build_object('segment',p_segment)); return created;
exception when others then if public.is_platform_admin() then perform public.platform_write_audit(null,'onboarding.started','failure',jsonb_build_object('error',sqlerrm)); end if; raise;
end $$;

create or replace function public.platform_save_onboarding(p_tenant uuid,p_profile jsonb,p_checklist jsonb,p_step integer,p_status text)
returns public.tenant_business_profiles language plpgsql security definer set search_path=public as $$
declare saved public.tenant_business_profiles; item jsonb;
begin
  if not public.is_platform_admin() then raise exception 'Acesso negado'; end if;
  update public.tenant_business_profiles set legal_name=coalesce(p_profile->>'legal_name',legal_name),trade_name=coalesce(p_profile->>'trade_name',trade_name),cnpj=coalesce(p_profile->>'cnpj',cnpj),segment=coalesce(p_profile->>'segment',segment),contact_email=coalesce(p_profile->>'contact_email',contact_email),contact_phone=coalesce(p_profile->>'contact_phone',contact_phone),responsible_name=coalesce(p_profile->>'responsible_name',responsible_name),responsible_email=coalesce(p_profile->>'responsible_email',responsible_email),onboarding_step=coalesce(p_step,onboarding_step),onboarding_status=coalesce(p_status,onboarding_status),updated_at=now() where tenant_id=p_tenant returning * into saved;
  if saved.tenant_id is null then raise exception 'Empresa não encontrada'; end if;
  for item in select * from jsonb_array_elements(coalesce(p_checklist,'[]'::jsonb)) loop update public.tenant_onboarding_checklist set completed=coalesce((item->>'completed')::boolean,false),completed_at=case when coalesce((item->>'completed')::boolean,false) then now() else null end,updated_at=now() where tenant_id=p_tenant and item_key=item->>'key'; end loop;
  perform public.platform_write_audit(p_tenant,'onboarding.updated','success',jsonb_build_object('step',saved.onboarding_step,'status',saved.onboarding_status)); return saved;
end $$;

create or replace function public.platform_save_experience_draft(p_tenant uuid,p_config jsonb)
returns public.tenant_experience_configs language plpgsql security definer set search_path=public as $$
declare saved public.tenant_experience_configs;
begin
  if not public.is_platform_admin() then raise exception 'Acesso negado'; end if;
  update public.tenant_experience_configs set draft=coalesce(p_config,'{}'::jsonb),updated_by=auth.uid(),updated_at=now() where tenant_id=p_tenant returning * into saved;
  if saved.tenant_id is null then raise exception 'Configuração não encontrada'; end if;
  insert into public.tenant_experience_versions(tenant_id,version,config,actor_id,action) values(p_tenant,saved.version,saved.draft,auth.uid(),'draft_saved') on conflict(tenant_id,version) do update set config=excluded.config,actor_id=excluded.actor_id,action=excluded.action;
  return saved;
end $$;

create or replace function public.platform_publish_experience(p_tenant uuid)
returns public.tenant_experience_configs language plpgsql security definer set search_path=public as $$
declare saved public.tenant_experience_configs; next_version integer;
begin
  if not public.is_platform_admin() then raise exception 'Acesso negado'; end if;
  update public.tenant_experience_configs set published=draft,version=version+1,published_at=now(),updated_by=auth.uid(),updated_at=now() where tenant_id=p_tenant returning * into saved;
  if saved.tenant_id is null then raise exception 'Configuração não encontrada'; end if;
  next_version:=saved.version; insert into public.tenant_experience_versions(tenant_id,version,config,actor_id,action) values(p_tenant,next_version,saved.published,auth.uid(),'published'); return saved;
end $$;

create or replace function public.platform_apply_segment_template(p_tenant uuid,p_template uuid)
returns public.tenant_experience_configs language plpgsql security definer set search_path=public as $$
declare template jsonb; saved public.tenant_experience_configs;
begin
  if not public.is_platform_admin() then raise exception 'Acesso negado'; end if;
  select config into template from public.saas_segment_templates where id=p_template and active;
  if template is null then raise exception 'Modelo não encontrado'; end if;
  update public.tenant_experience_configs set draft=template,updated_by=auth.uid(),updated_at=now() where tenant_id=p_tenant returning * into saved;
  insert into public.tenant_experience_versions(tenant_id,version,config,actor_id,action) values(p_tenant,saved.version,template,auth.uid(),'template_applied') on conflict(tenant_id,version) do update set config=excluded.config,action=excluded.action; return saved;
end $$;

create or replace function public.platform_activate_onboarding(p_tenant uuid)
returns public.tenants language plpgsql security definer set search_path=public as $$
declare result public.tenants; missing integer;
begin
  if not public.is_platform_admin() then raise exception 'Acesso negado'; end if;
  select count(*) into missing from public.tenant_onboarding_checklist where tenant_id=p_tenant and required and not completed;
  if missing > 0 then raise exception 'Onboarding incompleto: % requisito(s) pendente(s)',missing; end if;
  update public.tenants set status='active',updated_at=now() where id=p_tenant returning * into result;
  update public.tenant_business_profiles set onboarding_status='active',updated_at=now() where tenant_id=p_tenant;
  perform public.platform_write_audit(p_tenant,'onboarding.activated','success','{}'::jsonb); return result;
end $$;

grant execute on function public.platform_start_onboarding(text,text,text,uuid) to authenticated;
grant execute on function public.platform_save_onboarding(uuid,jsonb,jsonb,integer,text) to authenticated;
grant execute on function public.platform_save_experience_draft(uuid,jsonb) to authenticated;
grant execute on function public.platform_publish_experience(uuid) to authenticated;
grant execute on function public.platform_apply_segment_template(uuid,uuid) to authenticated;
grant execute on function public.platform_activate_onboarding(uuid) to authenticated;
