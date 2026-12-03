-- Dunnas CRM: generated core schema. Review migrations before production execution.
create extension if not exists pgcrypto;
create extension if not exists btree_gist;


create table public.customers (
 id uuid primary key default gen_random_uuid(),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 name text not null,
 phone text not null unique,
 whatsapp text,
 email text,
 city text,
 neighborhood text,
 source text,
 campaign_id uuid,
 first_contact date,
 responsible_id uuid,
 investment_min numeric(14,4) check (investment_min >= 0),
 investment_max numeric(14,4) check (investment_max >= 0),
 expected_purchase date,
 interests text,
 preferences text,
 notes text
);

create table public.properties (
 id uuid primary key default gen_random_uuid(),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 name text not null,
 customer_id uuid not null,
 type text,
 address text,
 area numeric(14,4) check (area >= 0),
 ownership text,
 status text,
 keys_date date,
 architectural_project boolean not null default false,
 floor_plan boolean not null default false,
 architect text,
 notes text
);

create table public.leads (
 id uuid primary key default gen_random_uuid(),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 name text not null,
 customer_id uuid not null,
 source text,
 campaign_id uuid,
 utm_source text,
 utm_medium text,
 utm_campaign text,
 utm_content text,
 utm_term text,
 notes text
);

create table public.deals (
 id uuid primary key default gen_random_uuid(),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 name text not null,
 customer_id uuid not null,
 project_id uuid,
 stage_id uuid not null,
 value numeric(14,4) check (value >= 0),
 responsible_id uuid,
 interests text,
 next_activity text,
 next_activity_at date,
 last_contact date,
 closed_at date,
 loss_reason text,
 notes text
);

create table public.projects (
 id uuid primary key default gen_random_uuid(),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 name text not null,
 customer_id uuid not null,
 property_id uuid,
 location text,
 area numeric(14,4) check (area >= 0),
 start_date date,
 due_date date,
 responsible_id uuid,
 investment numeric(14,4) check (investment >= 0),
 estimated_value numeric(14,4) check (estimated_value >= 0),
 status text,
 notes text
);

create table public.project_rooms (
 id uuid primary key default gen_random_uuid(),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 project_id uuid not null,
 name text not null,
 category text,
 area numeric(14,4) check (area >= 0),
 length numeric(14,4) check (length >= 0),
 width numeric(14,4) check (width >= 0),
 height numeric(14,4) check (height >= 0),
 unit text,
 furniture text,
 materials text,
 color text,
 finish text,
 style text,
 handles text,
 hardware text,
 lighting text,
 appliances text,
 storage_needs text,
 preferences text,
 restrictions text,
 estimated_value numeric(14,4) check (estimated_value >= 0),
 approved_value numeric(14,4) check (approved_value >= 0),
 notes text
);

create table public.room_measurements (
 id uuid primary key default gen_random_uuid(),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 project_id uuid not null,
 room_id uuid,
 name text not null,
 length numeric(14,4) check (length >= 0),
 width numeric(14,4) check (width >= 0),
 height numeric(14,4) check (height >= 0),
 unit text,
 measured_at date,
 responsible_id uuid,
 type text,
 confirmation text,
 notes text
);

create table public.project_references (
 id uuid primary key default gen_random_uuid(),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 project_id uuid not null,
 room_id uuid,
 name text not null,
 type text,
 url text,
 notes text
);

create table public.quotes (
 id uuid primary key default gen_random_uuid(),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 name text not null,
 customer_id uuid not null,
 project_id uuid,
 status text,
 total numeric(14,4) check (total >= 0),
 discount numeric(14,4) check (discount >= 0),
 payment_terms text,
 sent_at date,
 valid_until date,
 loss_reason text,
 notes text
);

create table public.quote_items (
 id uuid primary key default gen_random_uuid(),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 quote_id uuid not null,
 room_id uuid,
 name text not null,
 quantity numeric(14,4) check (quantity >= 0),
 unit_value numeric(14,4) check (unit_value >= 0),
 notes text
);

create table public.appointments (
 id uuid primary key default gen_random_uuid(),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 name text not null,
 customer_id uuid not null,
 project_id uuid,
 type text,
 start_at timestamptz not null,
 end_at timestamptz not null,
 responsible_id uuid not null,
 address text,
 status text not null default 'Agendado',
 notes text
);

create table public.follow_ups (
 id uuid primary key default gen_random_uuid(),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 name text not null,
 customer_id uuid not null,
 project_id uuid,
 priority text,
 due_date date,
 responsible_id uuid,
 status text,
 notes text,
 rule_key text unique
);

create table public.campaigns (
 id uuid primary key default gen_random_uuid(),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 name text not null,
 channel text,
 investment numeric(14,4) check (investment >= 0),
 start_date date,
 end_date date,
 objective text,
 utm_source text,
 utm_medium text,
 utm_campaign text,
 utm_content text,
 utm_term text,
 notes text
);

