import { supabase } from './supabase';

export async function calendarCall(body: Record<string, unknown>) {
  if (!supabase) throw new Error('Configure o Supabase.');
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('Não foi possível iniciar uma sessão privada para este visitante.');
  const { data, error } = await supabase.functions.invoke('google-calendar', { body });
  if (error || data?.error) throw new Error(data?.error || 'Falha na integração Google Calendar.');
  return data;
}

export async function ensureCalendarSession() {
  if (!supabase) throw new Error('Configure o Supabase.');
  const { data: { session } } = await supabase.auth.getSession();
  if (session) return session;
  const { data, error } = await supabase.auth.signInAnonymously();
  if (error || !data.session) throw new Error('Não foi possível iniciar uma sessão privada para este visitante.');
  return data.session;
}
