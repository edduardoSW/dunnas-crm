import { adminClient, respond, preflight, limitedBody, uuid } from '../_shared/http.ts';
// Server-to-server only. The shared secret must never appear in landing-page JavaScript.
Deno.serve(async (req: Request) => {
  const early = preflight(req);
  if (early) return early;
  const expected = Deno.env.get('LANDING_INTAKE_SECRET'),
    provided = req.headers.get('x-intake-key') || '';
  if (!expected || provided.length !== expected.length)
    return respond(req, { error: 'Não autorizado' }, 401);
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= provided.charCodeAt(i) ^ expected.charCodeAt(i);
  if (diff) return respond(req, { error: 'Não autorizado' }, 401);
  try {
    const input = await limitedBody(req);
    if (!['lead', 'click'].includes(input.event))
      return respond(req, { error: 'Evento inválido' }, 400);
    if (input.campaign_id && !uuid(input.campaign_id))
      return respond(req, { error: 'Campanha inválida' }, 400);
    let phone = String(input.phone || '').replace(/\D/g, '');
    if (phone.length === 10 || phone.length === 11) phone = '55' + phone;
    if (input.event === 'lead' && (!String(input.name || '').trim() || !/^\d{12,15}$/.test(phone)))
      return respond(req, { error: 'Nome e telefone são obrigatórios' }, 400);
    const payload: Record<string, unknown> = {
      event: input.event,
      campaign_id: input.campaign_id || null,
      phone,
    };
    for (const key of [
      'name',
      'email',
      'interests','environment_status','architectural_status','visit_availability','property_type','property_area','property_location',
      'utm_source',
      'utm_medium',
      'utm_campaign',
      'utm_content',
      'utm_term',
    ])
      payload[key] = String(input[key] || '').slice(0, 300);
    const { data, error } = await adminClient().rpc('receive_landing_event', { payload });
    if (error)
      return respond(
        req,
        { error: 'Evento rejeitado. Verifique duplicidades, campanha e limites.' },
        400,
      );
    return respond(req, { id: data }, 201);
  } catch {
    return respond(req, { error: 'Solicitação inválida' }, 400);
  }
});
