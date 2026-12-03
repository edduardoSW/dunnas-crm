-- Service-only queue retains file paths until deletion succeeds; contains no public access.
create table public.privacy_jobs(id uuid primary key default gen_random_uuid(),customer_id uuid not null,paths jsonb not null,completed boolean not null default false,created_at timestamptz not null default now());
alter table public.privacy_jobs enable row level security;
create function public.enqueue_customer_erasure(p_customer uuid,p_actor uuid) returns uuid language plpgsql security definer set search_path=public as $$
declare job uuid; paths jsonb;
begin
 if not exists(select 1 from profiles where id=p_actor and active and role='admin') then raise exception 'Acesso negado';end if;
 if not exists(select 1 from customers where id=p_customer) then raise exception 'Cliente não encontrado';end if;
 select coalesce(jsonb_agg(v.path),'[]'::jsonb) into paths from document_versions v join project_documents d on d.id=v.document_id join projects p on p.id=d.project_id where p.customer_id=p_customer;
 insert into privacy_jobs(customer_id,paths) values(p_customer,paths) returning id into job;
 -- Purge audit IDs for customer-related rows before deleting personal records.
 delete from activity_logs where (entity_table='customers' and entity_id=p_customer) or entity_id in(select id from projects where customer_id=p_customer) or entity_id in(select id from quotes where customer_id=p_customer) or entity_id in(select id from deals where customer_id=p_customer) or entity_id in(select id from customer_notes where customer_id=p_customer);
 delete from customers where id=p_customer;
 insert into activity_logs(name,entity_table,entity_id,actor_id) values('Exclusão de dados pessoais solicitada','privacy_jobs',job,p_actor);
 return job;
end $$;
revoke all on function public.enqueue_customer_erasure(uuid,uuid) from public,anon,authenticated;grant execute on function public.enqueue_customer_erasure(uuid,uuid) to service_role;

create table public.intake_usage(day date primary key default current_date,count integer not null default 0);
alter table public.intake_usage enable row level security;
create function public.receive_landing_event(payload jsonb) returns uuid language plpgsql security definer set search_path=public as $$
declare c uuid; campaign uuid; lead uuid; used integer; v_phone text;
begin
 perform pg_advisory_xact_lock(612010);
 select count into used from intake_usage where day=current_date;if coalesce(used,0)>=1000 then raise exception 'Limite diário de recebimentos atingido';end if;
 insert into intake_usage(day,count) values(current_date,1) on conflict(day) do update set count=intake_usage.count+1;
 campaign=nullif(payload->>'campaign_id','')::uuid;if campaign is not null and not exists(select 1 from campaigns where id=campaign) then raise exception 'Campanha inválida';end if;
 if payload->>'event'='click' then
  if campaign is null then raise exception 'Campanha obrigatória para registrar clique';end if;
  insert into campaign_clicks(campaign_id,utm_source,utm_medium,utm_campaign,utm_content,utm_term) values(campaign,payload->>'utm_source',payload->>'utm_medium',payload->>'utm_campaign',payload->>'utm_content',payload->>'utm_term') returning id into lead;return lead;
 end if;
 if payload->>'event'<>'lead' then raise exception 'Evento inválido';end if;
 v_phone=payload->>'phone';select id into c from customers where customers.phone=v_phone;
 if c is null then insert into customers(name,phone,email,source,campaign_id,first_contact,interests) values(payload->>'name',v_phone,nullif(payload->>'email',''),'Landing page',campaign,current_date,payload->>'interests') returning id into c;end if;
 insert into leads(name,customer_id,source,campaign_id,utm_source,utm_medium,utm_campaign,utm_content,utm_term) values('Formulário da landing page',c,'Landing page',campaign,payload->>'utm_source',payload->>'utm_medium',payload->>'utm_campaign',payload->>'utm_content',payload->>'utm_term') returning id into lead;
 return lead;
end $$;
revoke all on function public.receive_landing_event(jsonb) from public,anon,authenticated;grant execute on function public.receive_landing_event(jsonb) to service_role;
