import { supabase } from './supabase';

export type TenantExperience = { draft?: Record<string, any>; published: Record<string, any>; version: number };
function db() { if (!supabase) throw new Error('Supabase não configurado.'); return supabase as any; }
export async function loadTenantExperience(): Promise<TenantExperience | null> {
  if (!supabase) return null;
  const { data, error } = await db().from('tenant_experience_configs').select('published,version').maybeSingle();
  if (error) throw new Error(error.message);
  return data as TenantExperience | null;
}
export function applyTenantTheme(config: Record<string, any> | null | undefined) {
  const root = document.documentElement;
  const theme = config?.theme || {};
  const values: Record<string, string> = { '--tenant-primary': theme.primary || '#6f7e5d', '--tenant-secondary': theme.secondary || '#344334', '--tenant-accent': theme.accent || '#b6cf88', '--tenant-surface': theme.surface || '#ffffff', '--tenant-background': theme.background || '#f5f7f2', '--tenant-font': theme.font || 'Inter, system-ui, sans-serif' };
  Object.entries(values).forEach(([key, value]) => root.style.setProperty(key, value));
  root.dataset.tenantTheme = config ? 'custom' : 'default';
}
export function clearTenantTheme() { applyTenantTheme(null); }
