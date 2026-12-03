import { mkdirSync, writeFileSync } from 'node:fs';
import { entities } from '../src/lib/entities.ts';
const out = [];
const add = (s) => out.push(s);
add(`-- Dunnas CRM: generated core schema. Review migrations before production execution.
create extension if not exists pgcrypto;
create extension if not exists btree_gist;
`);
const extra = {
  profiles: {
    id: 'uuid primary key references auth.users(id) on delete cascade',
    active: 'boolean not null default false',
    role: "text not null default 'attendant' check (role in ('admin','attendant'))",
  },
  customers: { phone: 'text not null unique', email: 'text', name: 'text not null' },
  pipeline_stages: {
    kind: "text not null default 'open' check (kind in ('open','won','lost'))",
    position: 'integer not null default 0',
  },
  appointments: { status: "text not null default 'Agendado'", responsible_id: 'uuid not null' },
  project_documents: {
    project_id: 'uuid not null',
    quote_id: 'uuid',
    category: 'text not null',
    name: 'text not null',
  },
  document_versions: {
    document_id: 'uuid not null',
    version: 'integer not null',
    path: 'text not null unique',
    mime: 'text not null',
    size: 'bigint not null check(size between 1 and 20971520)',
    description: 'text',
    approval:
      "text not null default 'Pendente' check(approval in ('Pendente','Aprovado','Recusado'))",
    uploaded_by: 'uuid',
    name: 'text',
  },
  quote_versions: {
    quote_id: 'uuid not null',
    version: 'integer not null',
    total: 'numeric(14,2)',
    status: 'text',
    snapshot: 'jsonb not null',
    actor_id: 'uuid',
  },
  activity_logs: {
    name: 'text not null',
    entity_table: 'text not null',
    entity_id: 'uuid not null',
    actor_id: 'uuid',
  },
  deal_stage_history: {
    deal_id: 'uuid not null',
    from_stage: 'uuid',
    to_stage: 'uuid not null',
    actor_id: 'uuid',
    loss_reason: 'text',
  },
  follow_ups: { rule_key: 'text unique' },
  notifications: {
    name: 'text not null',
    user_id: 'uuid',
    read: 'boolean not null default false',
    entity_id: 'uuid',
  },
  ai_generations: {
    name: 'text',
    user_id: 'uuid not null',
    customer_id: 'uuid not null',
    content: 'text not null',
    model: 'text not null',
  },
  ai_usage: {
    user_id: 'uuid not null',
    day: 'date not null default current_date',
    count: 'integer not null default 0',
  },
  campaign_clicks: {
    campaign_id: 'uuid not null',
    utm_source: 'text',
    utm_medium: 'text',
    utm_campaign: 'text',
    utm_content: 'text',
    utm_term: 'text',
  },
  settings: { name: 'text not null unique', value: 'text not null' },
};
const refs = [];
for (const [table, e] of Object.entries(entities)) {
  const cols = {
    id: 'uuid primary key default gen_random_uuid()',
    created_at: 'timestamptz not null default now()',
    updated_at: 'timestamptz not null default now()',
  };
  for (const f of e.fields) {
    let type = f.ref
      ? 'uuid'
      : f.type === 'number'
        ? `numeric(14,4) check (${f.key} >= 0)`
        : f.type === 'checkbox'
          ? 'boolean not null default false'
          : f.type === 'date'
            ? 'date'
            : f.type === 'datetime-local'
              ? 'timestamptz'
              : 'text';
    if (f.required && !type.includes('not null')) type += ' not null';
    cols[f.key] = type;
    if (f.ref) refs.push([table, f.key, f.ref]);
  }
  Object.assign(cols, extra[table]);
  add(
    `create table public.${table} (\n ${Object.entries(cols)
      .map(([k, v]) => `${k} ${v}`)
      .join(',\n ')}\n);`,
  );
}
refs.push(
  ['project_documents', 'project_id', 'projects'],
  ['project_documents', 'quote_id', 'quotes'],
  ['document_versions', 'document_id', 'project_documents'],
  ['document_versions', 'uploaded_by', 'profiles'],
  ['quote_versions', 'quote_id', 'quotes'],
  ['quote_versions', 'actor_id', 'profiles'],
  ['deal_stage_history', 'deal_id', 'deals'],
  ['deal_stage_history', 'from_stage', 'pipeline_stages'],
  ['deal_stage_history', 'to_stage', 'pipeline_stages'],
  ['deal_stage_history', 'actor_id', 'profiles'],
  ['notifications', 'user_id', 'profiles'],
  ['ai_generations', 'user_id', 'profiles'],
  ['ai_generations', 'customer_id', 'customers'],
  ['ai_usage', 'user_id', 'profiles'],
  ['campaign_clicks', 'campaign_id', 'campaigns'],
  ['activity_logs', 'actor_id', 'profiles'],
);
for (const [table, col, target] of refs) {
  add(
    `alter table public.${table} add foreign key (${col}) references public.${target}(id) on delete ${target === 'profiles' ? 'restrict' : target === 'pipeline_stages' ? 'restrict' : 'cascade'};\ncreate index on public.${table} (${col});`,
  );
}
add(`create unique index customers_email_unique on public.customers(lower(email)) where email is not null and email <> '';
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
`);
const readonly = [
  'activity_logs',
  'deal_stage_history',
  'quote_versions',
  'ai_usage',
  'ai_generations',
  'document_versions',
  'campaign_clicks',
];
for (const [table, e] of Object.entries(entities)) {
  add(
    `alter table public.${table} enable row level security;\ncreate index on public.${table}(created_at);\ncreate trigger touch_updated before update on public.${table} for each row execute function public.touch_updated();`,
  );
  const access =
    e.admin && !['profiles', 'pipeline_stages', 'lead_sources', 'loss_reasons'].includes(table)
      ? `public.current_role()='admin'`
      : `public.current_role() is not null`;
  const read = ['ai_generations', 'notifications'].includes(table)
    ? `(${access}) and (user_id=auth.uid() or public.current_role()='admin')`
    : access;
  add(
    `create policy ${table}_read on public.${table} for select to authenticated using (${read});`,
  );
  if (!readonly.includes(table) && table !== 'project_documents') {
    const write = e.admin ? `public.current_role()='admin'` : access;
    add(
      `create policy ${table}_insert on public.${table} for insert to authenticated with check (${write});\ncreate policy ${table}_update on public.${table} for update to authenticated using (${write}) with check (${write});\ncreate policy ${table}_delete on public.${table} for delete to authenticated using (public.current_role()='admin');`,
    );
  }
  if (!readonly.includes(table) && table !== 'notifications')
    add(
      `create trigger audit_change after insert or update or delete on public.${table} for each row execute function public.record_activity();`,
    );
  if (e.fields.some((f) => f.key === 'project_id') || table === 'projects')
    add(
      `create trigger validate_links before insert or update on public.${table} for each row execute function public.validate_links();`,
    );
}
add(`insert into public.pipeline_stages(name,position,kind) values ${['Novo lead', 'Primeiro contato', 'Levantamento das necessidades', 'Aguardando planta ou medidas', 'Elaboração do projeto e orçamento', 'Apresentação do projeto', 'Negociação', 'Venda concluída', 'Venda perdida'].map((s, i) => `('${s}',${i},'${i === 7 ? 'won' : i === 8 ? 'lost' : 'open'}')`).join(',')};
insert into public.settings(name,value) values ('follow_up_days','5'),('quote_expiry_days','3'),('stalled_deal_days','7');
insert into public.message_templates(name,content) values ('Primeiro contato','Olá, {nome}! Sou da Dunnas Planejados. Quais ambientes você gostaria de transformar?'),('Acompanhar orçamento','Olá, {nome}! Conseguiu avaliar a proposta? Estou à disposição para conversar sobre os detalhes.');
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values ('project-documents','project-documents',false,20971520,array['application/pdf','image/png','image/jpeg','image/webp','application/octet-stream','application/zip','application/x-zip-compressed','image/vnd.dwg','image/vnd.dxf','application/acad','application/x-dwg']);
create policy documents_read on storage.objects for select to authenticated using(bucket_id='project-documents' and public.current_role() is not null and exists(select 1 from public.projects where id::text=(storage.foldername(storage.objects.name))[1]));
create policy documents_upload on storage.objects for insert to authenticated with check(bucket_id='project-documents' and public.current_role() is not null and exists(select 1 from public.projects where id::text=(storage.foldername(storage.objects.name))[1]));
create policy documents_remove on storage.objects for delete to authenticated using(bucket_id='project-documents' and (public.current_role()='admin' or (owner_id=auth.uid()::text and not exists(select 1 from public.document_versions where path=storage.objects.name))));
`);
mkdirSync('supabase/migrations', { recursive: true });
writeFileSync('supabase/migrations/202612010001_core.sql', out.join('\n\n'));
