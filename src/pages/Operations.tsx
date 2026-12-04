import {AIWorkbench} from '../components/AIWorkbench';
import { useState } from 'react';
import {
  Plus,
  LayoutGrid,
  List,
  Ruler,
  FolderOpen,
  Sparkles,
  Link as LinkIcon,
  RefreshCw,
  ShieldCheck,
  Settings2,
} from 'lucide-react';
import { toast } from 'sonner';
import { useCRM } from '../hooks/useCRM';
import { entities } from '../lib/entities';
import { day, money, today } from '../lib/utils';
import { Button } from '../components/ui/button';
import { EntityForm } from '../components/EntityForm';
import { EntityTable, Badge, Empty } from '../components/EntityTable';
import { Composer } from '../components/MessageComposer';
import { supabase } from '../services/supabase';
import { AcquisitionIntelligence } from '../components/AcquisitionIntelligence';
export function Projects({ onOpen }: { onOpen: (t: string, id: string) => void }) {
  const { db } = useCRM();
  const [view, setView] = useState('grid'),
    [creating, setCreating] = useState(false),
    [query, setQuery] = useState(''),
    [status, setStatus] = useState('');
  const rows = db.projects.filter(
    (p) =>
      (!status || p.status === status) &&
      `${p.name} ${db.customers.find((c) => c.id === p.customer_id)?.name}`
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  return (
    <>
      <PageHeading table="projects" />
      <div className="pipeline-toolbar">
        <input
          className="standalone-search"
          placeholder="Buscar projeto ou cliente..."
          aria-label="Buscar projeto"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="toolbar-actions">
          <select
            aria-label="Status do projeto"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="">Todos os status</option>
            {[...new Set(db.projects.map((p) => p.status))].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <div className="segmented">
            <button
              aria-label="Cards"
              className={view === 'grid' ? 'active' : ''}
              onClick={() => setView('grid')}
            >
              <LayoutGrid size={17} />
            </button>
            <button
              aria-label="Lista"
              className={view === 'list' ? 'active' : ''}
              onClick={() => setView('list')}
            >
              <List size={17} />
            </button>
          </div>
          <Button onClick={() => setCreating(true)}>
            <Plus size={16} />
            Novo projeto
          </Button>
        </div>
      </div>
      {view === 'list' ? (
        <EntityTable table="projects" rows={rows} onOpen={onOpen} />
      ) : rows.length ? (
        <div className="projects-grid">
          {rows.map((p, i) => (
            <button key={p.id} className="project-card" onClick={() => onOpen('projects', p.id)}>
              <div className={`project-art art-${i % 3}`}>
                <svg viewBox="0 0 400 150" aria-hidden="true">
                  <g fill="none" stroke="currentColor" strokeWidth="1.2">
                    <path d="M60 115V40L180 15 330 43V120L210 144Z M60 40L210 69 330 43 M210 69V144 M86 92V55L183 34 300 58V102L214 123Z M86 55L214 83 300 58 M214 83V123 M118 62V103 M152 70V112 M251 72V113 M275 66V107 M90 85L210 113 300 89" />
                    <path
                      opacity=".35"
                      d="M45 120L210 155 350 125 M45 120V35 M350 125V35 M40 30L180 0 350 35"
                    />
                  </g>
                </svg>
                <span>
                  <FolderOpen size={15} />
                  {db.project_rooms.filter((r) => r.project_id === p.id).length} ambientes
                </span>
              </div>
              <div className="project-card-body">
                <Badge>{p.status}</Badge>
                <h2>{p.name}</h2>
                <p>{db.customers.find((c) => c.id === p.customer_id)?.name}</p>
                <div className="project-specs">
                  <span>
                    <Ruler size={14} />
                    {p.area || '—'} m²
                  </span>
                  <strong>{money(p.estimated_value)}</strong>
                </div>
                <div className="project-due">
                  <span>Prazo previsto</span>
                  <span>{day(p.due_date)}</span>
                </div>
              </div>
            </button>
          ))}
        </div>
      ) : (
        <section className="panel">
          <Empty
            title="Todo grande ambiente começa com uma ideia"
            text="Cadastre um projeto e organize ambientes, plantas e orçamentos."
          />
        </section>
      )}
      {creating && <EntityForm table="projects" onClose={() => setCreating(false)} />}
    </>
  );
}
export function PageHeading({ table }: { table: string }) {
  const e = entities[table];
  return (
    <div className="page-heading">
      <div>
        <div className="eyebrow">DUNNAS · GESTÃO COMERCIAL</div>
        <h1>{e.title}</h1>
        <p>{e.description}</p>
      </div>
    </div>
  );
}
export function FollowUps({ onOpen }: { onOpen: (t: string, id: string) => void }) {
  const { db, demo, save, refresh } = useCRM();
  const [busy, setBusy] = useState(false);
  const pending = db.follow_ups.filter((f) => f.status !== 'Concluído');
  async function rules() {
    setBusy(true);
    try {
      if (demo) {
        const days = Number(db.settings.find((s) => s.name === 'follow_up_days')?.value || 5);
        for (const q of db.quotes.filter(
          (q) =>
            ['Enviado', 'Aguardando resposta'].includes(q.status) &&
            q.sent_at &&
            (Date.parse(today()) - Date.parse(q.sent_at)) / 86400000 >= days,
        )) {
          const key = `quote:${q.id}:${q.sent_at}`;
          if (!db.follow_ups.some((f) => f.rule_key === key))
            await save('follow_ups', {
              name: 'Retomar orçamento sem resposta',
              customer_id: q.customer_id,
              project_id: q.project_id,
              due_date: today(),
              status: 'Pendente',
              priority: 'Alta',
              responsible_id: db.customers.find((c) => c.id === q.customer_id)?.responsible_id,
              rule_key: key,
            });
        }
      } else {
        const { data, error } = await supabase!.rpc('refresh_follow_ups');
        if (error) throw error;
        await refresh();
        toast.success(`${data} lembretes criados.`);
      }
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <PageHeading table="follow_ups" />
      <div className="follow-summary">
        <div>
          <strong>{pending.length}</strong>
          <span>acompanhamentos pendentes</span>
        </div>
        <div>
          <strong>{pending.filter((f) => f.due_date < today()).length}</strong>
          <span>precisam de atenção hoje</span>
        </div>
        <Button variant="outline" disabled={busy} onClick={rules}>
          <RefreshCw size={16} className={busy ? 'spin' : ''} />
          Atualizar lembretes pelas regras
        </Button>
      </div>
      <EntityTable table="follow_ups" onOpen={onOpen} />
    </>
  );
}
export function Assistant({ onOpen }: { onOpen: (t: string, id: string) => void }) {
  const { db } = useCRM();
  const [tab, setTab] = useState('compose');
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">PRODUTIVIDADE COM INTELIGÊNCIA</div>
          <h1>Mais contexto. Conversas melhores.</h1>
          <p>Um assistente para organizar ideias e cuidar do próximo contato.</p>
        </div>
        <div className="assistant-emblem">
          <Sparkles size={25} />
        </div>
      </div>
      <div className="detail-tabs page-tabs">
        {[
          ['compose', 'Preparar mensagem'], ['workbench', 'Qualificação e insights'],
          ['templates', 'Modelos de mensagens'],
          ['history', 'Histórico de gerações'],
        ].map(([id, label]) => (
          <button className={tab === id ? 'active' : ''} key={id} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>
      {tab === 'workbench' ? (<AIWorkbench/>) : tab === 'compose' ? (
        <div className="assistant-layout">
          <Composer inline />
          <aside className="assistant-notes">
            <div className="panel">
              <ShieldCheck size={25} />
              <h3>Você conduz a conversa</h3>
              <p>
                Revise cada sugestão antes de utilizá-la. O assistente usa as informações comerciais
                registradas e não envia mensagens aos clientes.
              </p>
              <hr />
              <p>Preços, descontos, materiais e prazos precisam estar confirmados no CRM.</p>
            </div>
            <div className="panel">
              <h3>Contexto disponível</h3>
              <strong className="big-number">{db.customers.length}</strong>
              <p>clientes com informações para um atendimento mais próximo.</p>
            </div>
          </aside>
        </div>
      ) : tab === 'templates' ? (
        <EntityTable table="message_templates" onOpen={onOpen} />
      ) : (
        <EntityTable table="ai_generations" readOnly />
      )}
    </>
  );
}
export function Campaigns({ onOpen }: { onOpen: (t: string, id: string) => void }) {
  const { db } = useCRM();
  const [campaignId, setCampaignId] = useState(''),
    [url, setUrl] = useState('https://dunnasplanejados.com.br/'),
    [result, setResult] = useState('');
  function link() {
    try {
      const u = new URL(url);
      if (u.protocol !== 'https:') throw new Error('Use um endereço HTTPS.');
      const c = db.campaigns.find((c) => c.id === campaignId);
      if (!c) throw new Error('Selecione uma campanha.');
      for (const k of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'])
        if (c[k]) u.searchParams.set(k, c[k]);
      u.searchParams.set('campaign_id', c.id);
      setResult(u.toString());
    } catch (e) {
      toast.error((e as Error).message);
    }
  }
  return (
    <>
      <PageHeading table="campaigns" />
      <EntityTable table="campaigns" onOpen={onOpen} />
      <section className="panel campaign-metrics">
        <div className="panel-heading">
          <h2>Desempenho por campanha</h2>
        </div>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                {[
                  'Campanha',
                  'Cliques',
                  'Leads',
                  'Vendas',
                  'Receita',
                  'Conversão',
                  'CPL',
                  'CAC',
                  'ROAS',
                ].map((l) => (
                  <th key={l}>{l}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {db.campaigns.map((c) => {
                const customers = new Set(
                  db.customers.filter((x) => x.campaign_id === c.id).map((x) => x.id),
                );
                const leads = db.leads.filter((l) => l.campaign_id === c.id).length;
                const won = db.deals.filter(
                  (d) =>
                    customers.has(d.customer_id) &&
                    db.pipeline_stages.find((s) => s.id === d.stage_id)?.kind === 'won',
                );
                const revenue = won.reduce((s, w) => s + Number(w.value), 0);
                const buyers = new Set(won.map((w) => w.customer_id)).size;
                return (
                  <tr key={c.id}>
                    <td>{c.name}</td>
                    <td>{db.campaign_clicks.filter((x) => x.campaign_id === c.id).length}</td>
                    <td>{leads}</td>
                    <td>{won.length}</td>
                    <td>{money(revenue)}</td>
                    <td>{leads ? `${((buyers / leads) * 100).toFixed(1)}%` : '—'}</td>
                    <td>{leads ? money(c.investment / leads) : '—'}</td>
                    <td>{buyers ? money(c.investment / buyers) : '—'}</td>
                    <td>{c.investment ? `${(revenue / c.investment).toFixed(2)}×` : '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="metric-note">
          Atribuição registrada manualmente ou pelo formulário integrado. Cliques e leads são
          contados separadamente. “—” indica dados insuficientes.
        </p>
      </section>
      <AcquisitionIntelligence />
      <section className="panel link-builder">
        <div className="panel-heading">
          <div>
            <h2>Links de campanha</h2>
            <p>Parâmetros UTM para identificar a origem de novos contatos.</p>
          </div>
          <LinkIcon size={21} />
        </div>
        <div className="form-grid">
          <label className="field">
            <span>Campanha</span>
            <select value={campaignId} onChange={(e) => setCampaignId(e.target.value)}>
              <option value="">Selecione</option>
              {db.campaigns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Endereço de destino</span>
            <input type="url" value={url} onChange={(e) => setUrl(e.target.value)} />
          </label>
        </div>
        <Button variant="outline" onClick={link}>
          Gerar link
        </Button>
        {result && (
          <div className="generated-link">
            <input aria-label="Link gerado" readOnly value={result} />
            <Button
              onClick={() =>
                navigator.clipboard
                  .writeText(result)
                  .then(() => toast.success('Link copiado.'))
                  .catch(() => toast.error('Selecione e copie o link manualmente.'))
              }
            >
              Copiar
            </Button>
          </div>
        )}
        <p className="muted small-text">
          Os cliques só serão registrados após conectar o formulário e o evento de visita da landing
          page ao endpoint de integração.
        </p>
      </section>
    </>
  );
}
export function Settings({ onOpen }: { onOpen: (t: string, id: string) => void }) {
  const [tab, setTab] = useState('settings');
  return (
    <>
      <PageHeading table="settings" />
      <div className="settings-note panel">
        <Settings2 size={24} />
        <div>
          <h3>Uma operação do seu jeito</h3>
          <p>
            Defina os prazos em dias, personalize as etapas e mantenha os modelos atualizados. A
            logomarca pode ser configurada com uma URL HTTPS em brand_logo_url.
          </p>
        </div>
      </div>
      <div className="detail-tabs page-tabs">
        {[
          'settings',
          'pipeline_stages',
          'message_templates',
          'lead_sources',
          'loss_reasons',
          'ai_usage',
        ].map((t) => (
          <button className={t === tab ? 'active' : ''} key={t} onClick={() => setTab(t)}>
            {entities[t].title}
          </button>
        ))}
      </div>
      <EntityTable key={tab} table={tab} onOpen={onOpen} />
    </>
  );
}
