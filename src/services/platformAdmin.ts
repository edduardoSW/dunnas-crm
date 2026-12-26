import { supabase } from './supabase';

export type PlatformTenant = {
  id: string;
  slug: string;
  name: string;
  status: 'active' | 'suspended' | 'archived';
  timezone: string;
  plan_code: 'essential' | 'complete' | 'pro' | null;
  created_at: string;
  updated_at: string;
};

export type PlatformUser = {
  id: string;
  name: string;
  active: boolean;
  created_at: string;
  memberships: Array<{ id: string; tenant_id: string; role: string; status: string; tenant?: { id: string; name: string; slug: string } }>;
};

export type PlatformAudit = {
  id: string;
  actor_id: string;
  tenant_id: string | null;
  operation: string;
  result: 'success' | 'failure';
  metadata: Record<string, unknown>;
  created_at: string;
  actor?: { name: string };
  tenant?: { name: string; slug: string } | null;
};

export type PlatformUsage = { tenant_id: string; tenant_name: string; ai_requests_today: number };
export type PlatformData = { tenants: PlatformTenant[]; users: PlatformUser[]; audit: PlatformAudit[]; usage: PlatformUsage[] };
export type PlanFeature = { key: string; enabled: boolean };
export type PlanLimit = { key: string; value: number };
export type PlatformPlan = { id: string; code: string; name: string; description: string; active: boolean; monthly_price: number | null; discount_percent: number; max_users: number | null; max_admins: number | null; max_sellers: number | null; features: PlanFeature[]; limits: PlanLimit[] };
export type TenantCommercialOverride = { tenant_id: string; features: PlanFeature[]; limits: PlanLimit[] };
export type PlatformSupportTicket = { id: string; tenant_id: string | null; requester_id: string | null; assignee_id: string | null; subject: string; description: string; category: string; priority: string; status: string; created_at: string; updated_at: string; resolved_at: string | null; tenant?: { name: string; slug: string } };
export type PlatformOperationsSummary = { open_tickets: number; critical_incidents: number; failed_integrations: number; security_events_24h: number; tenants_without_subscription: number };
export type PlatformAddon = { id: string; code: string; name: string; description: string; billing_type: 'recurring' | 'one_time'; unit_price: number; active: boolean };
export type PlatformSubscription = { id: string; tenant_id: string; plan_id: string; status: string; contracted_at: string; trial_ends_at: string | null; current_period_start: string | null; current_period_end: string | null; monthly_price: number; discount_percent: number; tenant?: { name: string; slug: string }; plan?: { name: string; code: string } };
export type PlatformPayment = { id: string; subscription_id: string; due_at: string; paid_at: string | null; amount: number; status: string; external_reference: string | null };
export type FinanceSummary = { mrr: number; arr: number; average_ticket: number; active_subscriptions: number; delinquent_subscriptions: number; canceled_subscriptions: number; contracting_tenants: number; expected_amount: number; received_amount: number; pending_amount: number };
export type OnboardingProfile = { tenant_id: string; legal_name: string; trade_name: string; cnpj: string; segment: string; contact_email: string; contact_phone: string; responsible_name: string; responsible_email: string; onboarding_status: string; onboarding_step: number };
export type ExperienceConfig = { tenant_id: string; draft: Record<string, any>; published: Record<string, any>; version: number };

function client() {
  if (!supabase) throw new Error('Supabase não configurado.');
  return supabase as any;
}