create table public.customer_notes (
 id uuid primary key default gen_random_uuid(),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 customer_id uuid not null,
 project_id uuid,
 name text not null,
 notes text
);

create table public.after_sales (
 id uuid primary key default gen_random_uuid(),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 name text not null,
 customer_id uuid not null,
 project_id uuid,
 sale_date date,
 delivery_date date,
 installation_date date,
 warranty text,
 assistance text,
 satisfaction text,
 opportunities text,
 notes text
);

create table public.message_templates (
 id uuid primary key default gen_random_uuid(),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 name text not null,
 content text not null
);

create table public.pipeline_stages (
 id uuid primary key default gen_random_uuid(),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 name text not null,
 position integer not null default 0,
 kind text not null default 'open' check (kind in ('open','won','lost'))
);

create table public.settings (
 id uuid primary key default gen_random_uuid(),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 name text not null unique,
 value text not null
);

create table public.profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 name text not null,
 role text not null default 'attendant' check (role in ('admin','attendant')),
 active boolean not null default false
);

create table public.notifications (
 id uuid primary key default gen_random_uuid(),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 name text not null,
 user_id uuid,
 read boolean not null default false,
 entity_id uuid
);

create table public.project_documents (
 id uuid primary key default gen_random_uuid(),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 project_id uuid not null,
 quote_id uuid,
 category text not null,
 name text not null
);

create table public.document_versions (
 id uuid primary key default gen_random_uuid(),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 document_id uuid not null,
 version integer not null,
 path text not null unique,
 mime text not null,
 size bigint not null check(size between 1 and 20971520),
 description text,
 approval text not null default 'Pendente' check(approval in ('Pendente','Aprovado','Recusado')),
 uploaded_by uuid,
 name text
);

create table public.quote_versions (
 id uuid primary key default gen_random_uuid(),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 quote_id uuid not null,
 version integer not null,
 total numeric(14,2),
 status text,
 snapshot jsonb not null,
 actor_id uuid
);

create table public.activity_logs (
 id uuid primary key default gen_random_uuid(),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 name text not null,
 entity_table text not null,
 entity_id uuid not null,
 actor_id uuid
);

create table public.deal_stage_history (
 id uuid primary key default gen_random_uuid(),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 deal_id uuid not null,
 from_stage uuid,
 to_stage uuid not null,
 actor_id uuid,
 loss_reason text
);

create table public.ai_usage (
 id uuid primary key default gen_random_uuid(),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 user_id uuid not null,
 day date not null default current_date,
 count integer not null default 0
);

create table public.ai_generations (
 id uuid primary key default gen_random_uuid(),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 name text,
 user_id uuid not null,
 customer_id uuid not null,
 content text not null,
 model text not null
);

create table public.lead_sources (
 id uuid primary key default gen_random_uuid(),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 name text not null
);

create table public.campaign_clicks (
 id uuid primary key default gen_random_uuid(),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 campaign_id uuid not null,
 utm_source text,
 utm_medium text,
 utm_campaign text,
 utm_content text,
 utm_term text
);

create table public.loss_reasons (
 id uuid primary key default gen_random_uuid(),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 name text not null
);

alter table public.customers add foreign key (campaign_id) references public.campaigns(id) on delete cascade;
create index on public.customers (campaign_id);

alter table public.customers add foreign key (responsible_id) references public.profiles(id) on delete restrict;
create index on public.customers (responsible_id);

alter table public.properties add foreign key (customer_id) references public.customers(id) on delete cascade;
create index on public.properties (customer_id);

alter table public.leads add foreign key (customer_id) references public.customers(id) on delete cascade;
create index on public.leads (customer_id);

alter table public.leads add foreign key (campaign_id) references public.campaigns(id) on delete cascade;
create index on public.leads (campaign_id);

alter table public.deals add foreign key (customer_id) references public.customers(id) on delete cascade;
create index on public.deals (customer_id);

alter table public.deals add foreign key (project_id) references public.projects(id) on delete cascade;
create index on public.deals (project_id);

alter table public.deals add foreign key (stage_id) references public.pipeline_stages(id) on delete restrict;
create index on public.deals (stage_id);

alter table public.deals add foreign key (responsible_id) references public.profiles(id) on delete restrict;
create index on public.deals (responsible_id);

alter table public.projects add foreign key (customer_id) references public.customers(id) on delete cascade;
create index on public.projects (customer_id);

alter table public.projects add foreign key (property_id) references public.properties(id) on delete cascade;
create index on public.projects (property_id);

alter table public.projects add foreign key (responsible_id) references public.profiles(id) on delete restrict;
create index on public.projects (responsible_id);

