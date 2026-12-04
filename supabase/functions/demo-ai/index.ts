import { adminClient, limitedBody, preflight, respond } from '../_shared/http.ts';
const allowed = new Set(['briefing', 'qualify', 'proposal', 'followup', 'summary', 'insights']);
const encoder = new TextEncoder();
async function digest(value: string) { const d = await crypto.subtle.digest('SHA-256', encoder.encode(value)); return Array.from(new Uint8Array(d)).map((x) => x.toString(16).padStart(2, '0')).join(''); }
Deno.serve(async (req: Request) => {
  const early = preflight(req); if (early) return early;
  const db = adminClient(); let visitor = '';
  try {
    const body = await limitedBody(req), action = String(body.action || ''); if (!allowed.has(action)) throw new Error('Operação de demonstração não autorizada.');
    const intent = String(body.intent || '');
    const metrics = action === 'insights' ? JSON.stringify(body.metrics || {}).slice(0, 6000) : '';
    const contextText = action === 'insights' ? '' : JSON.stringify(body.context || {}).slice(0, 4000);
    const key = await digest(`${action}|${intent}|${metrics}|${contextText}|dunnas-safe-demo-v4`); visitor = await digest(`${req.headers.get('x-forwarded-for') || 'unknown'}|${Deno.env.get('DEMO_AI_RATE_SALT') || 'missing'}`);
    const reservation = await db.rpc('reserve_demo_ai', { p_visitor: visitor }); if (reservation.error) throw reservation.error; if (!reservation.data?.allowed) return respond(req, { error: 'Limite de IA da demonstração atingido. Tente novamente mais tarde.' }, 429);
    const cached = await db.from('demo_ai_cache').select('content').eq('cache_key', key).gt('expires_at', new Date().toISOString()).maybeSingle(); if (cached.data?.content) { await db.rpc('release_demo_ai', { p_visitor: visitor }); return respond(req, { content: cached.data.content, cached: true }); }
    const apiKey = Deno.env.get('GEMINI_API_KEY'), model = Deno.env.get('GEMINI_MODEL') || 'gemini-3.5-flash-lite'; if (!apiKey) throw new Error('IA demo não configurada no backend.');
    const instructions: Record<string, string> = { briefing: 'Gere um briefing comercial curto.', qualify: 'Extraia necessidades e dúvidas explícitas.', proposal: 'Sugira texto comercial sem preços inventados.', followup: 'Sugira um próximo contato contextual.', summary: 'Resuma a negociação em tópicos.', insights: 'Interprete os indicadores consolidados e recomende ações comerciais específicas.' };
    let context: unknown = action === 'insights' ? { indicadores: JSON.parse(metrics || '{}') } : { cliente: 'demonstrativo interessado em cozinha e quarto', projeto: 'preliminar, aguardando validação de medidas' };
    if (action !== 'insights' && contextText) { try { context = { objetivo: intent, ...JSON.parse(contextText) }; } catch { throw new Error('Contexto da demonstração inválido.'); } }
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey }, signal: AbortSignal.timeout(30000), body: JSON.stringify({ systemInstruction: { parts: [{ text: 'Você é uma IA de demonstração da Dunnas. Use somente o contexto fornecido, não invente dados e responda em português para revisão humana.' }] }, contents: [{ role: 'user', parts: [{ text: JSON.stringify({ tarefa: instructions[action], contexto: context }) }] }], generationConfig: { temperature: 0.2, maxOutputTokens: Number(Deno.env.get(action === 'insights' ? 'GEMINI_STRATEGIC_MAX_OUTPUT_TOKENS' : 'GEMINI_MAX_OUTPUT_TOKENS') || (action === 'insights' ? 700 : 1024)), ...(action === 'insights' ? { responseMimeType: 'application/json' } : {}) } }) });
    if (!response.ok) {
      let detail = '';
      try { const errorBody = await response.json(); detail = errorBody?.error?.message || errorBody?.error?.status || ''; } catch { /* resposta sem JSON */ }
      throw new Error(response.status === 429 ? `Limite do provedor de IA atingido${detail ? `: ${detail}` : '.'}` : `Gemini indisponível (${response.status})${detail ? `: ${detail}` : '.'}`);
    }
    const result = await response.json(), content = result.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text || '').join('').trim(); if (!content) throw new Error('Resposta vazia do Gemini.');
    await db.from('demo_ai_cache').upsert({ cache_key: key, action, content, expires_at: new Date(Date.now() + 86400000).toISOString() }); await db.rpc('release_demo_ai', { p_visitor: visitor }); return respond(req, { content, cached: false, usageMetadata: result.usageMetadata || null });
  } catch (e) { if (visitor) await db.rpc('release_demo_ai', { p_visitor: visitor }); const message = (e as Error).message; const status = /Limite de IA|Limite do provedor/.test(message) ? 429 : /não configurada|indisponível|Resposta vazia|inválido/.test(message) ? 502 : 400; return respond(req, { error: message }, status); }
});