export async function loadPlatformData(): Promise<PlatformData> {
  const db = client();
  const [tenants, profiles, memberships, audit, usage] = await Promise.all([
    db.from('tenants').select('*').order('created_at', { ascending: false }),
    db.from('profiles').select('id,name,active,created_at').order('created_at', { ascending: false }),
    db.from('tenant_memberships').select('id,tenant_id,user_id,role,status,tenant:tenants(id,name,slug)'),
    db.from('platform_audit_logs').select('id,actor_id,tenant_id,operation,result,metadata,created_at,actor:profiles(name),tenant:tenants(name,slug)').order('created_at', { ascending: false }).limit(100),
    db.rpc('platform_usage_summary'),
  ]);
  for (const result of [tenants, profiles, memberships, audit, usage]) if (result.error) throw new Error(result.error.message);
  const byUser = new Map<string, PlatformUser>();
  for (const profile of profiles.data || []) byUser.set(profile.id, { ...profile, memberships: [] });
  for (const membership of memberships.data || []) byUser.get(membership.user_id)?.memberships.push(membership);
  return { tenants: tenants.data || [], users: [...byUser.values()], audit: audit.data || [], usage: usage.data || [] };
}

export async function createPlatformTenant(input: { name: string; slug: string; timezone: string; plan_code: string | null }) {
  const { data, error } = await client().rpc('platform_create_tenant', { p_name: input.name, p_slug: input.slug, p_timezone: input.timezone, p_plan_code: input.plan_code });
  if (error) throw new Error(error.message);
  return data as PlatformTenant;
}

export async function updatePlatformTenant(input: { id: string; name: string; slug: string; timezone: string; plan_code: string | null }) {
  const { data, error } = await client().rpc('platform_update_tenant', { p_tenant: input.id, p_name: input.name, p_slug: input.slug, p_timezone: input.timezone, p_plan_code: input.plan_code });
  if (error) throw new Error(error.message);
  return data as PlatformTenant;
}

export async function setPlatformTenantStatus(id: string, status: PlatformTenant['status']) {
  const { error } = await client().rpc('platform_set_tenant_status', { p_tenant: id, p_status: status });
  if (error) throw new Error(error.message);
}

export async function setPlatformMembership(input: { tenant_id: string; user_id: string; role: string; status: string }) {
  const { error } = await client().rpc('platform_set_membership', { p_tenant: input.tenant_id, p_user: input.user_id, p_role: input.role, p_status: input.status });
  if (error) throw new Error(error.message);
}

export async function setPlatformUserStatus(userId: string, active: boolean) {
  const { error } = await client().rpc('platform_set_user_status', { p_user: userId, p_active: active });
  if (error) throw new Error(error.message);
}

export async function loadCommercialData(filters: { from?: string | null; to?: string | null; tenant?: string | null; plan?: string | null; status?: string | null } = {}) {
  const db = client();
  const [plans, features, limits, addons, subscriptions, payments, history, finance, overrides, overrideLimits] = await Promise.all([
    db.from('saas_plans').select('*').order('name'),
    db.from('saas_plan_features').select('*'), db.from('saas_plan_limits').select('*'), db.from('saas_addons').select('*').order('name'),
    db.from('saas_subscriptions').select('*,tenant:tenants(name,slug),plan:saas_plans(name,code)').order('created_at', { ascending: false }),
    db.from('saas_subscription_payments').select('*').order('due_at', { ascending: false }).limit(200),
    db.from('saas_subscription_history').select('*,actor:profiles(name)').order('created_at', { ascending: false }).limit(200),
    db.rpc('platform_finance_summary', { p_from: filters.from || null, p_to: filters.to || null, p_tenant: filters.tenant || null, p_plan: filters.plan || null, p_status: filters.status || null }),
    db.from('saas_tenant_entitlements').select('*'), db.from('saas_tenant_limit_overrides').select('*'),
  ]);
  for (const result of [plans, features, limits, addons, subscriptions, payments, history, finance, overrides, overrideLimits]) if (result.error) throw new Error(result.error.message);
  const preparedPlans = (plans.data || []).map((plan: any) => ({ ...plan, features: (features.data || []).filter((item: any) => item.plan_id === plan.id).map((item: any) => ({ key: item.feature_key, enabled: item.enabled })), limits: (limits.data || []).filter((item: any) => item.plan_id === plan.id).map((item: any) => ({ key: item.limit_key, value: Number(item.limit_value) })) }));
  const overrideTenants = new Set([...(overrides.data || []).map((item: any) => item.tenant_id), ...(overrideLimits.data || []).map((item: any) => item.tenant_id)]);
  const commercialOverrides = [...overrideTenants].map((tenant_id) => ({ tenant_id, features: (overrides.data || []).filter((item: any) => item.tenant_id === tenant_id).map((item: any) => ({ key: item.feature_key, enabled: item.enabled })), limits: (overrideLimits.data || []).filter((item: any) => item.tenant_id === tenant_id).map((item: any) => ({ key: item.limit_key, value: Number(item.limit_value) })) }));
  return { plans: preparedPlans as PlatformPlan[], addons: (addons.data || []) as PlatformAddon[], subscriptions: (subscriptions.data || []) as PlatformSubscription[], payments: (payments.data || []) as PlatformPayment[], history: history.data || [], overrides: commercialOverrides as TenantCommercialOverride[], finance: (finance.data?.[0] || { mrr: 0, arr: 0, average_ticket: 0, active_subscriptions: 0, delinquent_subscriptions: 0, canceled_subscriptions: 0, contracting_tenants: 0, expected_amount: 0, received_amount: 0, pending_amount: 0 }) as FinanceSummary };
}

