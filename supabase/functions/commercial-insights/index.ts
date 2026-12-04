import { authenticate, adminClient, respond, preflight, limitedBody } from '../_shared/http.ts';

const hex = (bytes: ArrayBuffer) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
async function digest(value: string) { return hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))); }

Deno.serve(async (req) => {
  const early = preflight(req); if (early) return early;
  let budgetReserved = false;
  try {
    const { user, client } = await authenticate(req), body = await limitedBody(req);
    const from = String(body.period_from || new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10));
    const to = String(body.period_to || new Date().toISOString().slice(0, 10));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) return respond(req, { error: 'Período inválido.' }, 400);
    const snapshot = await client.rpc('acquisition_snapshot', { p_from: from, p_to: to });
    if (snapshot.error) throw snapshot.error;
    const indicators = JSON.stringify(snapshot.data);
    const indicatorsHash = await digest(indicators), cacheKey = await digest(`${from}|${to}|${indicatorsHash}`), admin = adminClient();
    const cached = await admin.from('strategic_analyses').select('content,model,input_tokens,output_tokens,total_tokens,estimated_cost,created_at').eq('cache_key', cacheKey).maybeSingle();
    if (cached.data) return respond(req, { content: cached.data.content, cached: true, usageMetadata: { promptTokenCount: cached.data.input_tokens, candidatesTokenCount: cached.data.output_tokens, totalTokenCount: cached.data.total_tokens }, created_at: cached.data.created_at });
    const reserve = await admin.rpc('reserve_ai_usage', { p_user: user.id });
    if (reserve.error || Number(reserve.data || 0) > 50) return respond(req, { error: 'Limite diário de IA atingido.' }, 429);
    const estimate = Number(Deno.env.get('GEMINI_STRATEGIC_MAX_OUTPUT_TOKENS') || 700), estimatedCost = estimate * Number(Deno.env.get('GEMINI_ESTIMATED_COST_PER_TOKEN') || 0);
    const budget = await admin.rpc('reserve_ai_budget', { p_estimate: estimate, p_cost: estimatedCost });
    if (budget.error || budget.data !== true) return respond(req, { error: 'Orçamento mensal ou concorrência de IA atingido.' }, 429);
    budgetReserved = true;
    const key = Deno.env.get('GEMINI_API_KEY'), model = Deno.env.get('GEMINI_MODEL') || 'gemini-3.5-flash-lite';
    if (!key) return respond(req, { error: 'IA estratégica não configurada no backend.' }, 503);
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, signal: AbortSignal.timeout(30000), body: JSON.stringify({ systemInstruction: { parts: [{ text: 'Você é analista comercial da Dunnas Planejados. Interprete somente os indicadores consolidados fornecidos. Responda em português brasileiro, com JSON válido contendo resumo, pontos_fortes, gargalos, recomendacoes e limitacoes. Não invente métricas nem trate dados demonstrativos como reais.' }] }, contents: [{ role: 'user', parts: [{ text: JSON.stringify({ periodo: { from, to }, indicadores: snapshot.data }) }] }], generationConfig: { temperature: 0.2, maxOutputTokens: Number(Deno.env.get('GEMINI_STRATEGIC_MAX_OUTPUT_TOKENS') || 700), responseMimeType: 'application/json' } }) });
    if (!response.ok) throw new Error('O provedor de IA está indisponível.');
    const result = await response.json(), content = result.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text || '').join('').trim();
    if (!content) return respond(req, { error: 'A IA não retornou uma análise utilizável.' }, 502);
    const usage = result.usageMetadata || {}, total = Number(usage.totalTokenCount || 0), cost = total * Number(Deno.env.get('GEMINI_ESTIMATED_COST_PER_TOKEN') || 0);
    const inserted = await admin.from('strategic_analyses').insert({ cache_key: cacheKey, period_from: from, period_to: to, indicators_hash: indicatorsHash, content, model, input_tokens: usage.promptTokenCount || null, output_tokens: usage.candidatesTokenCount || null, total_tokens: total || null, estimated_cost: cost, created_by: user.id });
    if (inserted.error) throw inserted.error;
    await admin.rpc('release_ai_budget', { p_tokens: total, p_cost: cost }); budgetReserved = false;
    return respond(req, { content, cached: false, usageMetadata: usage });
  } catch (e) { if (budgetReserved) await adminClient().rpc('release_ai_budget', { p_tokens: 0, p_cost: 0 }); return respond(req, { error: (e as Error).message || 'Não foi possível gerar a análise estratégica.' }, 500); }
});
