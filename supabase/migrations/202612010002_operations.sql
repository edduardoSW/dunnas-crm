create function public.register_document_version(p_project uuid,p_quote uuid,p_document uuid,p_name text,p_category text,p_path text,p_mime text,p_size bigint,p_description text) returns uuid language plpgsql security definer set search_path=public as $$
declare doc uuid; ver integer;
begin
 if public.current_role() is null then raise exception 'Acesso negado';end if;
 if not exists(select 1 from projects where id=p_project) then raise exception 'Projeto inexistente';end if;
 if p_quote is not null and not exists(select 1 from quotes where id=p_quote and project_id=p_project) then raise exception 'Orçamento não pertence ao projeto';end if;
 if split_part(p_path,'/',1)<>p_project::text or not exists(select 1 from storage.objects where bucket_id='project-documents' and name=p_path and owner_id=auth.uid()::text) then raise exception 'Arquivo inválido';end if;
 if p_document is null then insert into project_documents(project_id,quote_id,name,category) values(p_project,p_quote,p_name,p_category) returning id into doc;
 else doc=p_document;if not exists(select 1 from project_documents where id=doc and project_id=p_project) then raise exception 'Documento não pertence ao projeto';end if;end if;
 perform pg_advisory_xact_lock(hashtext(doc::text));select coalesce(max(version),0)+1 into ver from document_versions where document_id=doc;
 insert into document_versions(document_id,version,path,mime,size,description,uploaded_by,name) values(doc,ver,p_path,p_mime,p_size,p_description,auth.uid(),p_name);
 return doc;
end $$;
revoke all on function public.register_document_version(uuid,uuid,uuid,text,text,text,text,bigint,text) from public;
grant execute on function public.register_document_version(uuid,uuid,uuid,text,text,text,text,bigint,text) to authenticated;

create function public.approve_document(p_version uuid,p_status text) returns void language plpgsql security definer set search_path=public as $$ begin
 if public.current_role() is null then raise exception 'Acesso negado';end if;
 if p_status not in ('Pendente','Aprovado','Recusado') then raise exception 'Status inválido';end if;
 update document_versions set approval=p_status where id=p_version;
 insert into activity_logs(name,entity_table,entity_id,actor_id) values('Aprovação de documento: '||p_status,'document_versions',p_version,auth.uid());
end $$;
revoke all on function public.approve_document(uuid,text) from public;grant execute on function public.approve_document(uuid,text) to authenticated;

create function public.reserve_ai_usage(p_user uuid) returns integer language plpgsql security definer set search_path=public as $$
declare n integer;
begin
 perform pg_advisory_xact_lock(hashtext(p_user::text||current_date::text));
 if not exists(select 1 from profiles where id=p_user and active) then raise exception 'Acesso negado';end if;
 select count into n from ai_usage where user_id=p_user and day=current_date;
 if coalesce(n,0)>=50 then raise exception 'Limite diário de 50 solicitações atingido';end if;
 insert into ai_usage(user_id,day,count) values(p_user,current_date,1) on conflict(user_id,day) do update set count=ai_usage.count+1 returning count into n;
 return n;
end $$;
revoke all on function public.reserve_ai_usage(uuid) from public,anon,authenticated;
grant execute on function public.reserve_ai_usage(uuid) to service_role;

create function public.refresh_follow_ups() returns integer language plpgsql security definer set search_path=public as $$
declare follow_days integer; expiry_days integer; stalled_days integer; inserted integer:=0; n integer;
begin
 if public.current_role() is null then raise exception 'Acesso negado';end if;
 select coalesce((select value::integer from settings where name='follow_up_days'),5) into follow_days;
 select coalesce((select value::integer from settings where name='quote_expiry_days'),3) into expiry_days;
 select coalesce((select value::integer from settings where name='stalled_deal_days'),7) into stalled_days;
 insert into follow_ups(name,customer_id,project_id,due_date,priority,status,responsible_id,rule_key)
 select case when q.valid_until<=current_date+expiry_days then 'Orçamento próximo do vencimento' else 'Retomar orçamento sem resposta' end,q.customer_id,q.project_id,current_date,'Alta','Pendente',c.responsible_id,'quote:'||q.id||':'||coalesce(q.sent_at::text,q.created_at::date::text)
 from quotes q join customers c on c.id=q.customer_id where q.status in ('Enviado','Aguardando resposta','Em negociação') and (q.sent_at<=current_date-follow_days or q.valid_until<=current_date+expiry_days)
 on conflict(rule_key) do nothing;get diagnostics n=row_count;inserted=inserted+n;
 insert into follow_ups(name,customer_id,project_id,due_date,priority,status,responsible_id,rule_key)
 select case when s.position=0 then 'Atender novo lead' when s.position=3 then 'Solicitar planta ou confirmar medidas' else 'Retomar negociação parada' end,d.customer_id,d.project_id,current_date,'Normal','Pendente',d.responsible_id,'deal:'||d.id||':'||coalesce(d.last_contact::text,d.created_at::date::text)
 from deals d join pipeline_stages s on s.id=d.stage_id where s.kind='open' and coalesce(d.last_contact,d.created_at::date)<=current_date-stalled_days
 on conflict(rule_key) do nothing;get diagnostics n=row_count;inserted=inserted+n;
 insert into follow_ups(name,customer_id,project_id,due_date,priority,status,responsible_id,rule_key)
 select 'Acompanhar aprovação do projeto',p.customer_id,p.id,current_date,'Normal','Pendente',p.responsible_id,'project:'||p.id||':'||p.updated_at::date from projects p where p.status='Aguardando aprovação' and p.updated_at::date<=current_date-follow_days on conflict(rule_key) do nothing;get diagnostics n=row_count;inserted=inserted+n;
 return inserted;
end $$;
revoke all on function public.refresh_follow_ups() from public;grant execute on function public.refresh_follow_ups() to authenticated;
