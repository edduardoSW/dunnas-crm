-- Escopo comercial por responsável. Administradores preservam acesso completo.
create or replace function public.sales_can_customer(p_customer uuid)
returns boolean language sql stable security definer set search_path=public as $$
  select public.current_role()='admin' or exists(select 1 from public.customers c where c.id=p_customer and c.responsible_id=auth.uid())
$$;
create or replace function public.sales_can_project(p_project uuid)
returns boolean language sql stable security definer set search_path=public as $$
  select public.current_role()='admin' or exists(select 1 from public.projects p where p.id=p_project and (p.responsible_id=auth.uid() or public.sales_can_customer(p.customer_id)))
$$;
create or replace function public.sales_can_deal(p_deal uuid)
returns boolean language sql stable security definer set search_path=public as $$
  select public.current_role()='admin' or exists(select 1 from public.deals d where d.id=p_deal and (d.responsible_id=auth.uid() or public.sales_can_customer(d.customer_id)))
$$;

drop policy if exists customers_read on public.customers;
drop policy if exists customers_update on public.customers;
drop policy if exists customers_insert on public.customers;
create policy customers_read on public.customers for select to authenticated using(public.current_role()='admin' or responsible_id=auth.uid());
create policy customers_insert on public.customers for insert to authenticated with check(public.current_role()='admin' or responsible_id=auth.uid());
create policy customers_update on public.customers for update to authenticated using(public.current_role()='admin' or responsible_id=auth.uid()) with check(public.current_role()='admin' or responsible_id=auth.uid());

drop policy if exists properties_read on public.properties;
drop policy if exists properties_insert on public.properties;
drop policy if exists properties_update on public.properties;
create policy properties_read on public.properties for select to authenticated using(public.sales_can_customer(customer_id));
create policy properties_insert on public.properties for insert to authenticated with check(public.sales_can_customer(customer_id));
create policy properties_update on public.properties for update to authenticated using(public.sales_can_customer(customer_id)) with check(public.sales_can_customer(customer_id));

drop policy if exists leads_read on public.leads;
drop policy if exists leads_insert on public.leads;
drop policy if exists leads_update on public.leads;
create policy leads_read on public.leads for select to authenticated using(public.sales_can_customer(customer_id));
create policy leads_insert on public.leads for insert to authenticated with check(public.sales_can_customer(customer_id));
create policy leads_update on public.leads for update to authenticated using(public.sales_can_customer(customer_id)) with check(public.sales_can_customer(customer_id));

drop policy if exists deals_read on public.deals;
drop policy if exists deals_insert on public.deals;
drop policy if exists deals_update on public.deals;
create policy deals_read on public.deals for select to authenticated using(public.sales_can_deal(id));
create policy deals_insert on public.deals for insert to authenticated with check(public.current_role()='admin' or (responsible_id=auth.uid() and public.sales_can_customer(customer_id)));
create policy deals_update on public.deals for update to authenticated using(public.sales_can_deal(id)) with check(public.current_role()='admin' or (responsible_id=auth.uid() and public.sales_can_customer(customer_id)));

drop policy if exists projects_read on public.projects;
drop policy if exists projects_insert on public.projects;
drop policy if exists projects_update on public.projects;
create policy projects_read on public.projects for select to authenticated using(public.sales_can_project(id));
create policy projects_insert on public.projects for insert to authenticated with check(public.current_role()='admin' or (responsible_id=auth.uid() and public.sales_can_customer(customer_id)));
create policy projects_update on public.projects for update to authenticated using(public.sales_can_project(id)) with check(public.current_role()='admin' or (responsible_id=auth.uid() and public.sales_can_customer(customer_id)));

drop policy if exists project_rooms_read on public.project_rooms;
drop policy if exists project_rooms_insert on public.project_rooms;
drop policy if exists project_rooms_update on public.project_rooms;
create policy project_rooms_read on public.project_rooms for select to authenticated using(public.sales_can_project(project_id));
create policy project_rooms_insert on public.project_rooms for insert to authenticated with check(public.sales_can_project(project_id));
create policy project_rooms_update on public.project_rooms for update to authenticated using(public.sales_can_project(project_id)) with check(public.sales_can_project(project_id));

drop policy if exists room_measurements_read on public.room_measurements;
drop policy if exists room_measurements_insert on public.room_measurements;
drop policy if exists room_measurements_update on public.room_measurements;
create policy room_measurements_read on public.room_measurements for select to authenticated using(public.sales_can_project(project_id));
create policy room_measurements_insert on public.room_measurements for insert to authenticated with check(public.sales_can_project(project_id));
create policy room_measurements_update on public.room_measurements for update to authenticated using(public.sales_can_project(project_id)) with check(public.sales_can_project(project_id));

drop policy if exists project_references_read on public.project_references;
drop policy if exists project_references_insert on public.project_references;
drop policy if exists project_references_update on public.project_references;
create policy project_references_read on public.project_references for select to authenticated using(public.sales_can_project(project_id));
create policy project_references_insert on public.project_references for insert to authenticated with check(public.sales_can_project(project_id));
create policy project_references_update on public.project_references for update to authenticated using(public.sales_can_project(project_id)) with check(public.sales_can_project(project_id));

