-- Follow-up settings are durations, not currency. Zero days is valid for same-day rules.
drop trigger if exists setting_validated on public.settings;
drop function if exists public.validate_setting();
alter table public.settings drop constraint if exists valid_setting;
alter table public.settings add constraint valid_setting check (
  case
    when name in ('follow_up_days','quote_expiry_days','stalled_deal_days') then value ~ '^[0-9]{1,3}$' and value::integer between 0 and 365
    when name = 'brand_logo_url' then value ~ '^https://'
    else true
  end
);
create function public.validate_setting() returns trigger language plpgsql as $$
begin
  if new.name in ('follow_up_days','quote_expiry_days','stalled_deal_days') and (new.value !~ '^[0-9]{1,3}$' or new.value::integer not between 0 and 365) then
    raise exception 'Informe um prazo inteiro entre 0 e 365 dias';
  end if;
  return new;
end $$;
create trigger setting_validated before insert or update on public.settings for each row execute function public.validate_setting();
