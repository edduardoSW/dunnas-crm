import {writeFileSync} from 'node:fs';
import {extendedEntities} from '../src/lib/extendedEntities.ts';
const sql=[],refs=[];
for(const [table,e] of Object.entries(extendedEntities)){
 const columns=['id uuid primary key default gen_random_uuid()','created_at timestamptz not null default now()','updated_at timestamptz not null default now()'];
 for(const f of e.fields){let type=f.ref?'uuid':f.type==='number'?`numeric(14,2) check(${f.key}>=0)`:f.type==='checkbox'?'boolean not null default false':f.type==='date'?'date':f.type==='datetime-local'?'timestamptz':'text';if(f.required)type+=' not null';columns.push(`${f.key} ${type}`);if(f.ref)refs.push([table,f.key,f.ref]);}
 sql.push(`create table public.${table}(${columns.join(',')});\nalter table public.${table} enable row level security;`);
 const write=e.admin?"public.current_role()='admin'":"public.current_role() is not null";
 const read=['price_packages','availability_rules','schedule_blocks','business_profile'].includes(table)?'public.current_role() is not null':write;
 sql.push(`create policy ${table}_read on public.${table} for select to authenticated using(${read});create policy ${table}_insert on public.${table} for insert to authenticated with check(${write});create policy ${table}_update on public.${table} for update to authenticated using(${write}) with check(${write});create policy ${table}_delete on public.${table} for delete to authenticated using(public.current_role()='admin');create trigger touch_updated before update on public.${table} for each row execute function public.touch_updated();create trigger audit_change after insert or update or delete on public.${table} for each row execute function public.record_activity();`);
 if(e.fields.some(f=>f.key==='project_id'))sql.push(`create trigger validate_links before insert or update on public.${table} for each row execute function public.validate_links();`);
}
for(const [table,key,target] of refs)sql.push(`alter table public.${table} add foreign key(${key}) references public.${target}(id) on delete ${target==='customers'||target==='projects'?'cascade':'restrict'};create index on public.${table}(${key});`);
writeFileSync('supabase/migrations/202612020003_extended_modules.sql',sql.join('\n'));
