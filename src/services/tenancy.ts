import { supabase } from './supabase';

export type Tenant = {
  id: string;
  slug: string;
  name: string;
  status: 'active' | 'suspended' | 'archived';
  timezone: string;
};

export type TenantMembership = {
  tenant_id: string;
  role: 'tenant_admin' | 'seller' | 'member';
  status: 'active' | 'invited' | 'suspended' | 'revoked';
  tenant: Tenant;
};

const ACTIVE_TENANT_KEY = 'dunnas-active-tenant';

export async function listTenantMemberships(): Promise<TenantMembership[]> {
  if (!supabase) throw new Error('Supabase não configurado.');
  const client = supabase as any;
  const { data, error } = await client
    .from('tenant_memberships')
    .select('tenant_id,role,status,tenant:tenants(id,slug,name,status,timezone)')
    .eq('user_id', (await supabase.auth.getUser()).data.user?.id || '')
    .eq('status', 'active')
    .eq('tenant.status', 'active');
  if (error) throw error;
  return (data || []) as TenantMembership[];
}

export function preferredTenantId(memberships: TenantMembership[]) {
  let saved = '';
  try { saved = localStorage.getItem(ACTIVE_TENANT_KEY) || ''; } catch { /* storage unavailable */ }
  return memberships.some((item) => item.tenant_id === saved) ? saved : memberships[0]?.tenant_id || '';
}

export async function selectTenant(tenantId: string): Promise<Tenant> {
  if (!supabase) throw new Error('Supabase não configurado.');
  const { data, error } = await (supabase as any).rpc('set_active_tenant', { p_tenant: tenantId });
  if (error) throw new Error(error.message);
  try { localStorage.setItem(ACTIVE_TENANT_KEY, tenantId); } catch { /* storage unavailable */ }
  return data as Tenant;
}

export async function isPlatformAdminUser(userId: string): Promise<boolean> {
  if (!supabase) return false;
  // A decisão é tomada pelo Postgres com auth.uid(), nunca por um usuário
  // informado pelo cliente.
  void userId;
  const { data, error } = await (supabase as any).rpc('is_platform_admin');
  if (error) throw error;
  return data === true;
}
