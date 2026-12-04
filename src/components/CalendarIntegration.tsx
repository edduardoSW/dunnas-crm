import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { supabase } from '../services/supabase';
import { useCRM } from '../hooks/useCRM';
import { Button } from './ui/button';
import { today, day } from '../lib/utils';
import { suggestSlots, type Busy } from '../lib/scheduling';
import { whatsappLink } from '../lib/rules';

const CALENDAR_CONNECT_PENDING = 'dunnas-calendar-connect-pending';

export async function calendarCall(body: Record<string, unknown>) {
  if (!supabase) throw new Error('Configure o Supabase.');
  const { data, error } = await supabase.functions.invoke('google-calendar', { body });
  if (error || data?.error) throw new Error(data?.error || 'Falha na integração Google Calendar.');
  return data;
}

export function CalendarIntegration() {
  const { demo, refresh } = useCRM();
  const [state, setState] = useState<{ configured?: boolean; connected?: boolean; last_sync?: string; last_error?: string; calendar_id?: string }>({});
  const [calendars, setCalendars] = useState<{ id: string; name: string }[]>([]), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const status = async () => { if (demo) { setState({ configured: true, connected: false }); return; } try { setState(await calendarCall({ action: 'status' })); setError(''); } catch (e) { setError((e as Error).message); } };
  useEffect(() => {
    void status();
    if (!demo && localStorage.getItem(CALENDAR_CONNECT_PENDING) === '1') {
      localStorage.removeItem(CALENDAR_CONNECT_PENDING);
      void act('connect');
    }
  }, [demo]);
  const act = async (action: string, extra: Record<string, unknown> = {}) => { setBusy(true); try {
    if (action === 'connect' && demo) {
      if (!supabase) throw new Error('Supabase não configurado.');
      localStorage.setItem(CALENDAR_CONNECT_PENDING, '1');
      const { error: authError } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin, scopes: 'https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/calendar.calendarlist.readonly https://www.googleapis.com/auth/calendar.freebusy', queryParams: { access_type: 'offline', prompt: 'consent' } } });
      if (authError) { localStorage.removeItem(CALENDAR_CONNECT_PENDING); throw authError; } return;
    }
    const result = await calendarCall({ action, ...extra }); if (result.url) window.location.assign(result.url); if (result.calendars) setCalendars(result.calendars); if (result.problems?.length) toast.error(result.problems.join('\n')); if (action === 'sync') { toast.success(`${result.processed} compromissos processados.`); await refresh(); } await status();
  } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); } };
  return <section className="panel integration-panel"><div className="panel-heading"><h2>Google Calendar</h2><span>{demo ? 'Pronto para conectar uma conta real' : state.connected ? 'Conectado' : state.configured ? 'Não conectado' : 'Configuração pendente'}</span></div><p>Conta individual. Sincronizamos os compromissos do CRM; eventos pessoais contribuem apenas com intervalos ocupados.</p>{demo && <p className="notice">A demonstração usa agenda interna fictícia. Para acessar uma agenda real, entre com sua conta Google; dados pessoais não são exibidos no CRM.</p>}{error && <p role="alert">{error}</p>}{state.last_sync && <p>Última sincronização: {day(state.last_sync)} · Agenda: {state.calendar_id}</p>}{state.last_error && <p className="notice" role="alert">{state.last_error}</p>}<div className="toolbar-actions"><Button disabled={busy} variant="outline" onClick={status}>Atualizar estado</Button>{state.connected ? <><Button disabled={busy} onClick={() => act('sync')}>Sincronizar agora</Button><Button disabled={busy} variant="outline" onClick={() => act('calendars')}>Escolher agenda</Button><Button disabled={busy} variant="ghost" onClick={() => act('disconnect')}>Desconectar</Button></> : <Button disabled={busy || !state.configured} onClick={() => act('connect')}>Conectar minha conta</Button>}</div>{calendars.length > 0 && <label className="field"><span>Agenda com acesso de escrita</span><select value={state.calendar_id || ''} onChange={(e) => act('select', { calendar_id: e.target.value })}><option value="">Selecione</option>{calendars.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}</section>;
}