export async function saveTenantCommercialOverride(input: TenantCommercialOverride) {
  const { error } = await client().rpc('platform_save_tenant_entitlements', { p_tenant: input.tenant_id, p_features: input.features, p_limits: input.limits });
  if (error) throw new Error(error.message);
}

export async function loadPlatformOperations() {
  const db = client();
  const [tickets, security, summary] = await Promise.all([
    db.from('platform_support_tickets').select('*,tenant:tenants(name,slug)').order('created_at', { ascending: false }).limit(200),
    db.from('platform_security_events').select('*,actor:profiles(name),tenant:tenants(name,slug)').order('created_at', { ascending: false }).limit(200),
    db.rpc('platform_operations_summary'),
  ]);
  for (const result of [tickets, security, summary]) if (result.error) {
    // Compatibilidade durante a janela entre o deploy do front-end e a aplicação
    // da migration remota: os módulos ficam vazios, nunca com dados fictícios.
    if (result.error.code === 'PGRST202' || result.error.code === '42P01' || result.error.code === 'PGRST205') return { tickets: [], security: [], summary: { open_tickets: 0, critical_incidents: 0, failed_integrations: 0, security_events_24h: 0, tenants_without_subscription: 0 } as PlatformOperationsSummary };
    throw new Error(result.error.message);
  }
  return { tickets: (tickets.data || []) as PlatformSupportTicket[], security: security.data || [], summary: (summary.data?.[0] || { open_tickets: 0, critical_incidents: 0, failed_integrations: 0, security_events_24h: 0, tenants_without_subscription: 0 }) as PlatformOperationsSummary };
}

export async function savePlatformSupportTicket(input: Omit<PlatformSupportTicket, 'tenant' | 'created_at' | 'updated_at' | 'resolved_at' | 'requester_id'>) {
  const { data, error } = await client().rpc('platform_save_support_ticket', { p_id: input.id || null, p_tenant: input.tenant_id, p_subject: input.subject, p_description: input.description, p_category: input.category, p_priority: input.priority, p_status: input.status, p_assignee: input.assignee_id });
  if (error) throw new Error(error.message);
  return data as PlatformSupportTicket;
}

export async function savePlatformPlan(input: Omit<PlatformPlan, 'features' | 'limits'> & { id: string | null; features: PlanFeature[]; limits: PlanLimit[] }) {
  const { data, error } = await client().rpc('platform_save_plan', { p_id: input.id, p_code: input.code, p_name: input.name, p_description: input.description, p_monthly_price: input.monthly_price, p_discount: input.discount_percent, p_max_users: input.max_users, p_max_admins: input.max_admins, p_max_sellers: input.max_sellers, p_active: input.active, p_features: input.features, p_limits: input.limits });
  if (error) throw new Error(error.message);
  return data as PlatformPlan;
}

