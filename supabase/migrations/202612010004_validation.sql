-- Personal-data deletion must go through the authenticated privacy function,
-- which also schedules cleanup of private objects.
drop policy customers_delete on public.customers;
alter table public.customers add constraint customer_name_nonempty check(length(trim(name)) between 2 and 200);
alter table public.customers add constraint investment_range check(investment_max is null or investment_min is null or investment_max>=investment_min);
alter table public.settings add constraint valid_setting check(case when name in ('follow_up_days','quote_expiry_days','stalled_deal_days') then case when value ~ '^[0-9]{1,3}$' then value::integer between 1 and 365 else false end when name='brand_logo_url' then value ~ '^https://' else false end);
create function public.block_orphan_files() returns trigger language plpgsql security definer set search_path=public as $$ begin
 if auth.uid() is not null then
  if TG_TABLE_NAME='projects' and exists(select 1 from project_documents where project_id=old.id) then raise exception 'Este projeto possui arquivos. Use a exclusão de dados do cliente para incluir a limpeza dos documentos.';end if;
 end if;return old;end $$;
create trigger preserve_project_files before delete on public.projects for each row execute function public.block_orphan_files();
alter table public.project_documents drop constraint project_documents_quote_id_fkey;
alter table public.project_documents add foreign key(quote_id) references public.quotes(id) on delete set null;
-- Storage cleanup for customer erasure is performed by a service-only transaction.
create function public.validate_setting() returns trigger language plpgsql as $$ begin
 if new.name in ('follow_up_days','quote_expiry_days','stalled_deal_days') then
  if new.value !~ '^[0-9]{1,3}$' then raise exception 'Informe um prazo entre 1 e 365 dias';end if;
  if new.value::integer not between 1 and 365 then raise exception 'Informe um prazo entre 1 e 365 dias';end if;
 end if;return new;end $$;
create trigger setting_validated before insert or update on public.settings for each row execute function public.validate_setting();
