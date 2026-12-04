import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { entities } from '../lib/entities';
import { useCRM } from '../hooks/useCRM';
import { dateTime, today } from '../lib/utils';
import type { RecordRow } from '../types';
import { Button } from './ui/button';
import { Dialog } from './ui/dialog';
import { calendarCall, ensureCalendarSession } from '../services/calendar';
export function EntityForm({
  table,
  initial = {},
  onClose,
  onSaved,
}: {
  table: string;
  initial?: Partial<RecordRow>;
  onClose: () => void;
  onSaved?: (r: RecordRow) => void;
}) {
  const { db, profile, save, demo } = useCRM(),
    entity = entities[table];
  const [values, setValues] = useState<Record<string, any>>(() => {
    const v: Record<string, any> = { responsible_id: profile?.id };
    for (const f of entity.fields) {
      if (f.options) v[f.key] = ['status','unit','confirmation','kind'].includes(f.key) ? f.options[0] : '';
      if (f.type === 'checkbox') v[f.key] = false;
    }
    if (table === 'customers') v.first_contact = today();
    if (table === 'customers' || table === 'leads') v.source = 'Não identificada';
    if (table === 'follow_ups') v.priority = 'Normal';
    if (table === 'deals')
      v.stage_id = db.pipeline_stages.slice().sort((a, b) => a.position - b.position)[0]?.id;
    if (table === 'follow_ups') v.due_date = today();
    Object.assign(v, initial);
    for (const f of entity.fields)
      if (f.type === 'datetime-local' && v[f.key])
        v[f.key] = new Date(new Date(v[f.key]).getTime() - 3 * 3600000).toISOString().slice(0, 16);
    return v;
  });
  useEffect(() => {
    if (table !== 'appointments' || values.guest_emails || !values.customer_id) return;
    const email = db.customers.find((customer) => customer.id === values.customer_id)?.email;
    if (email) setValues((current) => ({ ...current, guest_emails: email }));
  }, [table, values.customer_id, values.guest_emails, db.customers]);
  const [busy, setBusy] = useState(false),
    [additional, setAdditional] = useState(false),
    [error, setError] = useState(''),
    [calendarInfo, setCalendarInfo] = useState<{ connected?: boolean; google_email?: string; google_name?: string; calendar_id?: string }>({}),
    [createdMeet, setCreatedMeet] = useState('');
  useEffect(() => { if (table !== 'appointments') return; void (async () => { try { if (demo) await ensureCalendarSession(); setCalendarInfo(await calendarCall({ action: 'status' })); } catch { setCalendarInfo({}); } })(); }, [table, demo]);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const row: Partial<RecordRow> = initial.id ? { id: initial.id } : {};
      for (const f of entity.fields) {
        const v = values[f.key];
        row[f.key] =
          f.type === 'checkbox'
            ? !!v
            : v === '' || v == null
              ? null
              : (table === 'settings' && f.key === 'value' && values.name !== 'brand_logo_url') || f.type === 'number'
                ? Number(v)
                : f.type === 'datetime-local'
                  ? dateTime(v)
                  : v;
      }
      if (table === 'appointments') {
        const existingEventId = String((initial as RecordRow & { google_event_id?: string }).google_event_id || '');
        const event = { id: String(row.id || crypto.randomUUID()), summary: String(row.name || ''), description: String(row.notes || ''), location: String(row.address || ''), start_at: row.start_at, end_at: row.end_at, guest_emails: String(row.guest_emails || ''), guests_confirmed: Boolean(row.guests_confirmed), use_meet: row.type === 'Reunião online pelo Google Meet' };
        if (initial.id) {
          const result = await save(table, row);
          if (existingEventId || initial.id) await calendarCall({ action: 'event_update', event: { ...event, id: existingEventId || initial.id, appointment_id: initial.id } });
          onSaved?.(result); if (createdMeet) return; onClose(); return;
        }
        if (row.customer_id && row.responsible_id) {
          const result = await save(table, { ...row, id: event.id });
          const synced = await calendarCall({ action: 'event_create', event: { ...event, appointment_id: result.id } });
          await save(table, { id: result.id, google_event_id: synced.event?.id, google_meet_url: synced.google_meet_url, guest_statuses: JSON.stringify(synced.event?.attendees || []) });
          onSaved?.(result); if (synced.google_meet_url) { setCreatedMeet(synced.google_meet_url); toast.success('Evento criado com Google Meet real.'); } else onClose(); return;
        }
        const synced = await calendarCall({ action: 'event_create', event });
        toast.success(synced.google_meet_url ? 'Evento criado com Google Meet real.' : 'Evento criado na agenda Google.');
        onSaved?.({ ...row, id: event.id, google_event_id: synced.event?.id, google_meet_url: synced.google_meet_url } as RecordRow); if (synced.google_meet_url) { setCreatedMeet(synced.google_meet_url); toast.success('Evento criado com Google Meet real.'); } else onClose(); return;
      }
      const result = await save(table, row);
      onSaved?.(result);
      onClose();
    } catch (e) {
      const m = e instanceof Error ? e.message : String(e);
      setError(m);
      toast.error(m);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && !busy && onClose()}
      title={`${initial.id ? 'Editar' : 'Novo'} ${entity.singular}`}
      description={entity.description}
    >
      <form onSubmit={submit}>
        <div className="form-grid">
          {table === 'appointments' && <p className="notice full">{calendarInfo.connected ? `Conta Google: ${calendarInfo.google_email || calendarInfo.google_name || 'conectada'} · Agenda: ${calendarInfo.calendar_id || 'principal'}` : 'Conecte uma conta Google para registrar este compromisso na agenda real.'}</p>}
          {entity.fields.map((f) => {
            if (f.readonly) return null;
            if (table === 'customers' && !additional && !['name','phone','environment_status','architectural_status','visit_availability'].includes(f.key)) return null;
            let options = f.ref ? db[f.ref] || [] : [];
            if (f.ref === 'projects' && values.customer_id)
              options = options.filter((r) => r.customer_id === values.customer_id);
            if (f.ref === 'properties' && values.customer_id)
              options = options.filter((r) => r.customer_id === values.customer_id);
            if (f.ref === 'project_rooms' && values.project_id)
              options = options.filter((r) => r.project_id === values.project_id);
            if (f.ref === 'profiles') options = options.filter((r) => r.active && (profile?.role === 'admin' || r.id === profile?.id));
            return (
              <label className={f.type === 'textarea' ? 'field full' : 'field'} key={f.key}>
                <span>
                  {table === 'settings' && f.key === 'value' && values.name !== 'brand_logo_url' ? 'Prazo (dias)' : f.label}
                  {f.required && <span className="required"> *</span>}
                </span>
                {f.type === 'select' ? (
                  <select
                    value={values[f.key] ?? ''}
                    required={f.required}
                    onChange={(e) =>
                      setValues((v) => ({
                        ...v,
                        [f.key]: e.target.value,
                        ...(f.key === 'customer_id' ? { project_id: '', property_id: '' } : {}),
                        ...(f.key === 'project_id' ? { room_id: '' } : {}),
                      }))
                    }
                  >
                    <option value="">Selecione</option>
                    {((f.key === 'source' || f.key === 'channel') && db.lead_sources.length
                      ? db.lead_sources.map((r) => r.name!)
                      : f.key === 'loss_reason' && db.loss_reasons.length
                        ? db.loss_reasons.map((r) => r.name!)
                        : f.options
                    )?.map((o) => (
                      <option key={o}>{o}</option>
                    ))}
                    {options.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.name || o.id}
                      </option>
                    ))}
                  </select>
                ) : f.type === 'textarea' ? (
                  <textarea
                    rows={4}
                    required={f.required}
                    readOnly={f.readonly}
                    value={values[f.key] ?? ''}
                    onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
                  />
                ) : f.type === 'checkbox' ? (
                  <input
                    type="checkbox"
                    checked={!!values[f.key]}
                    onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.checked }))}
                  />
                ) : (
                  <input
                    type={table === 'settings' && f.key === 'value' && values.name !== 'brand_logo_url' ? 'number' : (f.type || 'text')}
                    required={f.required}
                    min={table === 'settings' && f.key === 'value' ? 0 : f.type === 'number' ? 0 : undefined}
                    step={table === 'settings' && f.key === 'value' ? 1 : f.type === 'number' ? 'any' : undefined}
                    readOnly={f.readonly}
                    value={values[f.key] ?? ''}
                    onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
                  />
                )}
              </label>
            );
          })}
        </div>
        {table === 'customers' && <div style={{marginTop:20}}><Button type="button" variant="outline" aria-expanded={additional} onClick={()=>setAdditional(!additional)}>{additional?'Recolher informações complementares':'Informações complementares (opcional)'}</Button>{values.architectural_status==='Já tenho'&&<p className="muted small-text" style={{marginTop:12}}>Após salvar, abra o cliente e vincule um projeto para adicionar plantas, imagens e documentos na aba Plantas e documentos.</p>}{values.architectural_status==='Tenho que desenvolver'&&<p className="muted small-text" style={{marginTop:12}}>A necessidade de desenvolver o projeto ficará registrada no perfil comercial.</p>}</div>}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {createdMeet && <div className="notice full"><strong>Google Meet criado:</strong> <a href={createdMeet} target="_blank" rel="noreferrer">Entrar na reunião</a><Button type="button" variant="outline" onClick={() => navigator.clipboard.writeText(createdMeet).then(() => toast.success('Link copiado.'))}>Copiar link</Button></div>}
        <div className="dialog-footer">
          <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
            Cancelar
          </Button>
          <Button type="submit" disabled={busy}>
            {busy && <Loader2 className="spin" size={16} />}Salvar {entity.singular}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