export async function savePlatformSubscription(input: Omit<PlatformSubscription, 'tenant' | 'plan'>) {
  const { data, error } = await client().rpc('platform_save_subscription', { p_id: input.id || null, p_tenant: input.tenant_id, p_plan: input.plan_id, p_status: input.status, p_contracted_at: input.contracted_at, p_trial_ends_at: input.trial_ends_at, p_period_start: input.current_period_start, p_period_end: input.current_period_end, p_monthly_price: input.monthly_price, p_discount: input.discount_percent });
  if (error) throw new Error(error.message);
  return data as PlatformSubscription;
}

export async function savePlatformAddon(input: PlatformAddon & { id: string | null }) {
  const { data, error } = await client().rpc('platform_save_addon', { p_id: input.id, p_code: input.code, p_name: input.name, p_description: input.description, p_billing_type: input.billing_type, p_unit_price: input.unit_price, p_active: input.active });
  if (error) throw new Error(error.message);
  return data as PlatformAddon;
}

export async function loadOnboardingData() {
  const db = client();
  const [profiles, checklists, configs, templates] = await Promise.all([db.from('tenant_business_profiles').select('*'), db.from('tenant_onboarding_checklist').select('*'), db.from('tenant_experience_configs').select('*'), db.from('saas_segment_templates').select('*').eq('active', true).order('name')]);
  for (const result of [profiles, checklists, configs, templates]) if (result.error) throw new Error(result.error.message);
  return { profiles: profiles.data as OnboardingProfile[], checklists: checklists.data || [], configs: configs.data as ExperienceConfig[], templates: templates.data || [] };
}
export async function startPlatformOnboarding(input: { name: string; slug: string; segment: string; plan_id: string | null }) { const { data, error } = await client().rpc('platform_start_onboarding', { p_name: input.name, p_slug: input.slug, p_segment: input.segment, p_plan: input.plan_id }); if (error) throw new Error(error.message); return data as PlatformTenant; }
export async function saveOnboarding(input: { tenant_id: string; profile: Record<string, any>; checklist: Array<{ key: string; completed: boolean }>; step: number; status: string }) { const { data, error } = await client().rpc('platform_save_onboarding', { p_tenant: input.tenant_id, p_profile: input.profile, p_checklist: input.checklist, p_step: input.step, p_status: input.status }); if (error) throw new Error(error.message); return data as OnboardingProfile; }
export async function saveExperienceDraft(tenantId: string, config: Record<string, any>) { const { data, error } = await client().rpc('platform_save_experience_draft', { p_tenant: tenantId, p_config: config }); if (error) throw new Error(error.message); return data as ExperienceConfig; }
export async function publishExperience(tenantId: string) { const { data, error } = await client().rpc('platform_publish_experience', { p_tenant: tenantId }); if (error) throw new Error(error.message); return data as ExperienceConfig; }
export async function applySegmentTemplate(tenantId: string, templateId: string) { const { data, error } = await client().rpc('platform_apply_segment_template', { p_tenant: tenantId, p_template: templateId }); if (error) throw new Error(error.message); return data as ExperienceConfig; }
export async function activateOnboarding(tenantId: string) { const { data, error } = await client().rpc('platform_activate_onboarding', { p_tenant: tenantId }); if (error) throw new Error(error.message); return data as PlatformTenant; }
export async function inviteTenantAdmin(tenantId: string, email: string) { const { data, error } = await client().rpc('platform_create_tenant_admin_invite', { p_tenant: tenantId, p_email: email }); if (error) throw new Error(error.message); return data; }
export async function recordSecurityEvent(eventType: string, tenantId?: string | null, severity: 'info' | 'warning' | 'critical' = 'info', metadata: Record<string, unknown> = {}) { const { data, error } = await client().rpc('record_security_event', { p_event_type: eventType, p_tenant: tenantId || null, p_severity: severity, p_metadata: metadata }); if (error) throw new Error(error.message); return data; }
