import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { useCRM } from '../hooks/useCRM';
import { supabase } from '../services/supabase';
import { invokeDemoAI } from '../services/ai';
import { money } from '../lib/utils';
import { Button } from './ui/button';

export function AcquisitionIntelligence() {
  const { db, demo } = useCRM();
  const [from, setFrom] = useState(new Date(Date.now() - 90 * 86400000).toISOString().slice(0, 10)), [to, setTo] = useState(new Date().toISOString().slice(0, 10)), [analysis, setAnalysis] = useState(''), [busy, setBusy] = useState(false);
  const metrics = useMemo(() => {
    const rows = Array.from(new Set(db.customers.map((c) => c.source || 'Não identificada'))).map((channel) => {
      const customers = db.customers.filter((c) => (c.source || 'Não identificada') === channel && String(c.created_at).slice(0, 10) >= from && String(c.created_at).slice(0, 10) <= to);
      const ids = new Set(customers.map((c) => c.id)), deals = db.deals.filter((d) => ids.has(d.customer_id)), won = deals.filter((d) => db.pipeline_stages.find((s) => s.id === d.stage_id)?.kind === 'won');
      return { channel, leads: customers.length, qualified: deals.length, contracts: won.length, revenue: won.reduce((sum, d) => sum + Number(d.value || 0), 0), investment: db.campaigns.filter((c) => c.channel === channel).reduce((sum, c) => sum + Number(c.investment || 0), 0) };
    }).sort((a, b) => b.leads - a.leads);
    return rows.map((row) => ({ ...row, conversion: row.leads ? Number(((row.contracts / row.leads) * 100).toFixed(1)) : 0, cac: row.contracts ? Number((row.investment / row.contracts).toFixed(2)) : 0, roas: row.investment ? Number((row.revenue / row.investment).toFixed(2)) : 0 }));
  }, [db, from, to]);
  async function generate() { setBusy(true); try { const result = demo ? await invokeDemoAI({ action: 'insights', metrics: { period: { from, to }, channels: metrics } }) : (await supabase!.functions.invoke('commercial-insights', { body: { period_from: from, period_to: to } })).data; if (result?.error) throw new Error(result.error); setAnalysis(result.content || 'A análise não retornou conteúdo.'); } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); } }
  return <section className="panel campaign-metrics"><div className="panel-heading"><div><h2>Inteligência de aquisição</h2><p>Indicadores calculados no CRM; a IA interpreta somente o consolidado.</p></div><Button disabled={busy || !metrics.length} onClick={generate}>{busy ? 'Analisando…' : 'Gerar análise estratégica com IA'}</Button></div><div className="form-grid"><label className="field"><span>De</span><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label><label className="field"><span>Até</span><input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label></div><div className="table-scroll"><table><thead><tr>{['Canal','Leads','Qualificados','Contratos','Conversão','Receita','CAC','ROAS'].map((label) => <th key={label}>{label}</th>)}</tr></thead><tbody>{metrics.map((row) => <tr key={row.channel}><td>{row.channel}</td><td>{row.leads}</td><td>{row.qualified}</td><td>{row.contracts}</td><td>{row.conversion}%</td><td>{money(row.revenue)}</td><td>{row.cac ? money(row.cac) : '—'}</td><td>{row.roas ? `${row.roas}×` : '—'}</td></tr>)}</tbody></table></div>{analysis && <div className="notice"><strong>Análise estratégica {demo && '(demonstração)'}</strong><pre style={{ whiteSpace: 'pre-wrap', font: 'inherit', margin: '8px 0 0' }}>{analysis}</pre></div>}</section>;
}
