-- Calculated quotes are saved atomically; historical snapshots include their items.
alter table public.quotes add column items_snapshot jsonb not null default '[]';
create function public.calculate_quote(p_quote uuid,p_header jsonb,p_items jsonb) returns uuid language plpgsql security invoker set search_path=public as $$
declare q uuid:=coalesce(p_quote,gen_random_uuid());i jsonb;price numeric;subtotal numeric:=0;discount numeric;items jsonb:='[]';quantity numeric;project uuid:=(p_header->>'project_id')::uuid;
begin
 if public.current_role() is null then raise exception 'Acesso negado';end if;
 perform pg_advisory_xact_lock(hashtext(q::text));
 if jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items) not between 1 and 100 then raise exception 'Informe de 1 a 100 itens';end if;
 if p_quote is not null and not exists(select 1 from quotes where id=p_quote) then raise exception 'Orçamento não encontrado';end if;
 if p_header->>'kind' not in ('Estimativa','Definitivo') then raise exception 'Tipo inválido';end if;
 for i in select value from jsonb_array_elements(p_items) loop
  quantity=(i->>'quantity')::numeric;
  if quantity is null or quantity<=0 or quantity>100000 then raise exception 'Quantidade inválida';end if;
  if nullif(i->>'package_id','') is not null then
   select price_packages.price into price from price_packages where id=(i->>'package_id')::uuid and active;
  else select catalog_items.price into price from catalog_items where id=(i->>'catalog_item_id')::uuid and status in ('Dispon?vel','Sob encomenda');end if;
  if price is null then raise exception 'Cadastre o preço do item ou pacote ativo';end if;
  if nullif(i->>'room_id','') is not null and not exists(select 1 from project_rooms where id=(i->>'room_id')::uuid and project_id=project) then raise exception 'Ambiente não pertence ao projeto';end if;
  subtotal=subtotal+round(price*quantity,2);
  items=items||jsonb_build_array(i||jsonb_build_object('unit_value',price,'quantity',quantity,'line_total',round(price*quantity,2)));
 end loop;
 discount=coalesce((p_header->>'discount')::numeric,0);
 if discount<0 or discount>subtotal then raise exception 'Desconto inválido';end if;
 insert into quotes(id,name,customer_id,project_id,status,total,discount,payment_terms,valid_until,notes,kind,delivery_terms,warranty_terms,items_snapshot)
 values(q,p_header->>'name',(p_header->>'customer_id')::uuid,project,'Em elaboração',subtotal-discount,discount,p_header->>'payment_terms',nullif(p_header->>'valid_until','')::date,p_header->>'notes',p_header->>'kind',p_header->>'delivery_terms',p_header->>'warranty_terms',items)
 on conflict(id) do update set name=excluded.name,customer_id=excluded.customer_id,project_id=excluded.project_id,status='Em elaboração',total=excluded.total,discount=excluded.discount,payment_terms=excluded.payment_terms,valid_until=excluded.valid_until,notes=excluded.notes,kind=excluded.kind,delivery_terms=excluded.delivery_terms,warranty_terms=excluded.warranty_terms,items_snapshot=excluded.items_snapshot;
 delete from quote_items where quote_id=q;
 insert into quote_items(quote_id,name,room_id,quantity,unit_value,notes,catalog_item_id,package_id,materials,finish)
 select q,value->>'name',nullif(value->>'room_id','')::uuid,(value->>'quantity')::numeric,(value->>'unit_value')::numeric,value->>'notes',nullif(value->>'catalog_item_id','')::uuid,nullif(value->>'package_id','')::uuid,value->>'materials',value->>'finish' from jsonb_array_elements(items);
 return q;
end $$;
revoke all on function public.calculate_quote(uuid,jsonb,jsonb) from public;
grant execute on function public.calculate_quote(uuid,jsonb,jsonb) to authenticated;
-- Dependent operational rows follow their parent during a confirmed privacy erasure.
alter table public.installation_checks drop constraint installation_checks_installation_id_fkey,add foreign key(installation_id) references public.installations(id) on delete cascade;
alter table public.installments drop constraint installments_contract_id_fkey,add foreign key(contract_id) references public.contracts(id) on delete cascade;
alter table public.receipts drop constraint receipts_installment_id_fkey,add foreign key(installment_id) references public.installments(id) on delete cascade;
alter table public.commissions drop constraint commissions_contract_id_fkey,add foreign key(contract_id) references public.contracts(id) on delete cascade;
alter table public.room_materials drop constraint room_materials_room_id_fkey,add foreign key(room_id) references public.project_rooms(id) on delete cascade;
alter table public.partner_referrals drop constraint partner_referrals_deal_id_fkey,add foreign key(deal_id) references public.deals(id) on delete cascade;
alter table public.contracts drop constraint contracts_quote_id_fkey,add foreign key(quote_id) references public.quotes(id) on delete set null;
alter table public.installations drop constraint installations_appointment_id_fkey,add foreign key(appointment_id) references public.appointments(id) on delete set null;
alter table public.service_tickets drop constraint service_tickets_appointment_id_fkey,add foreign key(appointment_id) references public.appointments(id) on delete set null;
alter table public.service_tickets drop constraint service_tickets_warranty_id_fkey,add foreign key(warranty_id) references public.warranties(id) on delete set null;
alter table public.service_tickets drop constraint service_tickets_room_id_fkey,add foreign key(room_id) references public.project_rooms(id) on delete set null;
alter table public.project_documents drop constraint project_documents_room_id_fkey,add foreign key(room_id) references public.project_rooms(id) on delete set null;
alter table public.project_documents drop constraint project_documents_installation_id_fkey,add foreign key(installation_id) references public.installations(id) on delete set null;
alter table public.project_documents drop constraint project_documents_ticket_id_fkey,add foreign key(ticket_id) references public.service_tickets(id) on delete set null;
revoke update on public.project_documents from authenticated;
grant update(room_id,installation_id,ticket_id) on public.project_documents to authenticated;
