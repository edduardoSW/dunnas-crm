import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import type { Database, Profile, RecordRow } from '../types';
import { tables } from '../lib/entities';
import { validateRecord, normalizePhone } from '../lib/rules';
import { demoProfile, loadDemo, demoSeed, selectedDemoProfile, DEMO_PROFILE_KEY } from '../services/demo';
import { fetchDatabase, removeRecord, saveRecord } from '../services/repository';
import { supabase, demoAllowed } from '../services/supabase';
const empty = () => Object.fromEntries(tables.map((t) => [t, []])) as Database;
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
  setDb: React.Dispatch<React.SetStateAction<Database>>;
};
const Context = createContext<CRM>(null!);
export const useCRM = () => useContext(Context);
export function CRMProvider({ children }: { children: ReactNode }) {
  const [db, setDb] = useState<Database>(empty),
    [profile, setProfile] = useState<Profile | null>(null),
    [demo, setDemo] = useState(false),
    [loading, setLoading] = useState(!!supabase),
    [error, setError] = useState('');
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
        setProfile(null);
        setDb(empty());
        return;
      }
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
      setProfile(data);
      const rules = await supabase.rpc('refresh_follow_ups');
      if (rules.error) throw rules.error;
      setDb(await fetchDatabase(data.role === 'admin'));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    let active = true;
    async function boot() {
      if (demoAllowed && supabase) {
        const { data: { user } } = await supabase.auth.getUser();
        if (user) { setDemo(false); await refresh(); return; }
      }
      if (!active) return;
      if (demoAllowed) {
        const fresh = loadDemo(); setDb(fresh); setProfile(selectedDemoProfile(fresh.profiles as unknown as Profile[])); setDemo(true); setLoading(false); return;
      }
      await refresh();
    }
    void boot();
    if (!supabase) return () => { active = false; };
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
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
    if (!demo) await supabase?.auth.signOut();
    setDemo(false);
    setProfile(null);
    setDb(empty());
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
        db,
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
      }}
    >
      {children}
    </Context.Provider>
  );
}
