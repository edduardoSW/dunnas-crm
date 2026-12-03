create table public.calendar_connections(user_id uuid primary key references public.profiles(id) on delete cascade,calendar_id text not null default 'primary',tokens_encrypted text not null,last_sync timestamptz,last_error text,created_at timestamptz default now());
create table public.calendar_oauth_states(state text primary key,user_id uuid not null references public.profiles(id) on delete cascade,verifier text not null,expires_at timestamptz not null);
create table public.calendar_event_links(appointment_id uuid primary key references public.appointments(id) on delete cascade,user_id uuid not null references public.profiles(id) on delete cascade,calendar_id text not null,event_id text not null,etag text,crm_updated_at timestamptz,last_error text);
create table public.calendar_outbox(appointment_id uuid primary key,owner_id uuid not null,event_id text,calendar_id text,action text not null,updated_at timestamptz default now());
alter table public.calendar_connections enable row level security;
alter table public.calendar_oauth_states enable row level security;
alter table public.calendar_event_links enable row level security;
alter table public.calendar_outbox enable row level security;
revoke all on public.calendar_connections,public.calendar_oauth_states,public.calendar_event_links,public.calendar_outbox from anon,authenticated;
grant all on public.calendar_connections,public.calendar_oauth_states,public.calendar_event_links,public.calendar_outbox to service_role;
create function public.queue_calendar() returns trigger language plpgsql security definer set search_path=public as $$ declare a public.appointments;begin
 a=case when TG_OP='DELETE' then old else new end;
 if TG_OP='UPDATE' and old.responsible_id<>new.responsible_id and exists(select 1 from calendar_event_links where appointment_id=old.id) then raise exception 'Desvincule o compromisso do Google antes de trocar o responsável';end if;
 insert into calendar_outbox(appointment_id,owner_id,event_id,calendar_id,action) select a.id,a.responsible_id,l.event_id,l.calendar_id,case when TG_OP='DELETE' or a.status='Cancelado' then 'delete' else 'upsert' end from (select 1) x left join calendar_event_links l on l.appointment_id=a.id
 on conflict(appointment_id) do update set owner_id=excluded.owner_id,action=excluded.action,updated_at=now();return a;end $$;
create trigger calendar_queue before insert or update or delete on public.appointments for each row execute function public.queue_calendar();
create function public.check_schedule_blocks() returns trigger language plpgsql security definer set search_path=public as $$ declare buffer integer:=0;begin
 if new.status='Cancelado' then return new;end if;
 perform pg_advisory_xact_lock(hashtext(new.responsible_id::text));
 select coalesce(max(buffer_minutes),0)::integer into buffer from availability_rules where active and responsible_id=new.responsible_id and weekday=extract(dow from new.start_at at time zone 'America/Sao_Paulo')::integer::text;
 if exists(select 1 from schedule_blocks where (responsible_id is null or responsible_id=new.responsible_id) and start_at<new.end_at and end_at>new.start_at) then raise exception 'Horário bloqueado';end if;
 if exists(select 1 from appointments where id<>new.id and responsible_id=new.responsible_id and status<>'Cancelado' and start_at<new.end_at+make_interval(mins=>buffer) and end_at>new.start_at-make_interval(mins=>buffer)) then raise exception 'Horário em conflito com compromisso ou intervalo';end if;
 return new;end $$;
create trigger check_schedule before insert or update on public.appointments for each row execute function public.check_schedule_blocks();