export function VisitSuggestions({ customerId }: { customerId?: string }) {
  const { db, profile, demo, save, refresh } = useCRM();
  const [customer, setCustomer] = useState(customerId || ''), [owner, setOwner] = useState(profile?.id || ''), [date, setDate] = useState(today()), [slots, setSlots] = useState<Busy[]>([]), [checked, setChecked] = useState(false), [busy, setBusy] = useState(false), [confirmed, setConfirmed] = useState(false), [message, setMessage] = useState('');
  async function suggest() { setBusy(true); setSlots([]); setConfirmed(false); try { let google: Busy[] = [], verified = false; if (!demo) { const end = new Date(`${date}T00:00:00-03:00`); end.setDate(end.getDate() + 30); try { google = (await calendarCall({ action: 'busy', owner_id: owner, start: new Date(`${date}T00:00:00-03:00`).toISOString(), end: end.toISOString() })).busy; verified = true; } catch (e) { toast.info(`${(e as Error).message} Sugestões consideram somente a agenda interna.`); } } const options = suggestSlots(db, owner, date, google); setChecked(verified); setSlots(options); if (!options.length) toast.info('Nenhum horário disponível nas regras cadastradas.'); setMessage(`Olá, ${db.customers.find((c) => c.id === customer)?.name?.split(' ')[0] || ''}! Temos estas opções para sua visita:\n${options.map((s, i) => `${i + 1}. ${new Date(s.start).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })}`).join('\n')}\nQual delas funciona melhor para você?`); } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); } }
  async function book(slot: Busy) { setBusy(true); try { const appointment = { name: 'Visita técnica', customer_id: customer, responsible_id: owner, type: 'Visita técnica', start_at: slot.start, end_at: slot.end, status: 'Agendado', confirmation: 'Confirmado' }; if (demo) await save('appointments', appointment); else { await calendarCall({ action: 'book', appointment, check_google: checked }); await refresh(); } setSlots([]); toast.success('Visita confirmada na agenda.'); } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); } }
  return <section className="panel integration-panel"><h2>Sugerir horários</h2><p>Disponibilidade conforme regras da equipe, bloqueios e compromissos. Fuso: America/Sao_Paulo.</p><div className="form-grid"><label className="field"><span>Cliente</span><select disabled={!!customerId} value={customer} onChange={(e) => { setCustomer(e.target.value); setSlots([]); }}><option value="">Selecione</option>{db.customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label className="field"><span>Colaborador</span><select value={owner} onChange={(e) => { setOwner(e.target.value); setSlots([]); }}>{db.profiles.filter((p) => p.active).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label><label className="field"><span>A partir de</span><input type="date" value={date} onChange={(e) => { setDate(e.target.value); setSlots([]); }} /></label></div><Button disabled={busy || !customer || !owner} onClick={suggest}>Buscar disponibilidade</Button>{slots.length > 0 && <><p className="notice">{checked ? 'Disponibilidade Google verificada.' : 'Google não verificado: confirme também a agenda externa.'} Os horários serão verificados novamente ao confirmar.</p><label className="field"><span>Mensagem para revisão</span><textarea rows={5} value={message} onChange={(e) => setMessage(e.target.value)} /></label><Button disabled={demo} variant="outline" onClick={() => { try { window.open(whatsappLink(db.customers.find((c) => c.id === customer)?.phone || '', message), '_blank', 'noopener,noreferrer'); } catch (e) { toast.error((e as Error).message); } }}>Abrir opções no WhatsApp</Button><label className="check-field"><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} /> O cliente confirmou uma opção; selecionar o horário abaixo.</label><div className="toolbar-actions">{slots.map((slot) => <Button key={slot.start} disabled={!confirmed || busy} onClick={() => book(slot)}>Confirmar {new Date(slot.start).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })}</Button>)}</div></>}</section>;
}
