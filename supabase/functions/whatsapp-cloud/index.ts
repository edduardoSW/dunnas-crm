import { adminClient, authenticate, cors, respond } from '../_shared/http.ts';

// Official WhatsApp Business Cloud API boundary. Credentials belong in Supabase secrets.
// Configure WHATSAPP_VERIFY_TOKEN, WHATSAPP_APP_SECRET and WHATSAPP_ACCESS_TOKEN server-side.
Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(req) });
  const url = new URL(req.url);
  if (req.method === 'GET') {
    const mode = url.searchParams.get('hub.mode');
    const token = url.searchParams.get('hub.verify_token');
    const challenge = url.searchParams.get('hub.challenge');
    if (mode === 'subscribe' && token && token === Deno.env.get('WHATSAPP_VERIFY_TOKEN')) return new Response(challenge || '', { status: 200 });
    return new Response('Forbidden', { status: 403 });
  }
  if (req.method !== 'POST') return respond(req, { error: 'Método não permitido' }, 405);
  try {
    const raw = await req.text();
    const payload = JSON.parse(raw);
    if (payload.action === 'send') {
      await authenticate(req);
      const to = String(payload.to || '').replace(/\D/g, '');
      const text = String(payload.body || '').trim();
      const phoneNumberId = Deno.env.get('WHATSAPP_PHONE_NUMBER_ID');
      const accessToken = Deno.env.get('WHATSAPP_ACCESS_TOKEN');
      if (!to || !text || text.length > 4096 || !phoneNumberId || !accessToken) throw new Error('Configure o destinatário, a mensagem e os secrets oficiais da Meta.');
      const response = await fetch(`https://graph.facebook.com/v21.0/${phoneNumberId}/messages`, { method: 'POST', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ messaging_product: 'whatsapp', to, type: 'text', text: { body: text } }), signal: AbortSignal.timeout(15000) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error?.message || 'A Meta recusou o envio.');
      return respond(req, result);
    }
    const signature = req.headers.get('x-hub-signature-256');
    const appSecret = Deno.env.get('WHATSAPP_APP_SECRET');
    if (!appSecret || !signature?.startsWith('sha256=')) return respond(req, { error: 'Assinatura do webhook ausente.' }, 401);
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(appSecret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const digest = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(raw));
    const expected = `sha256=${Array.from(new Uint8Array(digest)).map((byte) => byte.toString(16).padStart(2, '0')).join('')}`;
    if (signature.length !== expected.length) return respond(req, { error: 'Assinatura inválida.' }, 401);
    let mismatch = 0;
    for (let i = 0; i < expected.length; i++) mismatch |= signature.charCodeAt(i) ^ expected.charCodeAt(i);
    if (mismatch !== 0) return respond(req, { error: 'Assinatura inválida.' }, 401);
    const entry = payload.entry?.[0];
    const change = entry?.changes?.[0]?.value;
    const message = change?.messages?.[0];
    if (!message) return respond(req, { received: true });
    const phone = message.from;
    const name = change.contacts?.[0]?.profile?.name || phone;
    const body = message.text?.body || `[${message.type || 'evento'} recebido]`;
    const admin = adminClient();
    const customer = await admin.from('customers').select('id').or(`phone.eq.${phone},whatsapp.eq.${phone}`).maybeSingle();
    const conversation = await admin.from('conversations').upsert({ channel: 'whatsapp', external_id: phone, external_name: name, external_phone: phone, customer_id: customer.data?.id || null, status: 'pending', last_message_at: new Date().toISOString(), last_message_preview: body.slice(0, 120) }, { onConflict: 'channel,external_id' }).select().single();
    if (conversation.error) throw conversation.error;
    const saved = await admin.from('messages').insert({ conversation_id: conversation.data.id, external_id: message.id, direction: 'inbound', body, sent_at: new Date(Number(message.timestamp || Math.floor(Date.now() / 1000)) * 1000).toISOString(), delivery_status: 'received' });
    if (saved.error) throw saved.error;
    return respond(req, { received: true });
  } catch (error) { return respond(req, { error: (error as Error).message }, 400); }
});
