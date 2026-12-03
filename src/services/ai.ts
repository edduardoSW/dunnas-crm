const DEMO_FUNCTION_URL = 'https://jctarkvyfvpexejvutdb.supabase.co/functions/v1/demo-ai';

export async function invokeDemoAI(body: Record<string, unknown>) {
  const base = import.meta.env.VITE_SUPABASE_URL;
  const endpoint = base ? `${String(base).replace(/\/$/, '')}/functions/v1/demo-ai` : DEMO_FUNCTION_URL;
  const response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(35_000) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.error) throw new Error(data.error || 'Não foi possível acessar a IA demo.');
  return data as { content: string; cached?: boolean; usageMetadata?: Record<string, unknown> };
}
