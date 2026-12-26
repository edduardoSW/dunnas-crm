import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import type { Database, Profile, RecordRow } from '../types';
import { entities, tables } from '../lib/entities';
import { validateRecord, normalizePhone } from '../lib/rules';
import { demoProfile, loadDemo, demoSeed, selectedDemoProfile, DEMO_PROFILE_KEY } from '../services/demo';
import { fetchDatabase, removeRecord, saveRecord } from '../services/repository';
import { supabase, demoAllowed } from '../services/supabase';
import { calendarCall } from '../services/calendar';
import { isPlatformAdminUser, listTenantMemberships, preferredTenantId, selectTenant, type Tenant, type TenantMembership } from '../services/tenancy';
import { applyTenantTheme, clearTenantTheme, loadTenantExperience, type TenantExperience } from '../services/tenantExperience';
const empty = () => Object.fromEntries(tables.map((t) => [t, []])) as Database;
function demoScope(db: Database, profile: Profile | null) {
  if (!profile || profile.role === 'admin') return db;
  const own = (table: string, predicate: (row: RecordRow) => boolean) => (db[table] || []).filter(predicate);
  const customers = own('customers', (row) => row.responsible_id === profile.id);
  const customerIds = new Set(customers.map((row) => row.id));
  const deals = own('deals', (row) => row.responsible_id === profile.id || customerIds.has(row.customer_id));
  const dealIds = new Set(deals.map((row) => row.id));
  const projects = own('projects', (row) => row.responsible_id === profile.id || customerIds.has(row.customer_id));
  const projectIds = new Set(projects.map((row) => row.id));
  const quotes = own('quotes', (row) => customerIds.has(row.customer_id) || projectIds.has(row.project_id));
  const quoteIds = new Set(quotes.map((row) => row.id));
  const conversations = own('conversations', (row) => row.assigned_to === profile.id || customerIds.has(row.customer_id));
  const conversationIds = new Set(conversations.map((row) => row.id));
  const scoped = { ...db };
  scoped.customers = customers;
  scoped.properties = own('properties', (row) => customerIds.has(row.customer_id));
  scoped.leads = own('leads', (row) => customerIds.has(row.customer_id));
  scoped.deals = deals;
  scoped.projects = projects;
  scoped.project_rooms = own('project_rooms', (row) => projectIds.has(row.project_id));
  scoped.room_measurements = own('room_measurements', (row) => projectIds.has(row.project_id) || row.responsible_id === profile.id);
  scoped.project_references = own('project_references', (row) => projectIds.has(row.project_id));
  scoped.quotes = quotes;
  scoped.quote_items = own('quote_items', (row) => quoteIds.has(row.quote_id));
  scoped.appointments = own('appointments', (row) => row.responsible_id === profile.id);
  scoped.follow_ups = own('follow_ups', (row) => row.responsible_id === profile.id);
  scoped.customer_notes = own('customer_notes', (row) => customerIds.has(row.customer_id));
  scoped.conversations = conversations;
  scoped.messages = own('messages', (row) => conversationIds.has(row.conversation_id));
  scoped.project_documents = own('project_documents', (row) => projectIds.has(row.project_id));
  const documentIds = new Set(scoped.project_documents.map((row) => row.id));
  scoped.document_versions = own('document_versions', (row) => documentIds.has(row.document_id));
  scoped.quote_versions = own('quote_versions', (row) => quoteIds.has(row.quote_id));
  scoped.deal_stage_history = own('deal_stage_history', (row) => dealIds.has(row.deal_id));
  scoped.notifications = own('notifications', (row) => row.user_id === profile.id);
  scoped.ai_usage = own('ai_usage', (row) => row.user_id === profile.id);
  scoped.ai_generations = own('ai_generations', (row) => row.user_id === profile.id || customerIds.has(row.customer_id));
  scoped.activity_logs = own('activity_logs', (row) => row.actor_id === profile.id);
  for (const table of tables.filter((table) => entities[table]?.admin && !['profiles', 'pipeline_stages', 'lead_sources', 'loss_reasons'].includes(table))) scoped[table] = [];
  return scoped;
}
type CRM = {
  db: Database;
  profile: Profile | null;
  demo: boolean;
  loading: boolean;
  error: string;
  refresh: () => Promise<void>;
  save: (table: string, row: Partial<RecordRow>) => Promise<RecordRow>;
  remove: (table: string, id: string) => Promise<void>;
  startDemo: () => void;
  resetDemo: () => void;
  switchDemoProfile: (id: string) => void;
  signOut: () => Promise<void>;
  tenant: Tenant | null;
  memberships: TenantMembership[];
  switchTenant: (tenantId: string) => Promise<void>;
  platformAdmin: boolean;
  tenantExperience: TenantExperience | null;
  setDb: React.Dispatch<React.SetStateAction<Database>>;
};
const Context = createContext<CRM>(null!);
export const useCRM = () => useContext(Context);
export function CRMProvider({ children }: { children: ReactNode }) {
  const [db, setDb] = useState<Database>(empty),
    [profile, setProfile] = useState<Profile | null>(null),
    [tenant, setTenant] = useState<Tenant | null>(null),
    [memberships, setMemberships] = useState<TenantMembership[]>([]),
    [platformAdmin, setPlatformAdmin] = useState(false),
    [tenantExperience, setTenantExperience] = useState<TenantExperience | null>(null),
    [demo, setDemo] = useState(false),
    [loading, setLoading] = useState(!!supabase),
    [error, setError] = useState('');
  const visibleDb = useMemo(() => demoScope(db, demo ? profile : null), [db, demo, profile]);
  async function refresh() {
    if (demo) { setDb(loadDemo()); toast.success('Demonstração atualizada.'); return; }
    try {
      setError('');
      setLoading(true);
      if (!supabase) return;
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        setPlatformAdmin(false);
        setTenantExperience(null); clearTenantTheme();
        setProfile(null);
        setTenant(null);
        setMemberships([]);
        setDb(empty());
        return;
      }
      const isPlatform = await isPlatformAdminUser(user.id);
      setPlatformAdmin(isPlatform);
      if (isPlatform) {
        setTenantExperience(null); clearTenantTheme();
        setProfile(null);
        setTenant(null);
        setMemberships([]);
        setDb(empty());
        return;
      }
      // Valide o perfil antes de selecionar o tenant. Isso evita que uma conta
      // ainda inativa receba o erro genérico "Tenant não autorizado".
      const { data: bootProfile, error: bootProfileError } = await supabase
        .from('profiles')
        .select('active')
        .eq('id', user.id)
        .single();
      if (bootProfileError) throw bootProfileError;
      if (!bootProfile.active) throw new Error('Seu acesso aguarda ativação por um administrador.');
      const available = await listTenantMemberships();
      if (!available.length) throw new Error('Sua conta ainda não está vinculada a uma empresa ativa.');
      const activeTenantId = preferredTenantId(available);
      const activeTenant = await selectTenant(activeTenantId);
      const experience = await loadTenantExperience();
      setTenantExperience(experience);
      applyTenantTheme(experience?.published);
      setMemberships(available);
      setTenant(activeTenant);
      const { data, error: err } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .single();
      if (err) {
        setProfile(null);
        setDb(empty());
        throw err;
      }
      if (!data.active) {
        setProfile(null);
        setDb(empty());
        throw new Error('Seu acesso aguarda ativação por um administrador.');
      }
      const membership = available.find((item) => item.tenant_id === activeTenant.id);
      setProfile({ ...data, role: membership?.role === 'tenant_admin' ? 'admin' : 'attendant', tenant_role: membership?.role });
      const rules = await supabase.rpc('refresh_follow_ups');
      if (rules.error) throw rules.error;
      setDb(await fetchDatabase(data.role === 'admin'));
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      setError(message.includes('Tenant não autorizado') || message.includes('Tenant nÃ£o autorizado')
        ? 'Não foi possível selecionar uma empresa ativa. Confirme se seu usuário está ativo e possui vínculo ativo com uma empresa.'
        : message);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    let active = true;
    async function boot() {
      if (demoAllowed && supabase) {
        const { data: { user } } = await supabase.auth.getUser();
        if (user) { if (!user.is_anonymous) { setDemo(false); await refresh(); return; } }
      }
      if (!active) return;
      if (demoAllowed) {
        const fresh = loadDemo(); setDb(fresh); setProfile(selectedDemoProfile(fresh.profiles as unknown as Profile[])); setDemo(true); setLoading(false); return;
      }
      await refresh();
    }
    void boot();
    if (!supabase) return () => { active = false; };
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event !== 'SIGNED_OUT' && session?.user?.is_anonymous) return;
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'TOKEN_REFRESHED') setTimeout(() => { if (event === 'SIGNED_IN') setDemo(false); void refresh(); }, 0);
    });
    return () => { active = false; subscription.unsubscribe(); };
  }, []);
  useEffect(() => {
    if (demo) {
      try {
        localStorage.setItem('dunnas-demo-v2', JSON.stringify(db));
      } catch {
        toast.error('Não foi possível salvar a demonstração neste navegador.');
      }
    }
  }, [db, demo]);
  useEffect(()=>{if(demo||!profile||!supabase)return;let working=false;const sync=async()=>{if(working||document.visibilityState==='hidden')return;working=true;try{const status=await supabase!.functions.invoke('google-calendar',{body:{action:'status'}});if(status.data?.connected)await supabase!.functions.invoke('google-calendar',{body:{action:'sync'}});}finally{working=false;}};const timer=setInterval(()=>void sync(),60000);return()=>clearInterval(timer);},[demo,profile?.id]);
  async function save(table: string, input: Partial<RecordRow>) {
    const old = db[table].find((r) => r.id === input.id);
    const row = { ...old, ...input };
    const oldCalendarEvent = (old as (RecordRow & { google_event_id?: string }) | undefined)?.google_event_id;
    if (demo && table === 'appointments' && oldCalendarEvent && (old?.start_at !== row.start_at || old?.end_at !== row.end_at)) {
      await calendarCall({ action: 'demo_update', id: oldCalendarEvent, start_at: row.start_at, end_at: row.end_at });
    }
    if (table === 'customers') {
      row.phone = normalizePhone(row.phone);
      if (row.whatsapp) row.whatsapp = normalizePhone(row.whatsapp);
    }
    validateRecord(table, row, db);
    if (!demo) {
      const saved = await saveRecord(table, row);
      await refresh();
      toast.success('Informações salvas.');
      return saved;
    }
    const saved = {
      ...row,
      id: row.id || crypto.randomUUID(),
      created_at: row.created_at || new Date().toISOString(),
      updated_at: new Date().toISOString(),
    } as RecordRow;
    setDb((prev) => {
      const next = {
        ...prev,
        [table]: old
          ? prev[table].map((r) => (r.id === saved.id ? saved : r))
          : [saved, ...prev[table]],
      };
      const log = {
        id: crypto.randomUUID(),
        created_at: new Date().toISOString(),
        name: `${old ? 'Atualizado' : 'Criado'}: ${saved.name || table}`,
        entity_table: table,
        entity_id: saved.id,
        actor_id: profile?.id,
      };
      next.activity_logs = [log, ...prev.activity_logs];
      if (table === 'deals' && old?.stage_id !== saved.stage_id)
        next.deal_stage_history = [
          {
            id: crypto.randomUUID(),
            created_at: log.created_at,
            deal_id: saved.id,
            from_stage: old?.stage_id,
            to_stage: saved.stage_id,
            actor_id: profile?.id,
          },
          ...prev.deal_stage_history,
        ];
      if (table === 'quotes')
        next.quote_versions = [
          {
            id: crypto.randomUUID(),
            created_at: log.created_at,
            quote_id: saved.id,
            version: prev.quote_versions.filter((v) => v.quote_id === saved.id).length + 1,
            total: saved.total,
            status: saved.status,
            snapshot: saved,
          },
          ...prev.quote_versions,
        ];
      return next;
    });
    toast.success('Salvo na demonstração.');
    return saved;
  }
  async function remove(table: string, id: string) {
    const existing = db[table].find((r) => r.id === id) as (RecordRow & { google_event_id?: string }) | undefined;
    if (demo && table === 'appointments' && existing?.google_event_id) await calendarCall({ action: 'demo_cancel', id: existing.google_event_id });
    if (!demo) {
      await removeRecord(table, id);
      await refresh();
    } else {
      if (
        Object.entries(db).some(
          ([t, rows]) =>
            t !== table &&
            rows.some((r) => Object.entries(r).some(([k, v]) => k.endsWith('_id') && v === id)),
        )
      )
        throw new Error(
          'Este registro possui vínculos. Remova ou desvincule os registros relacionados primeiro.',
        );
      setDb((prev) => ({ ...prev, [table]: prev[table].filter((r) => r.id !== id) }));
    }
    toast.success('Registro excluído.');
  }
  async function signOut() {
    if (!demo) {
      void supabase?.rpc('record_security_event', { p_event_type: 'auth.logout_requested', p_tenant: tenant?.id || null, p_severity: 'info', p_metadata: {} });
      await supabase?.auth.signOut();
    }
    setPlatformAdmin(false);
    setTenantExperience(null); clearTenantTheme();
    setDemo(false);
    setProfile(null);
    setTenant(null);
    setMemberships([]);
    setDb(empty());
  }
  async function switchTenant(tenantId: string) {
    if (demo || tenantId === tenant?.id) return;
    await selectTenant(tenantId);
    await refresh();
  }
  function switchDemoProfile(id: string) {
    if (!demo) return;
    const next = db.profiles.find((candidate) => candidate.id === id);
    if (!next) return;
    try { localStorage.setItem(DEMO_PROFILE_KEY, next.id); } catch { /* storage unavailable */ }
    setProfile(next as unknown as Profile);
  }
  return (
    <Context.Provider
      value={{
        db: visibleDb,
        profile,
        demo,
        loading,
        error,
        refresh,
        save,
        remove,
        setDb,
        startDemo: () => {
          const fresh = loadDemo();
          setDb(fresh);
          setProfile(selectedDemoProfile(fresh.profiles as unknown as Profile[]));
          setDemo(true);
          setLoading(false);
          setError('');
        },
        resetDemo: () => {
          const fresh = demoSeed();
          try { localStorage.setItem('dunnas-demo-version', '3'); localStorage.setItem(DEMO_PROFILE_KEY, demoProfile.id); } catch { /* storage unavailable */ }
          setDb(fresh);
          setProfile(demoProfile);
          setDemo(true);
          setLoading(false);
          setError('');
          toast.success('Dados demonstrativos restaurados.');
        },
        switchDemoProfile,
        signOut,
        tenant,
        memberships,
        switchTenant,
        platformAdmin,
        tenantExperience,
      }}
    >
      {children}
    </Context.Provider>
  );
}