drop policy if exists quotes_read on public.quotes;
drop policy if exists quotes_insert on public.quotes;
drop policy if exists quotes_update on public.quotes;
create policy quotes_read on public.quotes for select to authenticated using(public.sales_can_customer(customer_id));
create policy quotes_insert on public.quotes for insert to authenticated with check(public.sales_can_customer(customer_id));
create policy quotes_update on public.quotes for update to authenticated using(public.sales_can_customer(customer_id)) with check(public.sales_can_customer(customer_id));

drop policy if exists quote_items_read on public.quote_items;
drop policy if exists quote_items_insert on public.quote_items;
drop policy if exists quote_items_update on public.quote_items;
create policy quote_items_read on public.quote_items for select to authenticated using(exists(select 1 from public.quotes q where q.id=quote_id and public.sales_can_customer(q.customer_id)));
create policy quote_items_insert on public.quote_items for insert to authenticated with check(exists(select 1 from public.quotes q where q.id=quote_id and public.sales_can_customer(q.customer_id)));
create policy quote_items_update on public.quote_items for update to authenticated using(exists(select 1 from public.quotes q where q.id=quote_id and public.sales_can_customer(q.customer_id))) with check(exists(select 1 from public.quotes q where q.id=quote_id and public.sales_can_customer(q.customer_id)));

drop policy if exists appointments_read on public.appointments;
drop policy if exists appointments_insert on public.appointments;
drop policy if exists appointments_update on public.appointments;
create policy appointments_read on public.appointments for select to authenticated using(public.current_role()='admin' or responsible_id=auth.uid());
create policy appointments_insert on public.appointments for insert to authenticated with check(public.current_role()='admin' or responsible_id=auth.uid());
create policy appointments_update on public.appointments for update to authenticated using(public.current_role()='admin' or responsible_id=auth.uid()) with check(public.current_role()='admin' or responsible_id=auth.uid());

drop policy if exists follow_ups_read on public.follow_ups;
drop policy if exists follow_ups_insert on public.follow_ups;
drop policy if exists follow_ups_update on public.follow_ups;
create policy follow_ups_read on public.follow_ups for select to authenticated using(public.current_role()='admin' or responsible_id=auth.uid());
create policy follow_ups_insert on public.follow_ups for insert to authenticated with check(public.current_role()='admin' or responsible_id=auth.uid());
create policy follow_ups_update on public.follow_ups for update to authenticated using(public.current_role()='admin' or responsible_id=auth.uid()) with check(public.current_role()='admin' or responsible_id=auth.uid());

drop policy if exists customer_notes_read on public.customer_notes;
drop policy if exists customer_notes_insert on public.customer_notes;
drop policy if exists customer_notes_update on public.customer_notes;
create policy customer_notes_read on public.customer_notes for select to authenticated using(public.sales_can_customer(customer_id));
create policy customer_notes_insert on public.customer_notes for insert to authenticated with check(public.sales_can_customer(customer_id));
create policy customer_notes_update on public.customer_notes for update to authenticated using(public.sales_can_customer(customer_id)) with check(public.sales_can_customer(customer_id));

drop policy if exists conversations_read on public.conversations;
drop policy if exists conversations_write on public.conversations;
create policy conversations_read on public.conversations for select to authenticated using(public.current_role()='admin' or assigned_to=auth.uid() or (customer_id is not null and public.sales_can_customer(customer_id)));
create policy conversations_write on public.conversations for all to authenticated using(public.current_role()='admin' or assigned_to=auth.uid()) with check(public.current_role()='admin' or assigned_to=auth.uid());
drop policy if exists messages_read on public.messages;
drop policy if exists messages_write on public.messages;
create policy messages_read on public.messages for select to authenticated using(exists(select 1 from public.conversations c where c.id=conversation_id and (public.current_role()='admin' or c.assigned_to=auth.uid() or (c.customer_id is not null and public.sales_can_customer(c.customer_id)))));
create policy messages_write on public.messages for all to authenticated using(exists(select 1 from public.conversations c where c.id=conversation_id and (public.current_role()='admin' or c.assigned_to=auth.uid()))) with check(exists(select 1 from public.conversations c where c.id=conversation_id and (public.current_role()='admin' or c.assigned_to=auth.uid())));

-- Operações, assistência, financeiro e configurações são administrativos.
do $$ declare t text; p text; begin
  foreach t in array array['after_sales','installations','installation_checks','warranties','service_tickets','availability_rules','schedule_blocks','briefings','room_materials','business_profile','contracts','installments','receipts'] loop
    execute format('drop policy if exists %I_read on public.%I', t, t);
    execute format('create policy %I_read on public.%I for select to authenticated using(public.current_role()=''admin'')', t, t);
  end loop;
end $$;
