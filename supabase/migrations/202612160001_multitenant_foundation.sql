-- Etapa 2: fundação multi-tenant.
-- Esta migration é destinada a desenvolvimento/homologação. O backfill abaixo
-- cria o tenant inicial da Dunnas; produção exige plano de backfill e backup.

create table if not exists public.tenants (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$'),
  name text not null,
  status text not null default 'active' check (status in ('active','suspended','archived')),
  timezone text not null default 'America/Sao_Paulo',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.tenant_memberships (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('tenant_admin','seller','member')),
  status text not null default 'active' check (status in ('active','invited','suspended','revoked')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id,user_id)
);

create table if not exists public.platform_memberships (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  role text not null check (role in ('platform_admin','support_readonly')),
  created_at timestamptz not null default now()
);

create table if not exists public.tenant_settings (
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  name text not null,
  value jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (tenant_id,name)
);

create table if not exists public.user_tenant_context (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  updated_at timestamptz not null default now()
);

insert into public.tenants(id,slug,name)
values ('00000000-0000-4000-8000-000000000101','dunnas','Dunnas Planejados')
on conflict (id) do update set name=excluded.name;

create or replace function public.current_tenant_id() returns uuid
language sql stable security definer set search_path=public set row_security=off as $$
  select coalesce(
    (select c.tenant_id
     from public.user_tenant_context c
     join public.tenant_memberships m on m.user_id=c.user_id and m.tenant_id=c.tenant_id and m.status='active'
     join public.profiles p on p.id=c.user_id and p.active
     join public.tenants t on t.id=c.tenant_id and t.status='active'
     where c.user_id=auth.uid()),
    case when current_setting('request.jwt.claim.role',true)='service_role'
      then '00000000-0000-4000-8000-000000000101'::uuid else null end
  )
$$;

create or replace function public.is_platform_admin() returns boolean
language sql stable security definer set search_path=public set row_security=off as $$
  select exists(select 1 from public.platform_memberships where user_id=auth.uid() and role='platform_admin')
$$;

create or replace function public.current_tenant_role() returns text
language sql stable security definer set search_path=public set row_security=off as $$
  select m.role
  from public.tenant_memberships m
  where m.user_id=auth.uid() and m.tenant_id=public.current_tenant_id() and m.status='active'
$$;

create or replace function public.current_role() returns text
language sql stable security definer set search_path=public set row_security=off as $$
  select case when public.current_tenant_role()='tenant_admin' then 'admin'
              when public.current_tenant_role() in ('seller','member') then 'attendant'
              else null end
$$;

create or replace function public.tenant_member(p_tenant uuid) returns boolean
language sql stable security definer set search_path=public set row_security=off as $$
  select p_tenant is not null and exists(
    select 1 from public.tenant_memberships m
    join public.tenants t on t.id=m.tenant_id and t.status='active'
    join public.profiles p on p.id=m.user_id and p.active
    where m.tenant_id=p_tenant and m.user_id=auth.uid() and m.status='active'
  )
$$;

create or replace function public.set_active_tenant(p_tenant uuid) returns public.tenants
language plpgsql security definer set search_path=public set row_security=off as $$
declare selected public.tenants;
begin
  select t.* into selected
  from public.tenants t
  join public.tenant_memberships m on m.tenant_id=t.id
  join public.profiles p on p.id=m.user_id and p.active
  where t.id=p_tenant and t.status='active' and m.user_id=auth.uid() and m.status='active';
  if selected.id is null then raise exception 'Tenant não autorizado'; end if;
  insert into public.user_tenant_context(user_id,tenant_id,updated_at)
  values(auth.uid(),selected.id,now())
  on conflict(user_id) do update set tenant_id=excluded.tenant_id,updated_at=now();
  return selected;
end $$;

revoke all on function public.set_active_tenant(uuid) from public;
grant execute on function public.set_active_tenant(uuid) to authenticated;
grant execute on function public.set_active_tenant(uuid) to service_role;
revoke all on function public.current_tenant_id() from public;
grant execute on function public.current_tenant_id() to authenticated;
revoke all on function public.current_tenant_role() from public;
grant execute on function public.current_tenant_role() to authenticated;
grant execute on function public.current_tenant_id() to anon;
grant execute on function public.current_tenant_role() to anon;
grant execute on function public.current_role() to anon;
grant execute on function public.tenant_member(uuid) to anon,authenticated;
grant execute on function public.current_tenant_id() to service_role;
grant execute on function public.current_tenant_role() to service_role;
grant execute on function public.current_role() to service_role;
grant execute on function public.tenant_member(uuid) to service_role;

