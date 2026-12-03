import { adminClient, limitedBody, preflight, respond } from '../_shared/http.ts';
const allowed = new Set(['briefing','qualify','proposal','followup','summary']);
const encoder = new TextEncoder();
async function digest(value:string){const d=await crypto.subtle.digest('SHA-256',encoder.encode(value));return Array.from(new Uint8Array(d)).map(x=>x.toString(16).padStart(2,'0')).join('');}
Deno.serve(async (req:Request)=>{
  const early=preflight(req);if(early)return early;
  const db=adminClient();let visitor='';
  try{
    const body=await limitedBody(req);const action=String(body.action||'');if(!allowed.has(action))throw new Error('Operação de demonstração não autorizada.');
    // Public demo never forwards visitor-provided text to Gemini; only this fixed safe context is used.
    const text='';const key=await digest(`${action}|dunnas-safe-demo-v1`);visitor=await digest(`${req.headers.get('x-forwarded-for')||'unknown'}|${Deno.env.get('DEMO_AI_RATE_SALT')||'missing'}`);
    const reservation=await db.rpc('reserve_demo_ai',{p_visitor:visitor});if(reservation.error)throw reservation.error;if(!reservation.data?.allowed)return respond(req,{error:'Limite de IA da demonstração atingido. Tente novamente mais tarde.'},429);
    const cached=await db.from('demo_ai_cache').select('content').eq('cache_key',key).gt('expires_at',new Date().toISOString()).maybeSingle();if(cached.data?.content){await db.rpc('release_demo_ai',{p_visitor:visitor});return respond(req,{content:cached.data.content,cached:true});}
    const apiKey=Deno.env.get('GEMINI_API_KEY'),model=Deno.env.get('GEMINI_MODEL')||'gemini-2.5-flash';if(!apiKey)throw new Error('IA demo não configurada no backend.');
    const instructions={briefing:'Gere um briefing comercial curto para uma marcenaria planejada.',qualify:'Extraia necessidades e dúvidas explícitas de uma conversa.',proposal:'Sugira texto comercial sem preços, prazos ou especificações inventadas.',followup:'Sugira um próximo contato contextual e humano.',summary:'Resuma a negociação em tópicos objetivos.'}[action];
    const response=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':apiKey},signal:AbortSignal.timeout(30000),body:JSON.stringify({systemInstruction:{parts:[{text:'Você é uma IA de demonstração da Dunnas. Use somente o contexto fictício abaixo. Nunca invente medidas, preços, materiais ou dados pessoais reais. Retorne texto em português para revisão humana.'}]},contents:[{role:'user',parts:[{text:JSON.stringify({tarefa:instructions,contexto:'Cliente demonstrativo interessado em cozinha e quarto, com projeto preliminar e necessidade de validar medidas em visita técnica.',conversa:text})}]}],generationConfig:{temperature:0.2,maxOutputTokens:Number(Deno.env.get('GEMINI_MAX_OUTPUT_TOKENS')||1024)}})});
    if(!response.ok){const detail=(await response.text()).slice(0,240);throw new Error(response.status===429?'Limite do provedor de IA atingido.':`Gemini indisponível (${response.status}): ${detail}`);}const result=await response.json();const content=result.candidates?.[0]?.content?.parts?.map((p:{text?:string})=>p.text||'').join('').trim();if(!content)throw new Error('Resposta vazia do Gemini.');
    await db.from('demo_ai_cache').upsert({cache_key:key,action,content,expires_at:new Date(Date.now()+86400000).toISOString()});await db.rpc('release_demo_ai',{p_visitor:visitor});return respond(req,{content,cached:false,usageMetadata:result.usageMetadata||null});
  }catch(e){if(visitor)await db.rpc('release_demo_ai',{p_visitor:visitor});return respond(req,{error:(e as Error).message},400);}
});
