import { supabase } from './supabase';
export type Integration = { id: string; tenant_id: string; provider: string; integration_type: string; display_name: string; status: string; active: boolean; last_sync_at: string | null; last_error: string | null; config: Record<string, any>; secret_ref: string | null };
export type IntegrationEvent = { id: string; tenant_id: string; event_type: string; severity: string; status: string; message: string; duration_ms: number | null; created_at: string };
export type IntegrationCenterData = { integrations: Integration[]; events: IntegrationEvent[]; usage: any[]; incidents: any[]; rates: any[] };
function client() { if (!supabase) throw new Error('Supabase não configurado.'); return supabase as any; }
export async function loadIntegrationCenter(): Promise<IntegrationCenterData> { const db = client(); const [integrations, events, usage, incidents, rates] = await Promise.all([db.from('tenant_integrations').select('*').order('updated_at', { ascending: false }), db.from('integration_events').select('*').order('created_at', { ascending: false }).limit(100), db.from('saas_usage_events').select('*').order('created_at', { ascending: false }).limit(200), db.from('platform_incidents').select('*').order('created_at', { ascending: false }).limit(100), db.from('saas_cost_rates').select('*').order('resource_key')]); for (const result of [integrations, events, usage, incidents, rates]) if (result.error) throw new Error(result.error.message); return { integrations: integrations.data || [], events: events.data || [], usage: usage.data || [], incidents: incidents.data || [], rates: rates.data || [] }; }
export async function saveIntegration(input: Partial<Integration> & { tenant_id: string; provider: string; integration_type: string; display_name: string }) {
  const { data, error } = await client().rpc('platform_save_integration', {
    p_id: input.id || null,
    p_tenant: input.tenant_id,
    p_provider: input.provider,
    p_integration_type: input.integration_type,
    p_display_name: input.display_name,
    p_status: input.status || 'disconnected',
    p_active: input.active ?? false,
    p_config: input.config || {},
    p_secret_ref: input.secret_ref || null,
  });
  if (error) throw new Error(error.message);
  return data as Integration;
}
