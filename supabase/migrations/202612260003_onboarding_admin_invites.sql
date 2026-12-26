-- Complemento do onboarding: convite persistido do primeiro administrador.
create or replace function public.platform_create_tenant_admin_invite(p_tenant uuid, p_email text)
returns public.tenant_invites language plpgsql security definer set search_path=public as $$
declare saved public.tenant_invites;
begin
  if not public.is_platform_admin() then raise exception 'Acesso negado'; end if;
  if not exists(select 1 from public.tenants where id=p_tenant) then raise exception 'Empresa não encontrada'; end if;
  if nullif(trim(p_email),'') is null or trim(p_email) !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'E-mail inválido'; end if;
  insert into public.tenant_invites(tenant_id,email,role,status,invited_by)
  values(p_tenant,lower(trim(p_email)),'tenant_admin','pending',auth.uid())
  on conflict do nothing returning * into saved;
  if saved.id is null then
    select * into saved from public.tenant_invites where tenant_id=p_tenant and email=lower(trim(p_email)) and role='tenant_admin' and status='pending' order by created_at desc limit 1;
  end if;
  perform public.platform_write_audit(p_tenant,'onboarding.admin_invited','success',jsonb_build_object('invite_id',saved.id,'email',saved.email));
  return saved;
end $$;
grant execute on function public.platform_create_tenant_admin_invite(uuid,text) to authenticated;