alter table public.project_rooms add foreign key (project_id) references public.projects(id) on delete cascade;
create index on public.project_rooms (project_id);

alter table public.room_measurements add foreign key (project_id) references public.projects(id) on delete cascade;
create index on public.room_measurements (project_id);

alter table public.room_measurements add foreign key (room_id) references public.project_rooms(id) on delete cascade;
create index on public.room_measurements (room_id);

alter table public.room_measurements add foreign key (responsible_id) references public.profiles(id) on delete restrict;
create index on public.room_measurements (responsible_id);

alter table public.project_references add foreign key (project_id) references public.projects(id) on delete cascade;
create index on public.project_references (project_id);

alter table public.project_references add foreign key (room_id) references public.project_rooms(id) on delete cascade;
create index on public.project_references (room_id);

alter table public.quotes add foreign key (customer_id) references public.customers(id) on delete cascade;
create index on public.quotes (customer_id);

alter table public.quotes add foreign key (project_id) references public.projects(id) on delete cascade;
create index on public.quotes (project_id);

alter table public.quote_items add foreign key (quote_id) references public.quotes(id) on delete cascade;
create index on public.quote_items (quote_id);

alter table public.quote_items add foreign key (room_id) references public.project_rooms(id) on delete cascade;
create index on public.quote_items (room_id);

alter table public.appointments add foreign key (customer_id) references public.customers(id) on delete cascade;
create index on public.appointments (customer_id);

alter table public.appointments add foreign key (project_id) references public.projects(id) on delete cascade;
create index on public.appointments (project_id);

alter table public.appointments add foreign key (responsible_id) references public.profiles(id) on delete restrict;
create index on public.appointments (responsible_id);

alter table public.follow_ups add foreign key (customer_id) references public.customers(id) on delete cascade;
create index on public.follow_ups (customer_id);

alter table public.follow_ups add foreign key (project_id) references public.projects(id) on delete cascade;
create index on public.follow_ups (project_id);

alter table public.follow_ups add foreign key (responsible_id) references public.profiles(id) on delete restrict;
create index on public.follow_ups (responsible_id);

alter table public.customer_notes add foreign key (customer_id) references public.customers(id) on delete cascade;
create index on public.customer_notes (customer_id);

alter table public.customer_notes add foreign key (project_id) references public.projects(id) on delete cascade;
create index on public.customer_notes (project_id);

alter table public.after_sales add foreign key (customer_id) references public.customers(id) on delete cascade;
create index on public.after_sales (customer_id);

alter table public.after_sales add foreign key (project_id) references public.projects(id) on delete cascade;
create index on public.after_sales (project_id);

alter table public.project_documents add foreign key (project_id) references public.projects(id) on delete cascade;
create index on public.project_documents (project_id);

alter table public.project_documents add foreign key (quote_id) references public.quotes(id) on delete cascade;
create index on public.project_documents (quote_id);

alter table public.document_versions add foreign key (document_id) references public.project_documents(id) on delete cascade;
create index on public.document_versions (document_id);

alter table public.document_versions add foreign key (uploaded_by) references public.profiles(id) on delete restrict;
create index on public.document_versions (uploaded_by);

alter table public.quote_versions add foreign key (quote_id) references public.quotes(id) on delete cascade;
create index on public.quote_versions (quote_id);

alter table public.quote_versions add foreign key (actor_id) references public.profiles(id) on delete restrict;
create index on public.quote_versions (actor_id);

alter table public.deal_stage_history add foreign key (deal_id) references public.deals(id) on delete cascade;
create index on public.deal_stage_history (deal_id);

alter table public.deal_stage_history add foreign key (from_stage) references public.pipeline_stages(id) on delete restrict;
create index on public.deal_stage_history (from_stage);

alter table public.deal_stage_history add foreign key (to_stage) references public.pipeline_stages(id) on delete restrict;
create index on public.deal_stage_history (to_stage);

alter table public.deal_stage_history add foreign key (actor_id) references public.profiles(id) on delete restrict;
create index on public.deal_stage_history (actor_id);

alter table public.notifications add foreign key (user_id) references public.profiles(id) on delete restrict;
create index on public.notifications (user_id);

alter table public.ai_generations add foreign key (user_id) references public.profiles(id) on delete restrict;
create index on public.ai_generations (user_id);

alter table public.ai_generations add foreign key (customer_id) references public.customers(id) on delete cascade;
create index on public.ai_generations (customer_id);

alter table public.ai_usage add foreign key (user_id) references public.profiles(id) on delete restrict;
create index on public.ai_usage (user_id);

alter table public.campaign_clicks add foreign key (campaign_id) references public.campaigns(id) on delete cascade;
create index on public.campaign_clicks (campaign_id);

alter table public.activity_logs add foreign key (actor_id) references public.profiles(id) on delete restrict;
create index on public.activity_logs (actor_id);

