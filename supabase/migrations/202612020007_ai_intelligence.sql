alter table public.ai_generations add column request_status text not null default 'success',add column input_tokens integer,add column output_tokens integer;
create function public.commercial_insights() returns jsonb language plpgsql security invoker set search_path=public as $$ begin
 if public.current_role()<>'admin' then raise exception 'Acesso negado';end if;
 return jsonb_build_object(
 'periodo','Dados acumulados no CRM',
 'clientes',(select count(*) from customers),
 'motivos_perda',(select coalesce(jsonb_agg(x),'[]') from (select loss_reason,count(*) as quantidade from deals d join pipeline_stages s on s.id=d.stage_id where s.kind='lost' group by loss_reason order by count(*) desc)x),
 'funil',(select coalesce(jsonb_agg(x),'[]') from (select s.name,s.kind,count(d.id),sum(d.value) as valor,avg(current_date-d.created_at::date) as idade_media_dias from pipeline_stages s left join deals d on d.stage_id=s.id group by s.name,s.kind)x),
 'campanhas',(select coalesce(jsonb_agg(x),'[]') from (select c.name,c.investment,(select count(*) from leads where campaign_id=c.id) as leads,(select sum(d.value) from deals d join customers u on u.id=d.customer_id join pipeline_stages s on s.id=d.stage_id where u.campaign_id=c.id and s.kind='won') as receita from campaigns c)x),
 'ambientes',(select coalesce(jsonb_agg(x),'[]') from (select name,count(*) from project_rooms group by name)x),
 'origens_fechamentos',(select coalesce(jsonb_agg(x),'[]') from (select c.source,count(*) from deals d join customers c on c.id=d.customer_id join pipeline_stages s on s.id=d.stage_id where s.kind='won' group by c.source)x),
 'followups_atrasados',(select count(*) from follow_ups where status<>'Concluído' and due_date<current_date));
end $$;
revoke all on function public.commercial_insights() from public;
grant execute on function public.commercial_insights() to authenticated;
-- Preserve first-touch attribution and existing profile details on repeated submissions.
alter function public.receive_landing_event(jsonb) rename to receive_landing_event_core;
create function public.receive_landing_event(payload jsonb) returns uuid language plpgsql security definer set search_path=public as $$ declare result uuid;c uuid;begin
 result=receive_landing_event_core(payload);
 if payload->>'event'='lead' then
 select customer_id into c from leads where id=result;
 update customers set environment_status=coalesce(environment_status,nullif(payload->>'environment_status','')),architectural_status=coalesce(architectural_status,nullif(payload->>'architectural_status','')),visit_availability=coalesce(visit_availability,nullif(payload->>'visit_availability','')),property_type=coalesce(property_type,nullif(payload->>'property_type','')),property_area=coalesce(property_area,nullif(payload->>'property_area','')::numeric),property_location=coalesce(property_location,nullif(payload->>'property_location','')) where id=c;
 end if;return result;end $$;
revoke all on function public.receive_landing_event(jsonb) from public,anon,authenticated;grant execute on function public.receive_landing_event(jsonb) to service_role;
