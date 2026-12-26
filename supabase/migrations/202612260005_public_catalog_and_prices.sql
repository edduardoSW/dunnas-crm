-- Catálogo público seguro e atualização dos valores comerciais vigentes.
-- Não altera mensalidades já registradas em saas_subscriptions.

update public.saas_plans
set monthly_price = case code
      when 'essential' then 427.00
      when 'complete' then 587.00
      when 'pro' then 747.00
      else monthly_price
    end,
    max_users = case code
      when 'essential' then 3
      when 'complete' then 4
      when 'pro' then 6
      else max_users
    end,
    updated_at = now()
where code in ('essential', 'complete', 'pro');

insert into public.saas_plan_features(plan_id, feature_key, enabled)
select p.id, f.feature_key, true
from public.saas_plans p
join (values
  ('essential', 'customers'), ('essential', 'pipeline'), ('essential', 'calendar'), ('essential', 'lead_sources'), ('essential', 'basic_indicators'),
  ('complete', 'customers'), ('complete', 'pipeline'), ('complete', 'calendar'), ('complete', 'lead_sources'), ('complete', 'basic_indicators'), ('complete', 'whatsapp'), ('complete', 'ai_assistant'), ('complete', 'follow_ups'), ('complete', 'google_calendar'), ('complete', 'google_meet'), ('complete', 'advanced_reports'),
  ('pro', 'customers'), ('pro', 'pipeline'), ('pro', 'calendar'), ('pro', 'lead_sources'), ('pro', 'basic_indicators'), ('pro', 'whatsapp'), ('pro', 'ai_assistant'), ('pro', 'follow_ups'), ('pro', 'google_calendar'), ('pro', 'google_meet'), ('pro', 'advanced_reports'), ('pro', 'materials_catalog'), ('pro', 'projects'), ('pro', 'environments'), ('pro', 'pdf_quotes')
) as f(code, feature_key) on f.code = p.code
on conflict (plan_id, feature_key) do update set enabled = excluded.enabled;

create or replace function public.public_saas_plans()
returns table(code text, name text, description text, monthly_price numeric, max_users integer, features jsonb, limits jsonb)
language sql stable security definer set search_path = public set row_security = off
as $$
  select p.code, p.name, p.description, p.monthly_price, p.max_users,
    coalesce((select jsonb_agg(jsonb_build_object('key', f.feature_key, 'enabled', f.enabled) order by f.feature_key) from public.saas_plan_features f where f.plan_id = p.id and f.enabled), '[]'::jsonb),
    coalesce((select jsonb_agg(jsonb_build_object('key', l.limit_key, 'value', l.limit_value) order by l.limit_key) from public.saas_plan_limits l where l.plan_id = p.id), '[]'::jsonb)
  from public.saas_plans p
  where p.active
  order by case p.code when 'essential' then 1 when 'complete' then 2 when 'pro' then 3 else 99 end, p.name;
$$;

revoke all on function public.public_saas_plans() from public;
grant execute on function public.public_saas_plans() to anon, authenticated;
