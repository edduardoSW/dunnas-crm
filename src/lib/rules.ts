import type { Database, RecordRow, Filters } from '../types';
import { entities } from './entities';
export const normalizePhone = (s: string) => {
  const p = s.replace(/\D/g, '');
  return p.length === 10 || p.length === 11 ? `55${p}` : p;
};
export function whatsappLink(phone: string, message: string) {
  const p = normalizePhone(phone);
  if (!/^\d{12,15}$/.test(p)) throw new Error('Informe um telefone válido com DDD.');
  return `https://wa.me/${p}?text=${encodeURIComponent(message)}`;
}
export function validateRecord(table: string, row: Partial<RecordRow>, db: Database) {
  for (const f of entities[table]?.fields || []) {
    const v = row[f.key];
    if (f.required && (v === undefined || v === null || String(v).trim() === ''))
      throw new Error(`Preencha ${f.label}.`);
    if (
      f.type === 'number' &&
      v != null &&
      v !== '' &&
      (!Number.isFinite(Number(v)) || Number(v) < 0)
    )
      throw new Error(`${f.label} precisa ser um número positivo.`);
    if (f.type === 'url' && v && !/^https:\/\//.test(String(v)))
      throw new Error('Use um link HTTPS.');
  }
  if (table === 'customers') {
    const phone = normalizePhone(String(row.phone || ''));
    if (!/^\d{12,15}$/.test(phone)) throw new Error('Informe um telefone válido com DDD.');
    if (
      db.customers.some(
        (c) =>
          c.id !== row.id &&
          (normalizePhone(c.phone) === phone ||
            (row.email && c.email?.toLowerCase() === String(row.email).toLowerCase())),
      )
    )
      throw new Error('Já existe um cliente com este telefone ou e-mail.');
  }
  if (
    table === 'deals' &&
    db.pipeline_stages.find((s) => s.id === row.stage_id)?.kind === 'lost' &&
    !row.loss_reason
  )
    throw new Error('Informe o motivo da perda.');
  if (table === 'quotes' && row.status === 'Recusado' && !row.loss_reason)
    throw new Error('Informe o motivo da recusa.');
  if (table === 'appointments' && row.status !== 'Cancelado') {
    const a = Date.parse(String(row.start_at)),
      b = Date.parse(String(row.end_at));
    if (!Number.isFinite(a) || !Number.isFinite(b) || b <= a)
      throw new Error('O término precisa ser posterior ao início.');
    if (
      db.appointments.some(
        (e) =>
          e.id !== row.id &&
          e.status !== 'Cancelado' &&
          e.responsible_id === row.responsible_id &&
          Date.parse(e.start_at) < b &&
          Date.parse(e.end_at) > a,
      )
    )
      throw new Error('Este responsável já possui um compromisso neste horário.');
  }
  if (
    row.customer_id &&
    row.project_id &&
    db.projects.find((p) => p.id === row.project_id)?.customer_id !== row.customer_id
  )
    throw new Error('O projeto deve pertencer ao cliente selecionado.');
  if (
    row.room_id &&
    row.project_id &&
    db.project_rooms.find((p) => p.id === row.room_id)?.project_id !== row.project_id
  )
    throw new Error('O ambiente deve pertencer ao projeto.');
  if (
    table === 'customers' &&
    row.investment_max &&
    Number(row.investment_max) < Number(row.investment_min || 0)
  )
    throw new Error('O investimento máximo deve ser maior que o mínimo.');
}
export function filteredCustomers(db: Database, f: Filters) {
  return db.customers.filter(
    (c) =>
      (!f.source || c.source === f.source) &&
      (!f.campaign || c.campaign_id === f.campaign) &&
      (!f.responsible || c.responsible_id === f.responsible) &&
      (!f.room || String(c.interests).includes(f.room)),
  );
}
export function metrics(db: Database, f: Filters) {
  const cs = filteredCustomers(db, f),
    ids = new Set(cs.map((c) => c.id));
  const inRange = (v: string) =>
    v && (!f.from || v.slice(0, 10) >= f.from) && (!f.to || v.slice(0, 10) <= f.to);
  const deals = db.deals.filter(
    (d) => ids.has(d.customer_id) && (!f.status || d.stage_id === f.status),
  );
  const won = deals.filter(
    (d) =>
      db.pipeline_stages.find((s) => s.id === d.stage_id)?.kind === 'won' &&
      inRange(d.closed_at || d.updated_at || d.created_at),
  );
  const lost = deals.filter(
    (d) =>
      db.pipeline_stages.find((s) => s.id === d.stage_id)?.kind === 'lost' &&
      inRange(d.closed_at || d.updated_at || d.created_at),
  );
  const open = deals.filter(
    (d) => db.pipeline_stages.find((s) => s.id === d.stage_id)?.kind === 'open',
  );
  const revenue = won.reduce((s, d) => s + Number(d.value), 0),
    leadRows = db.leads.filter((l) => ids.has(l.customer_id) && inRange(l.created_at));
  return {
    customers: cs,
    won,
    lost,
    open,
    revenue,
    leads: leadRows.length,
    newCustomers: cs.filter((c) => inRange(c.created_at)).length,
    recurring: cs.filter(
      (c) =>
        db.deals.filter(
          (d) =>
            d.customer_id === c.id &&
            db.pipeline_stages.find((s) => s.id === d.stage_id)?.kind === 'won',
        ).length > 1,
    ).length,
    conversion: won.length + lost.length ? (won.length / (won.length + lost.length)) * 100 : null,
    ticket: won.length ? revenue / won.length : null,
    pipeline: open.reduce((s, d) => s + Number(d.value), 0),
    quotes: db.quotes.filter((q) => ids.has(q.customer_id) && inRange(q.created_at)),
    projects: db.projects.filter((p) => ids.has(p.customer_id) && inRange(p.created_at)),
    closingDays: won.length
      ? won.reduce(
          (s, d) =>
            s +
            Math.max(
              0,
              (Date.parse(d.closed_at || d.updated_at) - Date.parse(d.created_at)) / 86400000,
            ),
          0,
        ) / won.length
      : null,
  };
}
export function csv(rows: Record<string, unknown>[]) {
  const keys = Object.keys(rows[0] || {});
  const esc = (v: unknown) =>
    `"${String(v ?? '')
      .replace(/^[=+@\-\t\r]/, "'$&")
      .replaceAll('"', '""')}"`;
  return (
    '\uFEFF' +
    [keys.map(esc).join(';'), ...rows.map((r) => keys.map((k) => esc(r[k])).join(';'))].join('\r\n')
  );
}
export function validateUpload(file: { size: number; name: string; type: string }) {
  if (file.size > 20 * 1024 * 1024) throw new Error('Limite de 20 MB por arquivo.');
  if (!/\.(pdf|png|jpe?g|webp|dwg|dxf|skp|zip)$/i.test(file.name))
    throw new Error('Formato permitido: PDF, PNG, JPG, WebP, DWG, DXF, SKP ou ZIP.');
}
