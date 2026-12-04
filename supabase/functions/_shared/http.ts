import { createClient } from 'npm:@supabase/supabase-js@2';
export function cors(req: Request) {
  const origin = req.headers.get('origin') || '';
  const allowed = (Deno.env.get('APP_ORIGINS') || '')
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);
  return {
    'Access-Control-Allow-Origin': allowed.includes(origin) ? origin : 'null',
    'Access-Control-Allow-Headers':
      'authorization, x-client-info, apikey, content-type, x-intake-key',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
    'Content-Type': 'application/json',
  };
}
export function respond(req: Request, data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: cors(req) });
}
export function preflight(req: Request) {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(req) });
  if (req.method !== 'POST') return respond(req, { error: 'Método não permitido' }, 405);
  const origin = req.headers.get('origin');
  if (origin && cors(req)['Access-Control-Allow-Origin'] === 'null')
    return respond(req, { error: 'Origem não autorizada' }, 403);
  return null;
}
export const adminClient = () =>
  createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
export async function authenticate(req: Request, allowAnonymous = false) {
  const auth = req.headers.get('Authorization');
  if (!auth?.startsWith('Bearer ')) throw new Error('Não autorizado');
  const client = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: auth } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  if (allowAnonymous && user?.is_anonymous) return { client, user, profile: null };
  const {
    data: { user },
    error,
  } = await client.auth.getUser();
  if (error || !user) throw new Error('Não autorizado');
  const { data: profile } = await client
    .from('profiles')
    .select('id,role,active')
    .eq('id', user.id)
    .single();
  if (!profile?.active) throw new Error('Acesso inativo');
  return { client, user, profile };
}
export async function limitedBody(req: Request) {
  const text = await req.text();
  if (text.length > 20000) throw new Error('Solicitação muito grande');
  return JSON.parse(text);
}
export const uuid = (v: unknown): v is string =>
  typeof v === 'string' &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