create unique index customers_email_unique on public.customers(lower(email)) where email is not null and email <> '';
alter table public.customers add constraint phone_format check(phone ~ '^[0-9]{12,15}$');
alter table public.document_versions add unique(document_id,version);
alter table public.quote_versions add unique(quote_id,version);
alter table public.ai_usage add unique(user_id,day);
alter table public.appointments add constraint valid_interval check(end_at > start_at);
alter table public.appointments add constraint no_schedule_overlap exclude using gist (responsible_id with =,tstzrange(start_at,end_at,'[)') with &&) where (status <> 'Cancelado');
alter table public.quotes add constraint rejection_reason check(status <> 'Recusado' or nullif(trim(loss_reason),'') is not null);
create function public.current_role() returns text language sql stable security definer set search_path=public as $$ select role from public.profiles where id=auth.uid() and active $$;
revoke all on function public.current_role() from public; grant execute on function public.current_role() to authenticated;
create function public.on_auth_user() returns trigger language plpgsql security definer set search_path=public as $$ begin insert into public.profiles(id,name,role,active) values(new.id,coalesce(new.raw_user_meta_data->>'name',split_part(new.email,'@',1)),'attendant',false);return new;end $$;
create trigger auth_user_created after insert on auth.users for each row execute function public.on_auth_user();
create function public.touch_updated() returns trigger language plpgsql as $$ begin new.updated_at=now();return new;end $$;
create function public.record_activity() returns trigger language plpgsql security definer set search_path=public as $$ begin insert into public.activity_logs(name,entity_table,entity_id,actor_id) values(TG_OP || ': ' || TG_TABLE_NAME,TG_TABLE_NAME,coalesce(new.id,old.id),auth.uid());return coalesce(new,old);end $$;
create function public.validate_links() returns trigger language plpgsql set search_path=public as $$ declare j jsonb:=to_jsonb(new); begin
 if j->>'customer_id' is not null and j->>'project_id' is not null and not exists(select 1 from projects where id=(j->>'project_id')::uuid and customer_id=(j->>'customer_id')::uuid) then raise exception 'Projeto não pertence ao cliente';end if;
 if j->>'room_id' is not null and j->>'project_id' is not null and not exists(select 1 from project_rooms where id=(j->>'room_id')::uuid and project_id=(j->>'project_id')::uuid) then raise exception 'Ambiente não pertence ao projeto';end if;
 if TG_TABLE_NAME='projects' and j->>'property_id' is not null and not exists(select 1 from properties where id=(j->>'property_id')::uuid and customer_id=(j->>'customer_id')::uuid) then raise exception 'Imóvel não pertence ao cliente';end if;
 return new;end $$;
create function public.validate_deal() returns trigger language plpgsql set search_path=public as $$ declare k text;begin select kind into k from pipeline_stages where id=new.stage_id;if k='lost' and nullif(trim(new.loss_reason),'') is null then raise exception 'Informe o motivo da perda';end if;if k in ('won','lost') then new.closed_at=coalesce(new.closed_at,current_date);else new.closed_at=null;end if;return new;end $$;
create trigger validate_deal before insert or update on public.deals for each row execute function public.validate_deal();
create function public.record_stage() returns trigger language plpgsql security definer set search_path=public as $$ begin if TG_OP='INSERT' or new.stage_id is distinct from old.stage_id then insert into deal_stage_history(deal_id,from_stage,to_stage,actor_id,loss_reason) values(new.id,case when TG_OP='UPDATE' then old.stage_id else null end,new.stage_id,auth.uid(),new.loss_reason);end if;return new;end $$;
create trigger stage_changed after insert or update on public.deals for each row execute function public.record_stage();
create function public.record_quote() returns trigger language plpgsql security definer set search_path=public as $$ begin perform pg_advisory_xact_lock(hashtext(new.id::text));insert into quote_versions(quote_id,version,total,status,snapshot,actor_id) select new.id,coalesce(max(version),0)+1,new.total,new.status,to_jsonb(new),auth.uid() from quote_versions where quote_id=new.id;return new;end $$;
create trigger quote_changed after insert or update on public.quotes for each row execute function public.record_quote();
create function public.protect_last_admin() returns trigger language plpgsql security definer set search_path=public as $$ begin perform pg_advisory_xact_lock(871120);if old.role='admin' and old.active and (TG_OP='DELETE' or new.role<>'admin' or not new.active) and not exists(select 1 from profiles where role='admin' and active and id<>old.id) then raise exception 'Mantenha ao menos um administrador ativo';end if;return coalesce(new,old);end $$;
create trigger last_admin before update or delete on public.profiles for each row execute function public.protect_last_admin();


alter table public.customers enable row level security;
create index on public.customers(created_at);
create trigger touch_updated before update on public.customers for each row execute function public.touch_updated();

