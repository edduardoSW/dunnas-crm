-- Keep existing stage identifiers and histories. Rename only the original seeded labels.
update pipeline_stages set name=case name when 'Novo lead' then 'Novo contato' when 'Primeiro contato' then 'Qualificação' when 'Levantamento das necessidades' then 'Visita agendada' when 'Aguardando planta ou medidas' then 'Medição' when 'Elaboração do projeto e orçamento' then 'Projeto 3D' when 'Apresentação do projeto' then 'Orçamento' when 'Venda concluída' then 'Contrato fechado' when 'Venda perdida' then 'Perdido' else name end;
insert into pipeline_stages(name,position,kind,color) select v.name,v.position,'won',v.color from (values('Produção',8,'#1e40af'),('Montagem',9,'#0d9488'),('Pós-venda',10,'#166534')) v(name,position,color) where not exists(select 1 from pipeline_stages s where s.name=v.name);
update pipeline_stages set position=11 where name='Perdido';
update pipeline_stages set color=case name when 'Novo contato' then '#64748b' when 'Qualificação' then '#2563eb' when 'Visita agendada' then '#0891b2' when 'Medição' then '#9333ea' when 'Projeto 3D' then '#4f46e5' when 'Orçamento' then '#ea580c' when 'Negociação' then '#ca8a04' when 'Contrato fechado' then '#16a34a' when 'Perdido' then '#dc2626' else color end;
create table public.installation_members(id uuid primary key default gen_random_uuid(),installation_id uuid not null references public.installations(id) on delete cascade,responsible_id uuid not null references public.profiles(id),appointment_id uuid references public.appointments(id) on delete set null,name text not null,created_at timestamptz not null default now(),updated_at timestamptz not null default now(),unique(installation_id,responsible_id));
alter table public.installation_members enable row level security;
grant select,insert,update,delete on public.installation_members to authenticated;
create policy installation_members_read on public.installation_members for select to authenticated using(public.current_role() is not null);
create policy installation_members_write on public.installation_members for all to authenticated using(public.current_role() is not null) with check(public.current_role() is not null);
create trigger audit_change after insert or update or delete on public.installation_members for each row execute function public.record_activity();
create trigger touch_updated before update on public.installation_members for each row execute function public.touch_updated();
create function public.operational_links() returns trigger language plpgsql set search_path=public as $$ declare j jsonb:=to_jsonb(new);project uuid;customer uuid;begin
 project=nullif(j->>'project_id','')::uuid;customer=nullif(j->>'customer_id','')::uuid;
 if project is not null then
  if j->>'quote_id' is not null and not exists(select 1 from quotes where id=(j->>'quote_id')::uuid and project_id=project) then raise exception 'Orçamento não pertence ao projeto';end if;
  if j->>'warranty_id' is not null and not exists(select 1 from warranties where id=(j->>'warranty_id')::uuid and project_id=project) then raise exception 'Garantia não pertence ao projeto';end if;
  if j->>'installation_id' is not null and not exists(select 1 from installations where id=(j->>'installation_id')::uuid and project_id=project) then raise exception 'Montagem não pertence ao projeto';end if;
  if j->>'ticket_id' is not null and not exists(select 1 from service_tickets where id=(j->>'ticket_id')::uuid and project_id=project) then raise exception 'Chamado não pertence ao projeto';end if;
  if j->>'deal_id' is not null and not exists(select 1 from deals where id=(j->>'deal_id')::uuid and project_id=project) then raise exception 'Negociação não pertence ao projeto';end if;
 end if;
 if customer is not null and j->>'appointment_id' is not null and not exists(select 1 from appointments where id=(j->>'appointment_id')::uuid and customer_id=customer) then raise exception 'Compromisso não pertence ao cliente';end if;
 if TG_TABLE_NAME='installations' and j->>'status'='Concluída' and (not coalesce((j->>'customer_approved')::boolean,false) or exists(select 1 from installation_checks where installation_id=new.id and not completed)) then raise exception 'Conclua o checklist e registre a aprovação do cliente';end if;
 if TG_TABLE_NAME='service_tickets' and j->>'status'='Resolvido' and nullif(trim(j->>'resolution'),'') is null then raise exception 'Informe a resolução do chamado';end if;
 return new;end $$;
create trigger operational_links before insert or update on public.contracts for each row execute function public.operational_links();
create trigger operational_links before insert or update on public.installations for each row execute function public.operational_links();
create trigger operational_links before insert or update on public.service_tickets for each row execute function public.operational_links();
create trigger operational_links before insert or update on public.project_documents for each row execute function public.operational_links();
create trigger operational_links before insert or update on public.partner_referrals for each row execute function public.operational_links();
alter table public.warranties add check(years between 0 and 100 and years=trunc(years));
alter table public.installments add check(due_date is not null and amount>0);
