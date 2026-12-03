insert into public.lead_sources(name) select name from unnest(array['Instagram','Facebook','Google Ads','Landing page','Indicação','WhatsApp direto','Atendimento presencial','Outros','Não identificada']) as name;
insert into public.loss_reasons(name) select name from unnest(array['Preço','Concorrência','Prazo de entrega','Condições de pagamento','Projeto não aprovado','Cliente desistiu','Cliente adiou a compra','Sem retorno','Outros']) as name;

-- Keep evaluation deterministic and idempotent per source event.
alter function public.refresh_follow_ups() rename to refresh_core_follow_ups;
revoke execute on function public.refresh_core_follow_ups() from authenticated;
create function public.refresh_follow_ups() returns integer language plpgsql security definer set search_path=public set timezone='America/Sao_Paulo' as $$
declare inserted integer; n integer; wait_days integer;
begin
 if public.current_role() is null then raise exception 'Acesso negado';end if;
 inserted=public.refresh_core_follow_ups();
 select coalesce((select value::integer from settings where name='follow_up_days'),5) into wait_days;
 insert into follow_ups(name,customer_id,due_date,priority,status,responsible_id,rule_key)
 select 'Realizar primeiro atendimento',c.id,current_date,'Alta','Pendente',c.responsible_id,'first-contact:'||c.id from customers c
 where c.created_at::date<=current_date-1 and not exists(select 1 from customer_notes n where n.customer_id=c.id) and not exists(select 1 from deals d where d.customer_id=c.id)
 on conflict(rule_key) do nothing;get diagnostics n=row_count;inserted=inserted+n;
 insert into follow_ups(name,customer_id,project_id,due_date,priority,status,responsible_id,rule_key)
 select case when p.status='Aguardando planta' then 'Solicitar planta do projeto' else 'Confirmar medidas em visita técnica' end,p.customer_id,p.id,current_date,'Normal','Pendente',p.responsible_id,'technical:'||p.id||':'||p.status||':'||p.updated_at::date from projects p
 where p.status in ('Aguardando planta','Aguardando medidas') and p.updated_at::date<=current_date-wait_days
 on conflict(rule_key) do nothing;get diagnostics n=row_count;inserted=inserted+n;
 insert into follow_ups(name,customer_id,project_id,due_date,priority,status,responsible_id,rule_key)
 select 'Confirmar agendamento: '||a.name,a.customer_id,a.project_id,current_date,'Alta','Pendente',a.responsible_id,'appointment:'||a.id||':'||a.start_at::text from appointments a
 where a.status='Agendado' and a.start_at between now() and now()+interval '1 day'
 on conflict(rule_key) do nothing;get diagnostics n=row_count;inserted=inserted+n;
 insert into follow_ups(name,customer_id,project_id,due_date,priority,status,responsible_id,rule_key)
 select 'Acompanhar pós-venda e satisfação',a.customer_id,a.project_id,current_date,'Normal','Pendente',c.responsible_id,'after-sale:'||a.id||':'||a.installation_date::text from after_sales a join customers c on c.id=a.customer_id
 where a.installation_date<=current_date-wait_days and (a.satisfaction is null or a.satisfaction='Não avaliada')
 on conflict(rule_key) do nothing;get diagnostics n=row_count;inserted=inserted+n;
 insert into follow_ups(name,customer_id,due_date,priority,status,responsible_id,rule_key)
 select 'Reavaliar interesse em novos ambientes',c.id,current_date,'Baixa','Pendente',c.responsible_id,'reactivation:'||c.id||':'||max(d.closed_at)::text from customers c join deals d on d.customer_id=c.id join pipeline_stages s on s.id=d.stage_id
 where s.kind='won' and not exists(select 1 from deals x join pipeline_stages sx on sx.id=x.stage_id where x.customer_id=c.id and sx.kind='open')
 group by c.id,c.responsible_id having max(d.closed_at)<=current_date-180
 on conflict(rule_key) do nothing;get diagnostics n=row_count;inserted=inserted+n;
 return inserted;
end $$;
revoke all on function public.refresh_follow_ups() from public;grant execute on function public.refresh_follow_ups() to authenticated;

-- Values used in rules must be valid even through direct API calls.
alter table public.quotes add constraint quote_status_valid check(status is null or status in ('Em elaboração','Enviado','Aguardando resposta','Em negociação','Aprovado','Recusado','Expirado'));
alter table public.projects add constraint project_status_valid check(status is null or status in ('Levantamento de informações','Aguardando planta','Aguardando medidas','Em elaboração','Aguardando apresentação','Em revisão','Aguardando aprovação','Aprovado','Cancelado'));
alter table public.appointments add constraint appointment_status_valid check(status in ('Agendado','Compareceu','Ausente','Cancelado'));
alter table public.follow_ups add constraint follow_up_status_valid check(status is null or status in ('Pendente','Concluído'));
alter table public.room_measurements add constraint measurement_confirmation_valid check(confirmation is null or confirmation in ('Preliminar','Confirmada em visita técnica'));

create function public.validate_quote_room() returns trigger language plpgsql set search_path=public as $$ begin
 if new.room_id is not null and not exists(select 1 from project_rooms r join quotes q on q.project_id=r.project_id where r.id=new.room_id and q.id=new.quote_id) then raise exception 'Ambiente não pertence ao projeto do orçamento';end if;
 return new;
end $$;
create trigger quote_room_validated before insert or update on public.quote_items for each row execute function public.validate_quote_room();