create policy customers_read on public.customers for select to authenticated using (public.current_role() is not null);

create policy customers_insert on public.customers for insert to authenticated with check (public.current_role() is not null);
create policy customers_update on public.customers for update to authenticated using (public.current_role() is not null) with check (public.current_role() is not null);
create policy customers_delete on public.customers for delete to authenticated using (public.current_role()='admin');

create trigger audit_change after insert or update or delete on public.customers for each row execute function public.record_activity();

alter table public.properties enable row level security;
create index on public.properties(created_at);
create trigger touch_updated before update on public.properties for each row execute function public.touch_updated();

create policy properties_read on public.properties for select to authenticated using (public.current_role() is not null);

create policy properties_insert on public.properties for insert to authenticated with check (public.current_role() is not null);
create policy properties_update on public.properties for update to authenticated using (public.current_role() is not null) with check (public.current_role() is not null);
create policy properties_delete on public.properties for delete to authenticated using (public.current_role()='admin');

create trigger audit_change after insert or update or delete on public.properties for each row execute function public.record_activity();

alter table public.leads enable row level security;
create index on public.leads(created_at);
create trigger touch_updated before update on public.leads for each row execute function public.touch_updated();

create policy leads_read on public.leads for select to authenticated using (public.current_role() is not null);

create policy leads_insert on public.leads for insert to authenticated with check (public.current_role() is not null);
create policy leads_update on public.leads for update to authenticated using (public.current_role() is not null) with check (public.current_role() is not null);
create policy leads_delete on public.leads for delete to authenticated using (public.current_role()='admin');

create trigger audit_change after insert or update or delete on public.leads for each row execute function public.record_activity();

alter table public.deals enable row level security;
create index on public.deals(created_at);
create trigger touch_updated before update on public.deals for each row execute function public.touch_updated();

create policy deals_read on public.deals for select to authenticated using (public.current_role() is not null);

create policy deals_insert on public.deals for insert to authenticated with check (public.current_role() is not null);
create policy deals_update on public.deals for update to authenticated using (public.current_role() is not null) with check (public.current_role() is not null);
create policy deals_delete on public.deals for delete to authenticated using (public.current_role()='admin');

create trigger audit_change after insert or update or delete on public.deals for each row execute function public.record_activity();

create trigger validate_links before insert or update on public.deals for each row execute function public.validate_links();

alter table public.projects enable row level security;
create index on public.projects(created_at);
create trigger touch_updated before update on public.projects for each row execute function public.touch_updated();

create policy projects_read on public.projects for select to authenticated using (public.current_role() is not null);

create policy projects_insert on public.projects for insert to authenticated with check (public.current_role() is not null);
create policy projects_update on public.projects for update to authenticated using (public.current_role() is not null) with check (public.current_role() is not null);
create policy projects_delete on public.projects for delete to authenticated using (public.current_role()='admin');

create trigger audit_change after insert or update or delete on public.projects for each row execute function public.record_activity();

create trigger validate_links before insert or update on public.projects for each row execute function public.validate_links();

alter table public.project_rooms enable row level security;
create index on public.project_rooms(created_at);
create trigger touch_updated before update on public.project_rooms for each row execute function public.touch_updated();

create policy project_rooms_read on public.project_rooms for select to authenticated using (public.current_role() is not null);

create policy project_rooms_insert on public.project_rooms for insert to authenticated with check (public.current_role() is not null);
create policy project_rooms_update on public.project_rooms for update to authenticated using (public.current_role() is not null) with check (public.current_role() is not null);
create policy project_rooms_delete on public.project_rooms for delete to authenticated using (public.current_role()='admin');

create trigger audit_change after insert or update or delete on public.project_rooms for each row execute function public.record_activity();

create trigger validate_links before insert or update on public.project_rooms for each row execute function public.validate_links();

alter table public.room_measurements enable row level security;
create index on public.room_measurements(created_at);
create trigger touch_updated before update on public.room_measurements for each row execute function public.touch_updated();

create policy room_measurements_read on public.room_measurements for select to authenticated using (public.current_role() is not null);

create policy room_measurements_insert on public.room_measurements for insert to authenticated with check (public.current_role() is not null);
create policy room_measurements_update on public.room_measurements for update to authenticated using (public.current_role() is not null) with check (public.current_role() is not null);
create policy room_measurements_delete on public.room_measurements for delete to authenticated using (public.current_role()='admin');

create trigger audit_change after insert or update or delete on public.room_measurements for each row execute function public.record_activity();

create trigger validate_links before insert or update on public.room_measurements for each row execute function public.validate_links();

alter table public.project_references enable row level security;
create index on public.project_references(created_at);
create trigger touch_updated before update on public.project_references for each row execute function public.touch_updated();

