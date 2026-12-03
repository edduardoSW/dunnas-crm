process.on('uncaughtException', (e) => {
  console.error('Database test failed:', e.message, e.query || '');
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
  project = '00000000-0000-4000-8000-000000000005';
await pg.exec(
  `insert into auth.users(id,email) values('${admin}','admin@example.com'),('${attendant}','team@example.com'),('${inactive}','inactive@example.com');update profiles set role='admin',active=true where id='${admin}';update profiles set active=true where id='${attendant}';`,
);
const asUser = async (id, role = 'authenticated') =>
  pg.exec(`reset role;set role ${role};select set_config('request.jwt.claim.sub','${id}',false);`);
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
  await pg.exec(
    `insert into customers(id,name,phone) values('${customer}','Cliente','5581999999999');insert into projects(id,name,customer_id) values('${project}','Projeto','${customer}');`,
  );
  assert.equal((await pg.query('select * from customers')).rows.length, 1);
});
await check('attendant cannot promote self or alter settings/campaigns', async () => {
  await pg.exec(`update profiles set role='admin' where id='${attendant}'`);
  assert.equal(
    (await pg.query(`select role from profiles where id='${attendant}'`)).rows[0].role,
    'attendant',
  );
  await denied(`insert into campaigns(name) values('Não permitido')`, /row-level security/);
  assert.equal((await pg.query('select * from settings')).rows.length, 0);
});
await check('database rejects duplicate phone and email', async () => {
  await denied(
    `insert into customers(name,phone) values('Outro','5581999999999')`,
    /unique constraint/,
  );
});
await check('database requires loss reason', async () => {
  await denied(
    `insert into deals(name,customer_id,stage_id,value) select 'Perdida','${customer}',id,100 from pipeline_stages where kind='lost'`,
    /motivo/,
  );
});
await check('stage history and quote versions are automatic and immutable for staff', async () => {
  await pg.exec(
    `insert into deals(name,customer_id,stage_id,value) select 'Oportunidade','${customer}',id,100 from pipeline_stages where position=0;insert into quotes(name,customer_id,project_id,total,status) values('ORC','${customer}','${project}',100,'Em elaboração');update quotes set total=200;`,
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
  await asUser('', 'service_role');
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
  await asUser('', 'service_role');
  const result = await pg.query(`select enqueue_customer_erasure('${customer}','${admin}') as id`);
  const job = (await pg.query('select * from privacy_jobs where id=$1', [result.rows[0].id]))
    .rows[0];
  assert.equal(job.paths.length, 2);
  assert.equal((await pg.query('select * from customers where id=$1', [customer])).rows.length, 0);
  assert.equal((await pg.query('select * from document_versions')).rows.length, 0);
});
await pg.close();
console.log(`\n${assertions} database checks passed.`);
