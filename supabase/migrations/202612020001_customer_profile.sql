-- Additive migration: existing customers remain unchanged; no inferred answers.
alter table public.customers
 add column if not exists environment_status text check(environment_status in ('Ambiente pronto','Em obra')),
 add column if not exists architectural_status text check(architectural_status in ('Já tenho','Tenho que desenvolver')),
 add column if not exists visit_availability text,
 add column if not exists property_type text,
 add column if not exists property_area numeric(12,4) check(property_area>=0),
 add column if not exists property_location text;
-- Existing customers RLS and audit triggers also cover these columns.