create policy project_references_read on public.project_references for select to authenticated using (public.current_role() is not null);

create policy project_references_insert on public.project_references for insert to authenticated with check (public.current_role() is not null);
create policy project_references_update on public.project_references for update to authenticated using (public.current_role() is not null) with check (public.current_role() is not null);
create policy project_references_delete on public.project_references for delete to authenticated using (public.current_role()='admin');

create trigger audit_change after insert or update or delete on public.project_references for each row execute function public.record_activity();

create trigger validate_links before insert or update on public.project_references for each row execute function public.validate_links();

alter table public.quotes enable row level security;
create index on public.quotes(created_at);
create trigger touch_updated before update on public.quotes for each row execute function public.touch_updated();

create policy quotes_read on public.quotes for select to authenticated using (public.current_role() is not null);

create policy quotes_insert on public.quotes for insert to authenticated with check (public.current_role() is not null);
create policy quotes_update on public.quotes for update to authenticated using (public.current_role() is not null) with check (public.current_role() is not null);
create policy quotes_delete on public.quotes for delete to authenticated using (public.current_role()='admin');

create trigger audit_change after insert or update or delete on public.quotes for each row execute function public.record_activity();

create trigger validate_links before insert or update on public.quotes for each row execute function public.validate_links();

alter table public.quote_items enable row level security;
create index on public.quote_items(created_at);
create trigger touch_updated before update on public.quote_items for each row execute function public.touch_updated();

create policy quote_items_read on public.quote_items for select to authenticated using (public.current_role() is not null);

create policy quote_items_insert on public.quote_items for insert to authenticated with check (public.current_role() is not null);
create policy quote_items_update on public.quote_items for update to authenticated using (public.current_role() is not null) with check (public.current_role() is not null);
create policy quote_items_delete on public.quote_items for delete to authenticated using (public.current_role()='admin');

create trigger audit_change after insert or update or delete on public.quote_items for each row execute function public.record_activity();

alter table public.appointments enable row level security;
create index on public.appointments(created_at);
create trigger touch_updated before update on public.appointments for each row execute function public.touch_updated();

create policy appointments_read on public.appointments for select to authenticated using (public.current_role() is not null);

create policy appointments_insert on public.appointments for insert to authenticated with check (public.current_role() is not null);
create policy appointments_update on public.appointments for update to authenticated using (public.current_role() is not null) with check (public.current_role() is not null);
create policy appointments_delete on public.appointments for delete to authenticated using (public.current_role()='admin');

create trigger audit_change after insert or update or delete on public.appointments for each row execute function public.record_activity();

create trigger validate_links before insert or update on public.appointments for each row execute function public.validate_links();

alter table public.follow_ups enable row level security;
create index on public.follow_ups(created_at);
create trigger touch_updated before update on public.follow_ups for each row execute function public.touch_updated();

create policy follow_ups_read on public.follow_ups for select to authenticated using (public.current_role() is not null);

create policy follow_ups_insert on public.follow_ups for insert to authenticated with check (public.current_role() is not null);
create policy follow_ups_update on public.follow_ups for update to authenticated using (public.current_role() is not null) with check (public.current_role() is not null);
create policy follow_ups_delete on public.follow_ups for delete to authenticated using (public.current_role()='admin');

create trigger audit_change after insert or update or delete on public.follow_ups for each row execute function public.record_activity();

create trigger validate_links before insert or update on public.follow_ups for each row execute function public.validate_links();

alter table public.campaigns enable row level security;
create index on public.campaigns(created_at);
create trigger touch_updated before update on public.campaigns for each row execute function public.touch_updated();

create policy campaigns_read on public.campaigns for select to authenticated using (public.current_role()='admin');

create policy campaigns_insert on public.campaigns for insert to authenticated with check (public.current_role()='admin');
create policy campaigns_update on public.campaigns for update to authenticated using (public.current_role()='admin') with check (public.current_role()='admin');
create policy campaigns_delete on public.campaigns for delete to authenticated using (public.current_role()='admin');

create trigger audit_change after insert or update or delete on public.campaigns for each row execute function public.record_activity();

alter table public.customer_notes enable row level security;
create index on public.customer_notes(created_at);
create trigger touch_updated before update on public.customer_notes for each row execute function public.touch_updated();

create policy customer_notes_read on public.customer_notes for select to authenticated using (public.current_role() is not null);

create policy customer_notes_insert on public.customer_notes for insert to authenticated with check (public.current_role() is not null);
create policy customer_notes_update on public.customer_notes for update to authenticated using (public.current_role() is not null) with check (public.current_role() is not null);
create policy customer_notes_delete on public.customer_notes for delete to authenticated using (public.current_role()='admin');

create trigger audit_change after insert or update or delete on public.customer_notes for each row execute function public.record_activity();