-- Os triggers de auditoria existentes executam durante o backfill; redefina-os
-- antes de atualizar as tabelas para que o tenant seja propagado ao log.
alter table public.activity_logs add column if not exists tenant_id uuid;
create or replace function public.record_activity() returns trigger
language plpgsql security definer set search_path=public as $$
declare row_tenant uuid;
begin
  row_tenant:=coalesce((to_jsonb(new)->>'tenant_id')::uuid,(to_jsonb(old)->>'tenant_id')::uuid,public.current_tenant_id());
  if row_tenant is not null then
    insert into public.activity_logs(name,entity_table,entity_id,actor_id,tenant_id)
    values(TG_OP || ': ' || TG_TABLE_NAME,TG_TABLE_NAME,coalesce(new.id,old.id),auth.uid(),row_tenant);
  end if;
  return coalesce(new,old);
end $$;

do $$
declare t text;
begin
  foreach t in array array[
    'customers','properties','leads','deals','projects','project_rooms','room_measurements','project_references',
    'quotes','quote_items','appointments','follow_ups','campaigns','customer_notes','after_sales','message_templates',
    'pipeline_stages','settings','notifications','project_documents','document_versions','quote_versions','activity_logs',
    'deal_stage_history','ai_usage','ai_generations','lead_sources','campaign_clicks','loss_reasons','privacy_jobs',
    'conversations','messages','whatsapp_integrations','catalog_items','price_packages','contracts','installments',
    'receipts','installations','installation_checks','installation_members','warranties','service_tickets','partners',
    'partner_referrals','commissions','availability_rules','schedule_blocks','briefings','room_materials','business_profile',
    'calendar_connections','calendar_event_links','calendar_oauth_states','calendar_outbox','marketing_integrations',
    'marketing_metric_snapshots','strategic_analyses','ai_budget_limits','ai_budget_usage','grounding_sources',
    'ai_grounding_sources','google_account_guests','google_calendar_events'
  ] loop
    if to_regclass('public.'||t) is not null then
      execute format('alter table public.%I add column if not exists tenant_id uuid',t);
      execute format('update public.%I set tenant_id=$1 where tenant_id is null',t) using '00000000-0000-4000-8000-000000000101'::uuid;
      execute format('alter table public.%I alter column tenant_id set default public.current_tenant_id()',t);
      execute format('alter table public.%I alter column tenant_id set not null',t);
      execute format('create index if not exists %I on public.%I(tenant_id)',t||'_tenant_id_idx',t);
    end if;
  end loop;
end $$;

alter table public.ai_usage drop constraint if exists ai_usage_user_id_day_key;
create unique index if not exists ai_usage_tenant_user_day_key on public.ai_usage(tenant_id,user_id,day);

insert into public.tenant_memberships(tenant_id,user_id,role,status)
select '00000000-0000-4000-8000-000000000101',p.id,
       case when p.role='admin' then 'tenant_admin' else 'seller' end,
       'active'
from public.profiles p
on conflict(tenant_id,user_id) do update set role=excluded.role,status=excluded.status;

create or replace function public.record_activity() returns trigger
language plpgsql security definer set search_path=public as $$
declare row_tenant uuid;
begin
  row_tenant:=coalesce((to_jsonb(new)->>'tenant_id')::uuid,(to_jsonb(old)->>'tenant_id')::uuid,public.current_tenant_id());
  if row_tenant is not null then
    insert into public.activity_logs(name,entity_table,entity_id,actor_id,tenant_id)
    values(TG_OP || ': ' || TG_TABLE_NAME,TG_TABLE_NAME,coalesce(new.id,old.id),auth.uid(),row_tenant);
  end if;
  return coalesce(new,old);
end $$;

create or replace function public.record_stage() returns trigger
language plpgsql security definer set search_path=public as $$
begin
  if TG_OP='INSERT' or new.stage_id is distinct from old.stage_id then
    insert into public.deal_stage_history(deal_id,from_stage,to_stage,actor_id,loss_reason,tenant_id)
    values(new.id,case when TG_OP='UPDATE' then old.stage_id else null end,new.stage_id,auth.uid(),new.loss_reason,new.tenant_id);
  end if;
  return new;
end $$;

