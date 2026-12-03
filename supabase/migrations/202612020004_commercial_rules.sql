create function public.validate_financial_record() returns trigger language plpgsql set search_path=public as $$
declare cap numeric; used numeric; parent uuid;
begin
 if TG_TABLE_NAME='installments' then
  perform 1 from contracts where id=new.contract_id for update;
  select total into cap from contracts where id=new.contract_id;
  select coalesce(sum(amount),0) into used from installments where contract_id=new.contract_id and id<>new.id;
  if used+new.amount>cap then raise exception 'Parcelas excedem o valor do contrato';end if;
  if new.amount<(select coalesce(sum(amount),0) from receipts where installment_id=new.id) then raise exception 'Valor inferior aos recebimentos já registrados';end if;
 elsif TG_TABLE_NAME='receipts' then
  perform 1 from installments where id=new.installment_id for update;
  select amount into cap from installments where id=new.installment_id;
  select coalesce(sum(amount),0) into used from receipts where installment_id=new.installment_id and id<>new.id;
  if used+new.amount>cap then raise exception 'Recebimento excede o saldo da parcela';end if;
  if new.amount<=0 or new.paid_at is null then raise exception 'Informe valor positivo e data do recebimento';end if;
 elsif TG_TABLE_NAME='contracts' then
  if new.total<(select coalesce(sum(amount),0) from installments where contract_id=new.id) then raise exception 'Contrato inferior ao parcelamento existente';end if;
 elsif TG_TABLE_NAME='commissions' then
  if new.percent>100 then raise exception 'Percentual deve estar entre 0 e 100';end if;
  select total into cap from contracts where id=new.contract_id;
  new.amount=round(cap*new.percent/100,2);
  if coalesce(new.paid_amount,0)>new.amount then raise exception 'Comissão paga excede o valor previsto';end if;
 end if;return new;
end $$;
create trigger financial_validate before insert or update on public.installments for each row execute function public.validate_financial_record();
create trigger financial_validate before insert or update on public.receipts for each row execute function public.validate_financial_record();
create trigger financial_validate before insert or update on public.contracts for each row execute function public.validate_financial_record();
create trigger financial_validate before insert or update on public.commissions for each row execute function public.validate_financial_record();
alter table public.partners add check(commission_percent between 0 and 100);
alter table public.availability_rules add check(start_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' and end_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' and start_time<end_time);
alter table public.availability_rules add check(weekday in ('0','1','2','3','4','5','6') and duration_minutes between 5 and 480 and buffer_minutes between 0 and 240);
alter table public.schedule_blocks add check(end_at>start_at);
alter table public.business_profile add check(ai_daily_limit between 1 and 1000);
create function public.installation_defaults() returns trigger language plpgsql security definer set search_path=public as $$ begin
 insert into installation_checks(installation_id,name,responsible_id) select new.id,unnest(array['Conferência das peças','Nivelamento','Regulagem das portas','Conferência das ferragens','Verificação dos acabamentos','Limpeza do ambiente','Registro fotográfico','Aprovação final']),new.responsible_id;return new;end $$;
create trigger installation_created after insert on public.installations for each row execute function public.installation_defaults();
create function public.warranty_dates() returns trigger language plpgsql as $$ begin
 if new.starts_at is not null then new.expires_at=(new.starts_at+make_interval(years=>new.years::integer))::date;end if;return new;end $$;
create trigger warranty_dates before insert or update on public.warranties for each row execute function public.warranty_dates();
alter table public.project_documents add column room_id uuid references public.project_rooms(id),add column installation_id uuid references public.installations(id),add column ticket_id uuid references public.service_tickets(id);
create policy documents_update_metadata on public.project_documents for update to authenticated using(public.current_role() is not null) with check(public.current_role() is not null);
create trigger document_links before insert or update on public.project_documents for each row execute function public.validate_links();
alter table public.quotes add column kind text not null default 'Externo' check(kind in ('Externo','Estimativa','Definitivo')),add column delivery_terms text,add column warranty_terms text;
alter table public.quote_items add column catalog_item_id uuid references public.catalog_items(id),add column package_id uuid references public.price_packages(id),add column materials text,add column finish text;
create or replace function public.reserve_ai_usage(p_user uuid) returns integer language plpgsql security definer set search_path=public as $$ declare n integer;lim integer;begin
 perform pg_advisory_xact_lock(hashtext(p_user::text||current_date::text));
 if not exists(select 1 from profiles where id=p_user and active) then raise exception 'Acesso negado';end if;
 select coalesce((select ai_daily_limit::integer from business_profile order by created_at limit 1),50) into lim;
 select count into n from ai_usage where user_id=p_user and day=current_date;
 if coalesce(n,0)>=lim then raise exception 'Limite diário atingido';end if;
 insert into ai_usage(user_id,day,count) values(p_user,current_date,1) on conflict(user_id,day) do update set count=ai_usage.count+1 returning count into n;return n;end $$;
