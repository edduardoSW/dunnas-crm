import { useMemo, useState } from 'react';
import { RefreshCw, Instagram, Globe2, TrendingUp, Users, ReceiptText, BadgeDollarSign } from 'lucide-react';
import { toast } from 'sonner';
import { useCRM } from '../hooks/useCRM';
import { supabase } from '../services/supabase';
import { money } from '../lib/utils';
import { Button } from './ui/button';

type Source = { uri?: string; title?: string };
type Analysis = { summary?: string; recommendations?: string[]; bottlenecks?: string[]; next_steps?: string[] };
type Tab = 'overview' | 'instagram' | 'site' | 'conversion';
const instagramUrl = 'https://www.instagram.com/dunnasplanejados/';
const officialSiteUrl = 'https://dunnasplanejados.com.br/';

export function AcquisitionIntelligence() {
  const { db, demo } = useCRM();
  const [tab, setTab] = useState<Tab>('overview');
  const [from, setFrom] = useState(new Date(Date.now() - 90 * 86400000).toISOString().slice(0, 10));
  const [to, setTo] = useState(new Date().toISOString().slice(0, 10));
  const [siteUrl, setSiteUrl] = useState(officialSiteUrl);
  const [analysis, setAnalysis] = useState('');
  const [sources, setSources] = useState<Source[]>([]);
  const [updatedAt, setUpdatedAt] = useState('');
  const [busy, setBusy] = useState(false);
  const metrics = useMemo(() => {
    if (demo) return [];
    return Array.from(new Set(db.customers.map((c) => c.source || 'Nao identificada'))).map((channel) => {
      const customers = db.customers.filter((c) => (c.source || 'Nao identificada') === channel && String(c.created_at).slice(0, 10) >= from && String(c.created_at).slice(0, 10) <= to);
      const ids = new Set(customers.map((c) => c.id));
      const deals = db.deals.filter((d) => ids.has(d.customer_id));
      const won = deals.filter((d) => db.pipeline_stages.find((s) => s.id === d.stage_id)?.kind === 'won');
      const revenue = won.reduce((sum, d) => sum + Number(d.value || 0), 0);
      const investment = db.campaigns.filter((c) => c.channel === channel).reduce((sum, c) => sum + Number(c.investment || 0), 0);
      return { channel, leads: customers.length, qualified: deals.length, contracts: won.length, revenue, investment, conversion: customers.length ? Number(((won.length / customers.length) * 100).toFixed(1)) : 0, cac: won.length ? Number((investment / won.length).toFixed(2)) : 0, roas: investment ? Number((revenue / investment).toFixed(2)) : 0 };
    }).sort((a, b) => b.leads - a.leads);
  }, [db, from, to, demo]);
  const totals = useMemo(() => ({ leads: metrics.reduce((s, row) => s + row.leads, 0), contracts: metrics.reduce((s, row) => s + row.contracts, 0), revenue: metrics.reduce((s, row) => s + row.revenue, 0), conversion: metrics.length ? Math.max(...metrics.map((row) => row.conversion)) : 0 }), [metrics]);
  const best = metrics[0];

  async function generate() {
    if (demo) { toast.info('Indicadores reais ficam disponíveis após autenticar uma conta da Dunnas.'); return; }
    setBusy(true);
    try {
      const result = (await supabase!.functions.invoke('commercial-insights', { body: { period_from: from, period_to: to, digital_urls: [instagramUrl, siteUrl.trim() || officialSiteUrl] } })).data;
      if (result?.error) throw new Error(result.error);
      setAnalysis(result.content || 'Nenhuma análise retornada.');
      setSources(Array.isArray(result?.sources) ? result.sources : []);
      setUpdatedAt(new Date().toLocaleString('pt-BR'));
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  }
  let parsed: Analysis | null = null;
  try { const value = JSON.parse(analysis); if (value && typeof value === 'object') parsed = value; } catch { /* resposta textual */ }
  const groups: Array<[string, string[] | undefined]> = [['Recomendacoes', parsed?.recommendations], ['Gargalos', parsed?.bottlenecks], ['Proximos passos', parsed?.next_steps]];
  const unavailable = <div className="intelligence-empty"><strong>Indisponivel para consulta publica</strong><span>Dados verificaveis aparecem somente apos uma consulta real, com fontes e data.</span></div>;

  return <section className="panel acquisition-intelligence">
    <div className="intelligence-heading"><div><span className="eyebrow">INTELIGENCIA COMERCIAL</span><h2>Presenca digital e conversao</h2><p>Pesquisas sob demanda, com Google Search Grounding e URL Context. Nenhuma consulta ocorre ao recarregar a pagina.</p></div><Button variant="outline" disabled={busy || demo} onClick={generate}><RefreshCw size={16} className={busy ? 'spin' : ''} />{busy ? 'Atualizando...' : 'Atualizar dados'}</Button></div>
    <div className="intelligence-tabs" role="tablist">{([['overview', 'Visao geral'], ['instagram', 'Instagram'], ['site', 'Site institucional'], ['conversion', 'Conversoes e estrategia']] as [Tab, string][]).map(([id, label]) => <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'active' : ''} onClick={() => setTab(id)}>{label}</button>)}</div>
    {demo && <p className="notice intelligence-demo-note">Demonstracao: metricas comerciais e pesquisas externas reais estao indisponiveis para evitar conclusoes com dados ficticios. Conecte uma conta autorizada para consultar a Dunnas.</p>}
    {!demo && <div className="intelligence-period"><label className="field"><span>Periodo inicial</span><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label><label className="field"><span>Periodo final</span><input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label><label className="field"><span>URL institucional</span><input type="url" value={siteUrl} onChange={(e) => setSiteUrl(e.target.value)} /></label></div>}
    {tab === 'overview' && <>{demo ? unavailable : <><div className="intelligence-cards"><article><Users size={17} /><small>Leads no periodo</small><strong>{totals.leads}</strong></article><article><TrendingUp size={17} /><small>Maior conversao</small><strong>{totals.conversion}%</strong><span>{best?.channel || 'Sem dados'}</span></article><article><ReceiptText size={17} /><small>Contratos fechados</small><strong>{totals.contracts}</strong></article><article><BadgeDollarSign size={17} /><small>Receita atribuida</small><strong>{money(totals.revenue)}</strong></article></div><p className="metric-note">O canal com maior conversao, volume e receita e calculado somente sobre os registros reais autorizados.</p></>}</>}
    {tab === 'instagram' && <div className="intelligence-source-panel"><div className="source-panel-title"><Instagram size={20} /><div><h3>Instagram oficial</h3><p>{instagramUrl}</p></div></div>{demo ? unavailable : <><p>A consulta busca apenas informacoes publicamente verificaveis. Numeros indisponiveis sao sinalizados, nunca estimados.</p>{parsed && <p>{parsed.summary}</p>}</>}</div>}
    {tab === 'site' && <div className="intelligence-source-panel"><div className="source-panel-title"><Globe2 size={20} /><div><h3>Site institucional</h3><p>{siteUrl || officialSiteUrl}</p></div></div>{demo ? unavailable : <><p>A analise cobre estrutura, SEO observavel, chamadas para acao, WhatsApp e jornada de captacao, sempre com a data da consulta.</p>{sources.length > 0 && <SourceList sources={sources} />}</>}</div>}
    {tab === 'conversion' && <>{demo ? unavailable : <><div className="table-scroll"><table><thead><tr>{['Canal', 'Leads', 'Qualificados', 'Contratos', 'Conversao', 'Receita', 'CAC', 'ROAS'].map((label) => <th key={label}>{label}</th>)}</tr></thead><tbody>{metrics.map((row) => <tr key={row.channel}><td>{row.channel}</td><td>{row.leads}</td><td>{row.qualified}</td><td>{row.contracts}</td><td>{row.conversion}%</td><td>{money(row.revenue)}</td><td>{row.cac ? money(row.cac) : '-'}</td><td>{row.roas ? `${row.roas}x` : '-'}</td></tr>)}</tbody></table></div>{analysis && <div className="notice intelligence-analysis"><strong>Recomendacoes para a Dunnas</strong>{parsed ? <div className="analysis-readable"><p>{parsed.summary}</p>{groups.map(([title, items]) => items?.length ? <div key={title}><strong>{title}</strong><ul>{items.map((item) => <li key={item}>{item}</li>)}</ul></div> : null)}</div> : <p className="analysis-readable">{analysis}</p>}<SourceList sources={sources} /></div>}</>}</>}
    <div className="intelligence-footer">{updatedAt ? `Ultima pesquisa: ${updatedAt}` : 'Nenhuma pesquisa realizada nesta sessao.'}{sources.length > 0 && ` · ${sources.length} fonte(s) verificavel(is)`}</div>
  </section>;
}

function SourceList({ sources }: { sources: Source[] }) {
  if (!sources.length) return <p className="metric-note">Fonte: indisponivel para consulta publica nesta resposta.</p>;
  return <div className="intelligence-sources"><strong>Fontes e data da consulta</strong>{sources.map((source, index) => source.uri ? <a key={`${source.uri}-${index}`} href={source.uri} target="_blank" rel="noreferrer">{source.title || source.uri}</a> : null)}</div>;
}