create or replace function public.record_quote() returns trigger
language plpgsql security definer set search_path=public as $$
begin
  perform pg_advisory_xact_lock(hashtext(new.id::text));
  insert into public.quote_versions(quote_id,version,total,status,snapshot,actor_id,tenant_id)
  select new.id,coalesce(max(version),0)+1,new.total,new.status,to_jsonb(new),auth.uid(),new.tenant_id
  from public.quote_versions where quote_id=new.id;
  return new;
end $$;

create or replace function public.reserve_ai_usage(p_user uuid) returns integer
language plpgsql security definer set search_path=public as $$
declare n integer; lim integer; selected_tenant uuid; tenant_count integer;
begin
  select tenant_id into selected_tenant from public.user_tenant_context where user_id=p_user;
  if selected_tenant is null then
    select count(*),min(tenant_id) into tenant_count,selected_tenant
    from public.tenant_memberships where user_id=p_user and status='active';
    if tenant_count<>1 then raise exception 'Tenant da cota de IA não identificado'; end if;
  end if;
  select coalesce((select ai_daily_limit::integer from public.business_profile where tenant_id=selected_tenant order by created_at limit 1),50) into lim;
  select count into n from public.ai_usage where user_id=p_user and tenant_id=selected_tenant and day=current_date;
  if coalesce(n,0)>=lim then raise exception 'Limite diário de IA atingido'; end if;
  insert into public.ai_usage(user_id,tenant_id,day,count) values(p_user,selected_tenant,current_date,1)
  on conflict(tenant_id,user_id,day) do update set count=public.ai_usage.count+1 returning count into n;
  return n;
end $$;

create or replace function public.enqueue_customer_erasure(p_customer uuid,p_actor uuid) returns uuid
language plpgsql security definer set search_path=public as $$
declare job uuid; paths jsonb; selected_tenant uuid;
begin
  if not exists(select 1 from public.profiles where id=p_actor and active and role='admin') then raise exception 'Acesso negado'; end if;
  select tenant_id into selected_tenant from public.customers where id=p_customer;
  if selected_tenant is null then raise exception 'Cliente não encontrado'; end if;
  select coalesce(jsonb_agg(v.path),'[]'::jsonb) into paths
  from public.document_versions v join public.project_documents d on d.id=v.document_id
  join public.projects p on p.id=d.project_id where p.customer_id=p_customer;
  insert into public.privacy_jobs(customer_id,paths,tenant_id) values(p_customer,paths,selected_tenant) returning id into job;
  delete from public.activity_logs where tenant_id=selected_tenant and ((entity_table='customers' and entity_id=p_customer) or entity_id in(select id from public.projects where customer_id=p_customer) or entity_id in(select id from public.quotes where customer_id=p_customer) or entity_id in(select id from public.deals where customer_id=p_customer) or entity_id in(select id from public.customer_notes where customer_id=p_customer));
  delete from public.document_versions where document_id in(select id from public.project_documents where project_id in(select id from public.projects where customer_id=p_customer));
  delete from public.project_documents where project_id in(select id from public.projects where customer_id=p_customer);
  delete from public.customers where id=p_customer;
  insert into public.activity_logs(name,entity_table,entity_id,actor_id,tenant_id) values('Exclusão de dados pessoais solicitada','privacy_jobs',job,p_actor,selected_tenant);
  return job;
end $$;

