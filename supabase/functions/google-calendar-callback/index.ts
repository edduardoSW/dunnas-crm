import { adminClient } from '../_shared/http.ts';
import { seal } from '../_shared/google.ts';

// OAuth callback separated from the authenticated command endpoint.
Deno.serve(async (req: Request) => {
  const url = new URL(req.url);
  if (req.method !== 'GET') return new Response('Método não permitido', { status: 405 });
  const state = url.searchParams.get('state');
  const code = url.searchParams.get('code');
  const error = url.searchParams.get('error');
  const appUrl = Deno.env.get('GOOGLE_APP_URL');
  try {
    if (!appUrl) throw new Error('GOOGLE_APP_URL não configurado.');
    if (error) throw new Error('Autorização Google recusada.');
    if (!state || !code) throw new Error('Retorno OAuth incompleto.');
    const db = adminClient();
    const saved = await db.from('calendar_oauth_states').delete().eq('state', state).gt('expires_at', new Date().toISOString()).select().single();
    if (saved.error || !saved.data) throw new Error('Estado OAuth expirado ou inválido.');
    const response = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ code, client_id: Deno.env.get('GOOGLE_CLIENT_ID') || '', client_secret: Deno.env.get('GOOGLE_CLIENT_SECRET') || '', redirect_uri: Deno.env.get('GOOGLE_REDIRECT_URI') || '', code_verifier: saved.data.verifier, grant_type: 'authorization_code' }), signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw new Error('Não foi possível trocar o código OAuth.');
    const tokens = await response.json();
    if (!tokens.refresh_token) throw new Error('O Google não retornou refresh token. Autorize novamente.');
    let google_email = null, google_name = null;
    try { const identity = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: `Bearer ${tokens.access_token}` }, signal: AbortSignal.timeout(10000) }); if (identity.ok) { const data = await identity.json(); google_email = data.email || null; google_name = data.name || null; } } catch { /* identity is optional */ }
    const stored = await db.from('calendar_connections').upsert({ user_id: saved.data.user_id, tokens_encrypted: await seal(JSON.stringify({ ...tokens, expires_at: Date.now() + tokens.expires_in * 1000 })), google_email, google_name, last_error: null });
    if (stored.error) throw stored.error;
    return Response.redirect(`${appUrl.replace(/\/$/, '')}/?calendar=connected`, 302);
  } catch (e) {
    return appUrl ? Response.redirect(`${appUrl.replace(/\/$/, '')}/?calendar_error=${encodeURIComponent((e as Error).message)}`, 302) : new Response((e as Error).message, { status: 400 });
  }
});
