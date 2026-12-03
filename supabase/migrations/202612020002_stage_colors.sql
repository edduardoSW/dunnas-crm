alter table public.pipeline_stages add column if not exists color text
 check(color is null or color ~ '^#[0-9a-fA-F]{6}$');
-- Preserve custom stage names, IDs, order and existing deal history.
update public.pipeline_stages set color=case
 when kind='lost' then '#dc2626'
 when kind='won' then '#16a34a'
 when lower(name) like '%negocia%' then '#ca8a04'
 when lower(name) like '%orçamento%' then '#ea580c'
 when lower(name) like '%visita%' then '#0891b2'
 when lower(name) like '%medi%' then '#9333ea'
 when lower(name) like '%3d%' then '#4f46e5'
 when lower(name) like '%produ%' then '#1e40af'
 when lower(name) like '%montagem%' then '#0d9488'
 when lower(name) like '%pós-venda%' then '#166534'
 when lower(name) like '%qualifica%' then '#2563eb'
 else '#64748b' end where color is null;