create or replace function public.validate_tenant_links() returns trigger
language plpgsql security definer set search_path=public set row_security=off as $$
declare link text; parts text[]; parent_tenant uuid; row_json jsonb:=to_jsonb(new);
begin
  foreach link in array array[
    'customer_id:customers','project_id:projects','property_id:properties','deal_id:deals','quote_id:quotes',
    'room_id:project_rooms','conversation_id:conversations','installation_id:installations','partner_id:partners',
    'campaign_id:campaigns','appointment_id:appointments','document_id:project_documents'
  ] loop
    parts:=string_to_array(link,':');
    if row_json ? parts[1] and nullif(row_json->>parts[1],'') is not null then
      execute format('select tenant_id from public.%I where id=$1',parts[2]) into parent_tenant using (row_json->>parts[1])::uuid;
      if parent_tenant is not null and parent_tenant<>new.tenant_id then
        raise exception 'Relacionamento entre tenants não permitido';
      end if;
    end if;
  end loop;
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array[
    'customers','properties','leads','deals','projects','project_rooms','room_measurements','project_references',
    'quotes','quote_items','appointments','follow_ups','campaigns','customer_notes','after_sales','message_templates',
    'pipeline_stages','settings','notifications','project_documents','document_versions','quote_versions','activity_logs',
    'deal_stage_history','ai_usage','ai_generations','lead_sources','campaign_clicks','loss_reasons','privacy_jobs',
    'conversations','messages','whatsapp_integrations','catalog_items','price_packages','contracts','installments',
    'receipts','installations','installation_checks','installation_members','warranties','service_tickets','partners',
    'partner_referrals','commissions','availability_rules','schedule_blocks','briefings','room_materials','business_profile',
    'calendar_connections','calendar_event_links','calendar_oauth_states','calendar_outbox','marketing_integrations',
    'marketing_metric_snapshots','strategic_analyses','ai_budget_limits','ai_budget_usage','grounding_sources',
    'ai_grounding_sources','google_account_guests','google_calendar_events'
  ] loop
    if to_regclass('public.'||t) is not null then
      execute format('drop trigger if exists tenant_links on public.%I',t);
      execute format('create constraint trigger tenant_links after insert or update on public.%I deferrable initially immediate for each row execute function public.validate_tenant_links()',t);
      execute format('alter table public.%I enable row level security',t);
      execute format('drop policy if exists tenant_boundary_%I on public.%I',t,t);
      execute format('create policy tenant_boundary_%I on public.%I as restrictive for all to authenticated using(public.tenant_member(tenant_id)) with check(public.tenant_member(tenant_id))',t,t);
    end if;
  end loop;
end $$;

alter table public.tenants enable row level security;
alter table public.tenant_memberships enable row level security;
alter table public.platform_memberships enable row level security;
alter table public.tenant_settings enable row level security;
alter table public.user_tenant_context enable row level security;

drop policy if exists tenants_read on public.tenants;
drop policy if exists memberships_read on public.tenant_memberships;
drop policy if exists memberships_write on public.tenant_memberships;
drop policy if exists platform_memberships_read on public.platform_memberships;
drop policy if exists tenant_settings_access on public.tenant_settings;
drop policy if exists profiles_tenant_boundary on public.profiles;

create policy tenants_read on public.tenants for select to authenticated using(public.tenant_member(id) or public.is_platform_admin());
create policy memberships_read on public.tenant_memberships for select to authenticated using(user_id=auth.uid() or public.is_platform_admin() or (tenant_id=public.current_tenant_id() and public.current_tenant_role()='tenant_admin'));
create policy memberships_write on public.tenant_memberships for all to authenticated using(public.is_platform_admin() or (tenant_id=public.current_tenant_id() and public.current_tenant_role()='tenant_admin')) with check(public.is_platform_admin() or (tenant_id=public.current_tenant_id() and public.current_tenant_role()='tenant_admin'));
create policy platform_memberships_read on public.platform_memberships for select to authenticated using(user_id=auth.uid() or public.is_platform_admin());
create policy tenant_settings_access on public.tenant_settings for all to authenticated using(public.tenant_member(tenant_id) and public.current_tenant_role()='tenant_admin') with check(public.tenant_member(tenant_id) and public.current_tenant_role()='tenant_admin');

create policy profiles_tenant_boundary on public.profiles as restrictive for all to authenticated using(
  exists(select 1 from public.tenant_memberships m where m.user_id=profiles.id and m.tenant_id=public.current_tenant_id() and m.status in ('active','invited'))
  or profiles.id=auth.uid() or public.is_platform_admin()
) with check(
  exists(select 1 from public.tenant_memberships m where m.user_id=profiles.id and m.tenant_id=public.current_tenant_id() and m.status in ('active','invited'))
  or profiles.id=auth.uid() or public.is_platform_admin()
);

drop policy if exists documents_read on storage.objects;
drop policy if exists documents_upload on storage.objects;
drop policy if exists documents_remove on storage.objects;
drop policy if exists documents_tenant_boundary on storage.objects;
create policy documents_read on storage.objects for select to authenticated using(bucket_id='project-documents' and exists(select 1 from public.projects p where p.id::text=(storage.foldername(storage.objects.name))[1] and p.tenant_id=public.current_tenant_id()));
create policy documents_upload on storage.objects for insert to authenticated with check(bucket_id='project-documents' and exists(select 1 from public.projects p where p.id::text=(storage.foldername(storage.objects.name))[1] and p.tenant_id=public.current_tenant_id()));
create policy documents_remove on storage.objects for delete to authenticated using(bucket_id='project-documents' and (public.current_tenant_role()='tenant_admin' or (owner_id=auth.uid()::text and not exists(select 1 from public.document_versions where path=storage.objects.name))));
