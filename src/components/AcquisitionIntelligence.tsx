import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { useCRM } from '../hooks/useCRM';
import { supabase } from '../services/supabase';
import { invokeDemoAI } from '../services/ai';
import { money } from '../lib/utils';
import { Button } from './ui/button';

type Source = { uri?: string; title?: string };
type Analysis = { summary?: string; recommendations?: string[]; bottlenecks?: string[]; next_steps?: string[] };

export function AcquisitionIntelligence() {
  const { db, demo } = useCRM();
  const [from, setFrom] = useState(new Date(Date.now() - 90 * 86400000).toISOString().slice(0, 10));
  const [to, setTo] = useState(new Date().toISOString().slice(0, 10));
  const [siteUrl, setSiteUrl] = useState('');
  const [analysis, setAnalysis] = useState('');
  const [sources, setSources] = useState<Source[]>([]);
  const [busy, setBusy] = useState(false);
  const metrics = useMemo(() => Array.from(new Set(db.customers.map((c) => c.source || 'Nao identificada'))).map((channel) => {
    const customers = db.customers.filter((c) => (c.source || 'Nao identificada') === channel && String(c.created_at).slice(0, 10) >= from && String(c.created_at).slice(0, 10) <= to);
    const ids = new Set(customers.map((c) => c.id));
    const deals = db.deals.filter((d) => ids.has(d.customer_id));
    const won = deals.filter((d) => db.pipeline_stages.find((s) => s.id === d.stage_id)?.kind === 'won');
    const revenue = won.reduce((sum, d) => sum + Number(d.value || 0), 0);
    const investment = db.campaigns.filter((c) => c.channel === channel).reduce((sum, c) => sum + Number(c.investment || 0), 0);
    return { channel, leads: customers.length, qualified: deals.length, contracts: won.length, revenue, investment, conversion: customers.length ? Number(((won.length / customers.length) * 100).toFixed(1)) : 0, cac: won.length ? Number((investment / won.length).toFixed(2)) : 0, roas: investment ? Number((revenue / investment).toFixed(2)) : 0 };
  }).sort((a, b) => b.leads - a.leads), [db, from, to]);

  async function generate() {
    setBusy(true);
    try {
      const urls = siteUrl.trim() ? [siteUrl.trim()] : [];
      const result = demo ? await invokeDemoAI({ action: 'insights', metrics: { period: { from, to }, channels: metrics } }) : (await supabase!.functions.invoke('commercial-insights', { body: { period_from: from, period_to: to, digital_urls: urls } })).data;
      if (result?.error) throw new Error(result.error);
      setAnalysis(result.content || 'A analise nao retornou conteudo.');
      setSources(Array.isArray(result?.sources) ? result.sources : []);
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  }

  let parsed: Analysis | null = null;
  try { const value = JSON.parse(analysis); if (value && typeof value === 'object') parsed = value; } catch { /* texto livre */ }
  const groups: Array<[string, string[] | undefined]> = [['Recomendacoes', parsed?.recommendations], ['Gargalos', parsed?.bottlenecks], ['Proximos passos', parsed?.next_steps]];

  return <section className="panel campaign-metrics">
    <div className="panel-heading"><div><h2>Inteligencia de aquisicao</h2><p>Indicadores calculados no CRM; a IA interpreta somente o consolidado.</p></div><Button disabled={busy || !metrics.length} onClick={generate}>{busy ? 'Analisando...' : 'Gerar analise estrategica com IA'}</Button></div>
    <div className="form-grid"><label className="field"><span>De</span><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label><label className="field"><span>Ate</span><input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label><label className="field"><span>URL publica opcional</span><input type="url" placeholder="https://..." value={siteUrl} onChange={(e) => setSiteUrl(e.target.value)} /></label></div>
    <div className="table-scroll"><table><thead><tr>{['Canal', 'Leads', 'Qualificados', 'Contratos', 'Conversao', 'Receita', 'CAC', 'ROAS'].map((label) => <th key={label}>{label}</th>)}</tr></thead><tbody>{metrics.map((row) => <tr key={row.channel}><td>{row.channel}</td><td>{row.leads}</td><td>{row.qualified}</td><td>{row.contracts}</td><td>{row.conversion}%</td><td>{money(row.revenue)}</td><td>{row.cac ? money(row.cac) : '-'}</td><td>{row.roas ? `${row.roas}x` : '-'}</td></tr>)}</tbody></table></div>
    {analysis && <div className="notice"><strong>Analise estrategica {demo && '(demonstracao)'}</strong>{parsed ? <div className="analysis-readable"><p>{parsed.summary}</p>{groups.map(([title, items]) => items?.length ? <div key={title}><strong>{title}</strong><ul>{items.map((item) => <li key={item}>{item}</li>)}</ul></div> : null)}</div> : <p className="analysis-readable">{analysis}</p>}{sources.length ? <small>Fontes consultadas: {sources.map((source, index) => source.uri ? <a key={source.uri} href={source.uri} target="_blank" rel="noreferrer">{source.title || `fonte ${index + 1}`}</a> : null)}</small> : null}</div>}
  </section>;
}