create trigger validate_links before insert or update on public.customer_notes for each row execute function public.validate_links();

alter table public.after_sales enable row level security;
create index on public.after_sales(created_at);
create trigger touch_updated before update on public.after_sales for each row execute function public.touch_updated();

create policy after_sales_read on public.after_sales for select to authenticated using (public.current_role() is not null);

create policy after_sales_insert on public.after_sales for insert to authenticated with check (public.current_role() is not null);
create policy after_sales_update on public.after_sales for update to authenticated using (public.current_role() is not null) with check (public.current_role() is not null);
create policy after_sales_delete on public.after_sales for delete to authenticated using (public.current_role()='admin');

create trigger audit_change after insert or update or delete on public.after_sales for each row execute function public.record_activity();

create trigger validate_links before insert or update on public.after_sales for each row execute function public.validate_links();

alter table public.message_templates enable row level security;
create index on public.message_templates(created_at);
create trigger touch_updated before update on public.message_templates for each row execute function public.touch_updated();

create policy message_templates_read on public.message_templates for select to authenticated using (public.current_role() is not null);

create policy message_templates_insert on public.message_templates for insert to authenticated with check (public.current_role() is not null);
create policy message_templates_update on public.message_templates for update to authenticated using (public.current_role() is not null) with check (public.current_role() is not null);
create policy message_templates_delete on public.message_templates for delete to authenticated using (public.current_role()='admin');

create trigger audit_change after insert or update or delete on public.message_templates for each row execute function public.record_activity();

alter table public.pipeline_stages enable row level security;
create index on public.pipeline_stages(created_at);
create trigger touch_updated before update on public.pipeline_stages for each row execute function public.touch_updated();

create policy pipeline_stages_read on public.pipeline_stages for select to authenticated using (public.current_role() is not null);

create policy pipeline_stages_insert on public.pipeline_stages for insert to authenticated with check (public.current_role()='admin');
create policy pipeline_stages_update on public.pipeline_stages for update to authenticated using (public.current_role()='admin') with check (public.current_role()='admin');
create policy pipeline_stages_delete on public.pipeline_stages for delete to authenticated using (public.current_role()='admin');

create trigger audit_change after insert or update or delete on public.pipeline_stages for each row execute function public.record_activity();

alter table public.settings enable row level security;
create index on public.settings(created_at);
create trigger touch_updated before update on public.settings for each row execute function public.touch_updated();

create policy settings_read on public.settings for select to authenticated using (public.current_role()='admin');

create policy settings_insert on public.settings for insert to authenticated with check (public.current_role()='admin');
create policy settings_update on public.settings for update to authenticated using (public.current_role()='admin') with check (public.current_role()='admin');
create policy settings_delete on public.settings for delete to authenticated using (public.current_role()='admin');

create trigger audit_change after insert or update or delete on public.settings for each row execute function public.record_activity();

alter table public.profiles enable row level security;
create index on public.profiles(created_at);
create trigger touch_updated before update on public.profiles for each row execute function public.touch_updated();

create policy profiles_read on public.profiles for select to authenticated using (public.current_role() is not null);

create policy profiles_insert on public.profiles for insert to authenticated with check (public.current_role()='admin');
create policy profiles_update on public.profiles for update to authenticated using (public.current_role()='admin') with check (public.current_role()='admin');
create policy profiles_delete on public.profiles for delete to authenticated using (public.current_role()='admin');

create trigger audit_change after insert or update or delete on public.profiles for each row execute function public.record_activity();

alter table public.notifications enable row level security;
create index on public.notifications(created_at);
create trigger touch_updated before update on public.notifications for each row execute function public.touch_updated();

create policy notifications_read on public.notifications for select to authenticated using ((public.current_role() is not null) and (user_id=auth.uid() or public.current_role()='admin'));

create policy notifications_insert on public.notifications for insert to authenticated with check (public.current_role() is not null);
create policy notifications_update on public.notifications for update to authenticated using (public.current_role() is not null) with check (public.current_role() is not null);
create policy notifications_delete on public.notifications for delete to authenticated using (public.current_role()='admin');

alter table public.project_documents enable row level security;
create index on public.project_documents(created_at);
create trigger touch_updated before update on public.project_documents for each row execute function public.touch_updated();

create policy project_documents_read on public.project_documents for select to authenticated using (public.current_role() is not null);

create trigger audit_change after insert or update or delete on public.project_documents for each row execute function public.record_activity();

alter table public.document_versions enable row level security;
create index on public.document_versions(created_at);
create trigger touch_updated before update on public.document_versions for each row execute function public.touch_updated();

create policy document_versions_read on public.document_versions for select to authenticated using (public.current_role() is not null);

alter table public.quote_versions enable row level security;
create index on public.quote_versions(created_at);
create trigger touch_updated before update on public.quote_versions for each row execute function public.touch_updated();

