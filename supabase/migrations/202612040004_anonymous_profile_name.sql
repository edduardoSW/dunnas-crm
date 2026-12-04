create or replace function public.on_auth_user() returns trigger
language plpgsql security definer set search_path=public as $$
begin
  insert into public.profiles(id,name,role,active)
  values(
    new.id,
    coalesce(nullif(new.raw_user_meta_data->>'name',''), nullif(split_part(coalesce(new.email,''),'@',1),''), 'Visitante demonstrativo'),
    'attendant',
    false
  );
  return new;
end $$;
