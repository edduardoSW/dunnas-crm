-- Central de atendimento preparada para WhatsApp Business Cloud API e outros canais.
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  customer_id uuid references public.customers(id) on delete set null, channel text not null default 'manual', external_id text,
  external_name text, external_phone text, status text not null default 'pending', assigned_to uuid references public.profiles(id) on delete set null,
  last_message_at timestamptz, last_message_preview text, tags text[] not null default '{}', closed_at timestamptz,
  unique(channel, external_id)
);
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(), conversation_id uuid not null references public.conversations(id) on delete cascade,
  external_id text, direction text not null check(direction in ('inbound','outbound')), body text not null, author_id uuid references public.profiles(id) on delete set null,
  sent_at timestamptz, delivery_status text not null default 'stored', attachment_path text, attachment_mime text
);
create table if not exists public.whatsapp_integrations (
  id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(), phone_number_id text unique, waba_id text,
  access_token_secret_name text, webhook_verify_token_secret_name text, active boolean not null default false
);
alter table public.conversations enable row level security; alter table public.messages enable row level security; alter table public.whatsapp_integrations enable row level security;
create policy conversations_read on public.conversations for select to authenticated using(public.current_role() is not null);
create policy conversations_write on public.conversations for all to authenticated using(public.current_role() is not null) with check(public.current_role() is not null);
create policy messages_read on public.messages for select to authenticated using(public.current_role() is not null);
create policy messages_write on public.messages for all to authenticated using(public.current_role() is not null) with check(public.current_role() is not null);
create policy whatsapp_integrations_admin on public.whatsapp_integrations for all to authenticated using(public.current_role()='admin') with check(public.current_role()='admin');
create index if not exists conversations_pending_idx on public.conversations(status,last_message_at desc);
create index if not exists messages_conversation_idx on public.messages(conversation_id,created_at);