create policy quote_versions_read on public.quote_versions for select to authenticated using (public.current_role() is not null);

alter table public.activity_logs enable row level security;
create index on public.activity_logs(created_at);
create trigger touch_updated before update on public.activity_logs for each row execute function public.touch_updated();

create policy activity_logs_read on public.activity_logs for select to authenticated using (public.current_role() is not null);

alter table public.deal_stage_history enable row level security;
create index on public.deal_stage_history(created_at);
create trigger touch_updated before update on public.deal_stage_history for each row execute function public.touch_updated();

create policy deal_stage_history_read on public.deal_stage_history for select to authenticated using (public.current_role() is not null);

alter table public.ai_usage enable row level security;
create index on public.ai_usage(created_at);
create trigger touch_updated before update on public.ai_usage for each row execute function public.touch_updated();

create policy ai_usage_read on public.ai_usage for select to authenticated using (public.current_role()='admin');

alter table public.ai_generations enable row level security;
create index on public.ai_generations(created_at);
create trigger touch_updated before update on public.ai_generations for each row execute function public.touch_updated();

create policy ai_generations_read on public.ai_generations for select to authenticated using ((public.current_role() is not null) and (user_id=auth.uid() or public.current_role()='admin'));

alter table public.lead_sources enable row level security;
create index on public.lead_sources(created_at);
create trigger touch_updated before update on public.lead_sources for each row execute function public.touch_updated();

create policy lead_sources_read on public.lead_sources for select to authenticated using (public.current_role() is not null);

create policy lead_sources_insert on public.lead_sources for insert to authenticated with check (public.current_role()='admin');
create policy lead_sources_update on public.lead_sources for update to authenticated using (public.current_role()='admin') with check (public.current_role()='admin');
create policy lead_sources_delete on public.lead_sources for delete to authenticated using (public.current_role()='admin');

create trigger audit_change after insert or update or delete on public.lead_sources for each row execute function public.record_activity();

alter table public.campaign_clicks enable row level security;
create index on public.campaign_clicks(created_at);
create trigger touch_updated before update on public.campaign_clicks for each row execute function public.touch_updated();

create policy campaign_clicks_read on public.campaign_clicks for select to authenticated using (public.current_role()='admin');

alter table public.loss_reasons enable row level security;
create index on public.loss_reasons(created_at);
create trigger touch_updated before update on public.loss_reasons for each row execute function public.touch_updated();

create policy loss_reasons_read on public.loss_reasons for select to authenticated using (public.current_role() is not null);

create policy loss_reasons_insert on public.loss_reasons for insert to authenticated with check (public.current_role()='admin');
create policy loss_reasons_update on public.loss_reasons for update to authenticated using (public.current_role()='admin') with check (public.current_role()='admin');
create policy loss_reasons_delete on public.loss_reasons for delete to authenticated using (public.current_role()='admin');

create trigger audit_change after insert or update or delete on public.loss_reasons for each row execute function public.record_activity();

insert into public.pipeline_stages(name,position,kind) values ('Novo lead',0,'open'),('Primeiro contato',1,'open'),('Levantamento das necessidades',2,'open'),('Aguardando planta ou medidas',3,'open'),('Elaboração do projeto e orçamento',4,'open'),('Apresentação do projeto',5,'open'),('Negociação',6,'open'),('Venda concluída',7,'won'),('Venda perdida',8,'lost');
insert into public.settings(name,value) values ('follow_up_days','5'),('quote_expiry_days','3'),('stalled_deal_days','7');
insert into public.message_templates(name,content) values ('Primeiro contato','Olá, {nome}! Sou da Dunnas Planejados. Quais ambientes você gostaria de transformar?'),('Acompanhar orçamento','Olá, {nome}! Conseguiu avaliar a proposta? Estou à disposição para conversar sobre os detalhes.');
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values ('project-documents','project-documents',false,20971520,array['application/pdf','image/png','image/jpeg','image/webp','application/octet-stream','application/zip','application/x-zip-compressed','image/vnd.dwg','image/vnd.dxf','application/acad','application/x-dwg']);
create policy documents_read on storage.objects for select to authenticated using(bucket_id='project-documents' and public.current_role() is not null and exists(select 1 from public.projects where id::text=(storage.foldername(storage.objects.name))[1]));
create policy documents_upload on storage.objects for insert to authenticated with check(bucket_id='project-documents' and public.current_role() is not null and exists(select 1 from public.projects where id::text=(storage.foldername(storage.objects.name))[1]));
create policy documents_remove on storage.objects for delete to authenticated using(bucket_id='project-documents' and (public.current_role()='admin' or (owner_id=auth.uid()::text and not exists(select 1 from public.document_versions where path=storage.objects.name))));
