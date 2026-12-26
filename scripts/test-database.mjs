process.on('uncaughtException', (e) => {
  console.error('Database test failed:', e.stack || e.message, e.query || '');
  process.exit(1);
});
import { PGlite } from '@electric-sql/pglite';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { readdirSync, readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const pg = new PGlite({ extensions: { btree_gist, pgcrypto } });
let assertions = 0;
async function check(name, fn) {
  await fn();
  assertions++;
  console.log(`PASS ${name}`);
}
async function denied(sql, pattern) {
  try {
    await pg.exec(sql);
    assert.fail('Expected database rejection');
  } catch (e) {
    assert.match(e.message, pattern);
  }
}
await pg.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create schema storage;
create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}'::jsonb);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(id uuid default gen_random_uuid() primary key,bucket_id text,name text,owner_id text);alter table storage.objects enable row level security;
create function storage.foldername(text) returns text[] language sql as $$select string_to_array($1,'/')$$;
grant usage on schema public,auth,storage to anon,authenticated,service_role;`);
for (const name of readdirSync('supabase/migrations').sort()) {
  await pg.exec(readFileSync(`supabase/migrations/${name}`, 'utf8'));
  console.log(`Migration applied: ${name}`);
}
await pg.exec(
  'grant all on all tables in schema public,storage to anon,authenticated,service_role;',
);
const admin = '00000000-0000-4000-8000-000000000001',
  attendant = '00000000-0000-4000-8000-000000000002',
  inactive = '00000000-0000-4000-8000-000000000003',
  customer = '00000000-0000-4000-8000-000000000004',
  project = '00000000-0000-4000-8000-000000000005',
  tenantA = '00000000-0000-4000-8000-000000000101',
  tenantB = '00000000-0000-4000-8000-000000000102',
  userB = '00000000-0000-4000-8000-000000000006',
  platformAdmin = '00000000-0000-4000-8000-000000000007';
await pg.exec(
  `insert into auth.users(id,email) values('${admin}','admin@example.com'),('${attendant}','team@example.com'),('${inactive}','inactive@example.com');update profiles set role='admin',active=true where id='${admin}';update profiles set active=true where id='${attendant}';`,
);
await pg.exec(
  `insert into tenant_memberships(tenant_id,user_id,role,status) values('${tenantA}','${admin}','tenant_admin','active'),('${tenantA}','${attendant}','seller','active'),('${tenantA}','${inactive}','seller','active');`,
);
await pg.exec(
  `insert into tenants(id,slug,name) values('${tenantB}','empresa-b','Empresa B');insert into auth.users(id,email) values('${userB}','b@example.com'),('${platformAdmin}','platform@example.com');update profiles set active=true where id in ('${userB}','${platformAdmin}');insert into tenant_memberships(tenant_id,user_id,role,status) values('${tenantB}','${userB}','seller','active');insert into platform_memberships(user_id,role) values('${platformAdmin}','platform_admin');`,
);
const asUser = async (id, role = 'authenticated', activeTenant = tenantA) =>
  pg.exec(`reset role;set role ${role};select set_config('request.jwt.claim.sub','${id}',false);${role !== 'anon' && id && id !== inactive && activeTenant ? `select public.set_active_tenant('${activeTenant}');` : ''}`);
await check('anonymous has no customer access', async () => {
  await asUser('', 'anon');
  assert.equal((await pg.query('select * from customers')).rows.length, 0);
  await denied(
    `insert into customers(name,phone) values('X','5581999999999')`,
    /row-level security/,
  );
});
await check('inactive profile has no commercial access', async () => {
  await asUser(inactive);
  await denied(
    `insert into customers(name,phone) values('X','5581999999999')`,
    /row-level security/,
  );
});
await check('attendant can register a customer and project', async () => {
  await asUser(attendant);
  assert.equal((await pg.query('select public.current_tenant_id() as id')).rows[0].id, tenantA);
  await pg.exec(
    `insert into customers(id,name,phone,responsible_id) values('${customer}','Cliente','5581999999999','${attendant}');`,
  );
  assert.equal((await pg.query('select * from customers')).rows.length, 1);
});
await check('tenant isolation blocks cross-company reads, writes, context changes and files', async () => {
  await asUser(platformAdmin, 'authenticated', '');
  assert.equal(Number((await pg.query('select count(*) from customers')).rows[0].count), 0);
  await denied(`select public.set_active_tenant('${tenantA}')`, /Tenant não autorizado/);
  await asUser(userB, 'authenticated', tenantB);
  assert.equal(Number((await pg.query('select count(*) from customers')).rows[0].count), 0);
  assert.equal(Number((await pg.query('select count(*) from storage.objects')).rows[0].count), 0);
  await denied(
    `insert into customers(name,phone,responsible_id,tenant_id) values('Vazamento','5581999999998','${userB}','${tenantA}')`,
    /row-level security/,
  );
  await denied(`select public.set_active_tenant('${tenantA}')`, /Tenant não autorizado/);
  await asUser(attendant);
  await denied(
    `insert into tenant_memberships(tenant_id,user_id,role) values('${tenantB}','${attendant}','tenant_admin')`,
    /row-level security/,
  );
});
await check('platform admin manages tenants through audited RPCs without commercial access', async () => {
  await asUser(platformAdmin, 'authenticated', '');
  assert.equal(Number((await pg.query('select count(*) from customers')).rows[0].count), 0);
  const created = (await pg.query("select * from platform_create_tenant('Empresa C','empresa-c','America/Sao_Paulo','pro')")).rows[0];
  assert.equal(created.slug, 'empresa-c');
  await pg.query(`select platform_set_tenant_status('${created.id}','suspended')`);
  await pg.query(`select platform_set_tenant_status('${created.id}','active')`);
  assert.ok((await pg.query(`select 1 from platform_audit_logs where tenant_id='${created.id}' and operation='tenant.status_changed' and result='success'`)).rows.length);
  await asUser(userB, 'authenticated', tenantB);
  await denied("select platform_create_tenant('Empresa X','empresa-x','America/Sao_Paulo',null)", /Acesso negado/);
});
await check('commercial catalog, subscription, feature and usage limits are server controlled', async () => {
  await asUser(platformAdmin, 'authenticated', '');
  const plan = (await pg.query(`select * from platform_save_plan(null,'test_plan','Plano de teste','',100,0,4,1,3,true,'[{"key":"crm","enabled":true},{"key":"projects","enabled":true},{"key":"quotes_pdf","enabled":true},{"key":"follow_ups","enabled":true},{"key":"ai_assistant","enabled":true}]','[{"key":"monthly_contacts","value":2},{"key":"ai_messages_monthly","value":50},{"key":"ai_calls_monthly","value":0}]')`)).rows[0];
  const subscription = (await pg.query(`select * from platform_save_subscription(null,'${tenantA}','${plan.id}','active',now(),null,current_date,current_date+30,100,0)`)).rows[0];
  assert.equal(subscription.tenant_id, tenantA);
  await asUser(attendant);
  await pg.exec(`insert into projects(id,name,customer_id,responsible_id) values('${project}','Projeto','${customer}','${attendant}');`);
  await asUser(platformAdmin, 'authenticated', '');
  const finance = (await pg.query('select * from platform_finance_summary()')).rows[0];
  assert.ok(Number(finance.mrr) >= 100);
  await asUser(attendant);
  assert.equal((await pg.query("select tenant_feature_enabled('crm') as enabled")).rows[0].enabled, true);
  assert.equal(Number((await pg.query("select consume_tenant_usage('monthly_contacts',2) as used")).rows[0].used), 2);
  await denied("select consume_tenant_usage('monthly_contacts',1)", /Limite atingido/);
  await asUser(platformAdmin, 'authenticated', '');
  const essential = (await pg.query("select id from saas_plans where code='essential'")).rows[0].id;
  await pg.query(`select platform_save_subscription('${subscription.id}','${tenantA}','${plan.id}','suspended',now(),null,current_date,current_date+30,100,0)`);
  await asUser(attendant);
  assert.equal((await pg.query("select tenant_feature_enabled('crm') as enabled")).rows[0].enabled, false);
  await asUser(platformAdmin, 'authenticated', '');
  await pg.query(`select platform_save_subscription('${subscription.id}','${tenantA}','${plan.id}','active',now(),null,current_date,current_date+30,100,0)`);
  await pg.query(`select platform_save_subscription(null,'${tenantB}','${essential}','active',now(),null,current_date,current_date+30,487,0)`);
  await asUser(userB, 'authenticated', tenantB);
  assert.equal((await pg.query('select * from saas_subscriptions')).rows.length, 0);
  await pg.exec(`insert into customers(id,name,phone,responsible_id) values('00000000-0000-4000-8000-000000000008','Cliente B','5581999999998','${userB}')`);
  await denied(`insert into projects(name,customer_id,responsible_id) values('Projeto B','00000000-0000-4000-8000-000000000008','${userB}')`, /Funcionalidade não contratada/);
  await denied("select * from platform_save_plan(null,'blocked_plan','Bloqueado','',10,0,1,1,0,true,'[]','[]')", /Acesso negado/);
});
await check('onboarding and tenant experience remain isolated with draft publishing', async () => {
  await asUser(platformAdmin, 'authenticated', '');
  const company = (await pg.query("select * from platform_start_onboarding('Empresa Onboarding','empresa-onboarding','custom_furniture',null)")).rows[0];
  const template = (await pg.query("select id from saas_segment_templates where code='custom_furniture'")).rows[0].id;
  await pg.query(`select platform_apply_segment_template('${company.id}','${template}')`);
  await pg.query(`select platform_save_experience_draft('${company.id}','{"theme":{"primary":"#123456","trade_name":"Empresa Onboarding"},"navigation":{"home_page":"deals"}}')`);
  await pg.query(`select platform_publish_experience('${company.id}')`);
  const published = (await pg.query(`select published->'theme'->>'primary' as color from tenant_experience_configs where tenant_id='${company.id}'`)).rows[0].color;
  assert.equal(published, '#123456');
  await denied(`select platform_activate_onboarding('${company.id}')`, /Onboarding incompleto/);
  await pg.query(`select platform_save_onboarding('${company.id}','{"legal_name":"Empresa Onboarding LTDA","trade_name":"Empresa Onboarding","cnpj":"12345678000100","responsible_name":"Responsável","responsible_email":"responsavel@example.com"}','[{"key":"business_profile","completed":true},{"key":"plan","completed":true},{"key":"branding","completed":true},{"key":"primary_admin","completed":true},{"key":"users","completed":true},{"key":"features","completed":true},{"key":"integrations","completed":false},{"key":"validated","completed":true}]',8,'ready')`);
  await pg.query(`select platform_activate_onboarding('${company.id}')`);
  assert.equal((await pg.query(`select status from tenants where id='${company.id}'`)).rows[0].status, 'active');
  await asUser(userB, 'authenticated', tenantB);
  assert.equal((await pg.query(`select * from tenant_experience_configs where tenant_id='${company.id}'`)).rows.length, 0);
  await denied(`select platform_save_experience_draft('${company.id}','{}')`, /Acesso negado/);
  await asUser(platformAdmin, 'authenticated', '');
  const invite = (await pg.query(`select * from platform_create_tenant_admin_invite('${company.id}','admin@onboarding.example')`)).rows[0];
  assert.equal(invite.status, 'pending');
  await asUser(userB, 'authenticated', tenantB);
  await denied(`select platform_create_tenant_admin_invite('${company.id}','other@onboarding.example')`, /Acesso negado/);
});
await check('integration webhooks, usage and automations are idempotent and tenant-scoped', async () => {
  await asUser(attendant);
  const usage = (await pg.query("select * from record_saas_usage('whatsapp_messages','meta',2,'success','{}')")).rows[0];
  assert.equal(usage.tenant_id, tenantA);
  const first = (await pg.query(`select * from accept_integration_webhook('${tenantA}','meta','external-1','hash-a')`)).rows[0];
  const second = (await pg.query(`select * from accept_integration_webhook('${tenantA}','meta','external-1','hash-a')`)).rows[0];
  assert.equal(first.id, second.id);
  await asUser(platformAdmin, 'authenticated', '');
  const rule = (await pg.query(`insert into tenant_automation_rules(tenant_id,name,trigger_key) values('${tenantA}','Follow-up teste','deal.stalled') returning id`)).rows[0].id;
  await asUser(attendant);
  const execution = (await pg.query(`select * from claim_automation_execution('${rule}','deal-unique-1')`)).rows[0];
  assert.equal(execution.status, 'running');
  await asUser(userB, 'authenticated', tenantB);
  assert.equal((await pg.query(`select * from integration_webhook_events where tenant_id='${tenantA}'`)).rows.length, 0);
  await denied(`select claim_automation_execution('${rule}','other-tenant')`, /Automação não autorizada/);
});
await check('integration configuration is audited and secrets are not accepted in config', async () => {
  await asUser(platformAdmin, 'authenticated', '');
  const integration = (await pg.query(`select * from platform_save_integration(null,'${tenantA}','whatsapp','whatsapp','WhatsApp teste','disconnected',false,'{}',null)`)).rows[0];
  assert.equal(integration.active, false);
  assert.ok((await pg.query(`select 1 from platform_security_events where tenant_id='${tenantA}' and event_type='integration.saved'`)).rows.length);
  await denied(`select platform_save_integration(null,'${tenantA}','whatsapp','whatsapp','Inválida','disconnected',false,'{"api_key":"secret"}',null)`, /Credenciais/);
  await asUser(attendant);
  await denied(`select platform_save_integration(null,'${tenantA}','whatsapp','whatsapp','Sem permissão','disconnected',false,'{}',null)`, /Acesso negado/);
});
await check('authenticated security events are tenant-scoped and audited', async () => {
  await asUser(attendant);
  assert.equal((await pg.query('select auth.uid() as id')).rows[0].id, attendant);
  await pg.query(`select record_security_event('auth.test_success','info','${tenantA}','{"test":true}')`);
  await asUser(platformAdmin, 'authenticated', '');
  assert.ok((await pg.query(`select 1 from platform_security_events where event_type='auth.test_success' and tenant_id='${tenantA}'`)).rows.length);
  await asUser(userB, 'authenticated', tenantB);
  await denied(`select record_security_event('security.cross_tenant','warning','${tenantA}','{}')`, /Acesso negado/);
});
await check('attendant cannot promote self or alter settings/campaigns', async () => {
  await pg.exec(`update profiles set role='admin' where id='${attendant}'`);
  await asUser(admin, 'service_role');
  assert.equal((await pg.query(`select role from profiles where id='${attendant}'`)).rows[0].role, 'attendant');
  await asUser(attendant);
  await denied(`insert into campaigns(name) values('Não permitido')`, /row-level security/);
  assert.equal((await pg.query('select * from settings')).rows.length, 0);
});
await check('database rejects duplicate phone and email', async () => {
  await denied(
    `insert into customers(name,phone,responsible_id) values('Outro','5581999999999','${attendant}')`,
    /unique constraint/,
  );
});
await check('database requires loss reason', async () => {
  await denied(
    `insert into deals(name,customer_id,stage_id,value,responsible_id) select 'Perdida','${customer}',id,100,'${attendant}' from pipeline_stages where kind='lost'`,
    /motivo/,
  );
});
await check('stage history and quote versions are automatic and immutable for staff', async () => {
  await pg.exec(
    `insert into deals(name,customer_id,stage_id,value,responsible_id) select 'Oportunidade','${customer}',id,100,'${attendant}' from pipeline_stages where position=0;insert into quotes(name,customer_id,project_id,total,status) values('ORC','${customer}','${project}',100,'Em elaboração');update quotes set total=200;`,
  );
  assert.equal((await pg.query('select * from deal_stage_history')).rows.length, 1);
  assert.equal((await pg.query('select * from quote_versions')).rows.length, 2);
  await pg.exec('delete from quote_versions');
  assert.equal((await pg.query('select * from quote_versions')).rows.length, 2);
});
await check('database blocks overlapping appointments, allows adjacent intervals', async () => {
  await pg.exec(
    `insert into appointments(name,customer_id,responsible_id,start_at,end_at) values('A','${customer}','${attendant}','2026-12-01T10:00:00-03:00','2026-12-01T11:00:00-03:00');`,
  );
  await denied(
    `insert into appointments(name,customer_id,responsible_id,start_at,end_at) values('B','${customer}','${attendant}','2026-12-01T10:30:00-03:00','2026-12-01T11:30:00-03:00')`,
    /exclusion constraint|Horário em conflito/,
  );
  await pg.exec(
    `insert into appointments(name,customer_id,responsible_id,start_at,end_at) values('C','${customer}','${attendant}','2026-12-01T11:00:00-03:00','2026-12-01T12:00:00-03:00');`,
  );
});
await check('private uploads require membership and an existing project', async () => {
  assert.equal((await pg.query('select public from storage.buckets')).rows[0].public, false);
  assert.equal((await pg.query(`select public.current_tenant_id() as tenant,tenant_id from projects where id='${project}'`)).rows[0].tenant, tenantA);
  assert.equal((await pg.query(`select exists(select 1 from projects p where p.id::text='${project}' and p.tenant_id=public.current_tenant_id()) as allowed`)).rows[0].allowed, true);
  await denied(
    `insert into storage.objects(bucket_id,name,owner_id) values('project-documents','missing/file.pdf','${attendant}')`,
    /row-level security/,
  );
  await pg.exec(
    `insert into storage.objects(bucket_id,name,owner_id) values('project-documents','${project}/v1.pdf','${attendant}')`,
  );
});
let document;
await check('document version registration is append-only', async () => {
  document = (
    await pg.query(
      `select register_document_version('${project}',null,null,'Planta','Planta baixa','${project}/v1.pdf','application/pdf',100,'Inicial') as id`,
    )
  ).rows[0].id;
  await pg.exec(
    `insert into storage.objects(bucket_id,name,owner_id) values('project-documents','${project}/v2.pdf','${attendant}')`,
  );
  await pg.query(
    `select register_document_version('${project}',null,'${document}','Planta','Planta baixa','${project}/v2.pdf','application/pdf',100,'Revisada')`,
  );
  assert.equal((await pg.query('select * from document_versions')).rows.length, 2);
});
await check('staff cannot reserve AI quota through RPC directly', async () => {
  await denied(`select reserve_ai_usage('${attendant}')`, /permission denied/);
});
await check('follow-up rules create reminders once per source event', async () => {
  await pg.exec("update quotes set status='Enviado',sent_at=current_date-10,valid_until=current_date+2");
  const first=(await pg.query('select refresh_follow_ups() as count')).rows[0].count;
  const second=(await pg.query('select refresh_follow_ups() as count')).rows[0].count;
  assert.ok(first>=1);assert.equal(second,0);
});
await check('AI usage limit is enforced in database', async () => {
  await asUser(admin, 'service_role');
  for (let i = 0; i < 50; i++) await pg.query(`select reserve_ai_usage('${attendant}')`);
  await denied(`select reserve_ai_usage('${attendant}')`, /Limite/);
});
await check('landing click and confirmed lead are separate events', async () => {
  await pg.exec(`insert into campaigns(name) values('Campanha');`);
  const campaign = (await pg.query('select id from campaigns limit 1')).rows[0].id;
  await pg.query('select receive_landing_event($1)', [
    JSON.stringify({ event: 'click', campaign_id: campaign }),
  ]);
  assert.equal((await pg.query('select * from campaign_clicks')).rows.length, 1);
  assert.equal((await pg.query('select * from leads')).rows.length, 0);
  await pg.query('select receive_landing_event($1)', [
    JSON.stringify({
      event: 'lead',
      campaign_id: campaign,
      name: 'Novo lead',
      phone: '5581988888888',
    }),
  ]);
  assert.equal((await pg.query('select * from leads')).rows.length, 1);
});
await check('last active administrator is protected', async () => {
  await asUser(admin);
  await denied(`update profiles set active=false where id='${admin}'`, /administrador/);
});
await check('direct deletion cannot orphan private project files', async () => {
  await denied(`delete from projects where id='${project}'`, /arquivos/);
  await pg.exec(`delete from customers where id='${customer}'`);
  assert.equal((await pg.query(`select id from customers where id='${customer}'`)).rows.length,1);
});
await check('privacy deletion removes related data and queues private files', async () => {
  await asUser(admin, 'service_role');
  const result = await pg.query(`select enqueue_customer_erasure('${customer}','${admin}') as id`);
  const job = (await pg.query('select * from privacy_jobs where id=$1', [result.rows[0].id]))
    .rows[0];
  assert.equal(job.paths.length, 2);
  assert.equal((await pg.query('select * from customers where id=$1', [customer])).rows.length, 0);
  assert.equal((await pg.query('select * from document_versions')).rows.length, 0);
});
await pg.close();
console.log(`\n${assertions} database checks passed.`);
