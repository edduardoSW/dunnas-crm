import { ReportInsights } from '../components/ReportInsights';
import { useMemo, useState } from 'react';
import {
  Users,
  BriefcaseBusiness,
  TrendingUp,
  Wallet,
  CalendarDays,
  SlidersHorizontal,
  Plus,
  Clock3,
  Check,
  Download,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  BarChart,
  Bar,
  Cell,
} from 'recharts';
import { useCRM } from '../hooks/useCRM';
import { metrics, csv } from '../lib/rules';
import { money, today, day, download, initials } from '../lib/utils';
import { rooms, sources } from '../lib/entities';
import type { Filters } from '../types';
import { Button } from '../components/ui/button';
import { Badge, Empty } from '../components/EntityTable';
import { EntityForm } from '../components/EntityForm';
export const defaultFilters = (): Filters => ({
  from: '',
  to: today(),
  source: '',
  campaign: '',
  responsible: '',
  status: '',
  room: '',
});
export function Dashboard({
  onOpen,
  navigate,
  report = false,
}: {
  onOpen: (t: string, id: string) => void;
  navigate: (p: string) => void;
  report?: boolean;
}) {
  const { db, profile } = useCRM();
  const [filters, setFilters] = useState(defaultFilters),
    [expanded, setExpanded] = useState(false),
    [newLead, setNewLead] = useState(false),
    [period, setPeriod] = useState('all');
  const m = useMemo(() => metrics(db, filters), [db, filters]);
  const date = today(),
    pending = db.follow_ups
      .filter((f) => f.status !== 'Concluído')
      .sort((a, b) => String(a.due_date).localeCompare(String(b.due_date))),
    appointments = db.appointments
      .filter((a) => a.start_at?.slice(0, 10) === date && a.status !== 'Cancelado')
      .sort((a, b) => a.start_at.localeCompare(b.start_at));
  const selected = new Set(m.customers.map((c) => c.id)),
    months = Array.from({ length: 6 }, (_, i) => {
      const d = new Date(`${date.slice(0, 7)}-15T12:00:00`);
      d.setMonth(d.getMonth() - 5 + i);
      const key = d.toISOString().slice(0, 7);
      return {
        month: d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', ''),
        vendas: m.won
          .filter((w) => (w.closed_at || w.updated_at || w.created_at).slice(0, 7) === key)
          .reduce((s, w) => s + Number(w.value), 0),
        leads: db.leads.filter(
          (l) =>
            selected.has(l.customer_id) &&
            l.created_at.slice(0, 7) === key &&
            (!filters.from || l.created_at.slice(0, 10) >= filters.from) &&
            l.created_at.slice(0, 10) <= filters.to,
        ).length,
      };
    });
  const interests = rooms
    .map((name) => ({
      name,
      value: m.customers.filter((c) => String(c.interests).includes(name)).length,
    }))
    .filter((r) => r.value)
    .sort((a, b) => b.value - a.value)
    .slice(0, 5);
  const prior = (() => {
    if (!filters.from || !filters.to) return null;
    const end = new Date(`${filters.from}T12:00:00Z`),
      duration = (Date.parse(filters.to) - Date.parse(filters.from)) / 86400000 + 1;
    end.setDate(end.getDate() - 1);
    const start = new Date(end);
    start.setDate(start.getDate() - duration + 1);
    return metrics(db, {
      ...filters,
      from: start.toISOString().slice(0, 10),
      to: end.toISOString().slice(0, 10),
    });
  })();
  function changePeriod(p: string) {
    setPeriod(p);
    const d = new Date(`${today()}T12:00:00`);
    if (p === 'month') d.setDate(1);
    if (p === '90') d.setDate(d.getDate() - 89);
    setFilters((f) => ({
      ...f,
      from: p === 'all' ? '' : d.toISOString().slice(0, 10),
      to: today(),
    }));
  }
  const stats = [
    {
      label: 'Leads recebidos',
      value: m.leads,
      icon: Users,
      note: `${m.newCustomers} novos clientes no período`,
      color: 'sage',
    },
    {
      label: 'Valor em negociação',
      value: money(m.pipeline),
      icon: BriefcaseBusiness,
      note: `${m.open.length} oportunidades em aberto`,
      color: 'sand',
    },
    {
      label: 'Vendas concluídas',
      value: money(m.revenue),
      icon: Wallet,
      note: `${m.won.length} ambientes de vida transformados`,
      color: 'sage',
    },
    {
      label: 'Taxa de conversão',
      value: m.conversion === null ? '—' : `${m.conversion.toFixed(1).replace('.', ',')}%`,
      icon: TrendingUp,
      note: 'Vendas ganhas / negociações encerradas',
      color: 'sand',
    },
  ];
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">
            {report ? 'INTELIGÊNCIA COMERCIAL' : 'SEU NEGÓCIO, EM PERSPECTIVA'}
          </div>
          <h1>
            {report ? 'Relatórios comerciais' : `Olá, ${profile?.name.split(' ')[0] || 'equipe'}.`}
          </h1>
          <p>
            {report
              ? 'Transforme os registros da operação em decisões mais claras.'
              : 'Um olhar para os resultados. Atenção ao que vem a seguir.'}
          </p>
        </div>
        <Button onClick={() => setNewLead(true)}>
          <Plus size={17} />
          Novo cliente
        </Button>
      </div>
      <div className="dashboard-filter">
        <div className="period-tabs">
          {[
            ['all', 'Todo o período'],
            ['month', 'Este mês'],
            ['90', 'Últimos 90 dias'],
          ].map(([v, l]) => (
            <button
              key={v}
              className={period === v ? 'active' : ''}
              onClick={() => changePeriod(v)}
            >
              {l}
            </button>
          ))}
        </div>
        <div className="toolbar-actions">
          <span className="date-label">
            <CalendarDays size={16} />
            {filters.from ? `${day(filters.from)} — ` : ''}
            {day(filters.to)}
          </span>
          <Button variant="outline" size="sm" onClick={() => setExpanded(!expanded)}>
            <SlidersHorizontal size={15} />
            Filtros
          </Button>
          {report && (
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                download(
                  'relatorio-dunnas.csv',
                  csv([
                    {
                      inicio: filters.from,
                      fim: filters.to,
                      leads: m.leads,
                      vendas: m.won.length,
                      receita: m.revenue,
                      conversao: m.conversion,
                      ticket_medio: m.ticket,
                      em_negociacao: m.pipeline,
                    },
                  ]),
                  'text/csv;charset=utf-8',
                )
              }
            >
              <Download size={15} />
              Exportar
            </Button>
          )}
        </div>
      </div>
      {expanded && (
        <div className="panel filter-grid">
          <label className="field">
            <span>De</span>
            <input
              type="date"
              value={filters.from}
              max={filters.to}
              onChange={(e) => {
                setPeriod('custom');
                setFilters({ ...filters, from: e.target.value });
              }}
            />
          </label>
          <label className="field">
            <span>Até</span>
            <input
              type="date"
              value={filters.to}
              min={filters.from}
              onChange={(e) => {
                setPeriod('custom');
                setFilters({ ...filters, to: e.target.value });
              }}
            />
          </label>
          {[
            { key: 'source', label: 'Origem', options: sources.map((s) => ({ id: s, name: s })) },
            { key: 'campaign', label: 'Campanha', options: db.campaigns },
            { key: 'responsible', label: 'Responsável', options: db.profiles },
            { key: 'status', label: 'Etapa comercial', options: db.pipeline_stages },
            { key: 'room', label: 'Ambiente', options: rooms.map((s) => ({ id: s, name: s })) },
          ].map((f) => (
            <label className="field" key={f.key}>
              <span>{f.label}</span>
              <select
                value={filters[f.key as keyof Filters]}
                onChange={(e) => setFilters({ ...filters, [f.key]: e.target.value })}
              >
                <option value="">Todos</option>
                {f.options.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
      )}
      <div className="stats-grid">
        {stats.map((s) => (
          <div className="stat-card" key={s.label}>
            <div className="stat-top">
              <span>{s.label}</span>
              <div className={`stat-icon ${s.color}`}>
                <s.icon size={19} />
              </div>
            </div>
            <strong>{s.value}</strong>
            <p>{s.note}</p>
          </div>
        ))}
      </div>
      <div className="dashboard-main">
        <section className="panel sales-chart">
          <div className="panel-heading">
            <div>
              <h2>Evolução das vendas</h2>
              <p>Receita de negociações concluídas nos últimos 6 meses</p>
            </div>
            <span className="chart-key">
              <i />
              Vendas
            </span>
          </div>
          <div className="chart-value">
            {money(m.revenue)}
            <span>no período selecionado</span>
            {prior && (
              <small>
                {prior.revenue
                  ? `${(((m.revenue - prior.revenue) / prior.revenue) * 100).toFixed(1)}% em relação ao período anterior`
                  : 'Período anterior sem vendas para comparação'}
              </small>
            )}
          </div>
          {m.won.length ? (
            <ResponsiveContainer width="100%" height={235}>
              <AreaChart data={months} margin={{ top: 10, right: 16, bottom: 0, left: 0 }}>
                <defs>
                  <linearGradient id="salesFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#8b9c76" stopOpacity={0.25} />
                    <stop offset="100%" stopColor="#8b9c76" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 5" vertical={false} stroke="#eceee8" />
                <XAxis
                  dataKey="month"
                  tickLine={false}
                  axisLine={false}
                  tick={{ fill: '#85867e', fontSize: 12 }}
                />
                <YAxis
                  tickFormatter={(v) => `${v / 1000} mil`}
                  tickLine={false}
                  axisLine={false}
                  tick={{ fill: '#85867e', fontSize: 12 }}
                  width={55}
                />
                <Tooltip
                  formatter={(v) => money(v)}
                  contentStyle={{ borderRadius: 12, border: '1px solid #e3e5dd' }}
                />
                <Area
                  name="Vendas"
                  type="monotone"
                  dataKey="vendas"
                  stroke="#748660"
                  strokeWidth={3}
                  fill="url(#salesFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <Empty
              title="As próximas conquistas começam aqui"
              text="Registre vendas concluídas para acompanhar a evolução da receita."
            />
          )}
        </section>
        <section className="panel pipeline-summary">
          <div className="panel-heading">
            <div>
              <h2>Visão do funil</h2>
              <p>Oportunidades por etapa</p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => navigate('deals')}>
              Ver funil
            </Button>
          </div>
          <div className="funnel-list">
            {db.pipeline_stages
              .filter((s) => s.kind === 'open')
              .sort((a, b) => a.position - b.position)
              .map((s, i) => {
                const count = m.open.filter((d) => d.stage_id === s.id).length;
                return (
                  <div key={s.id}>
                    <div>
                      <span>{s.name}</span>
                      <strong>{count}</strong>
                    </div>
                    <div className="funnel-track">
                      <div
                        style={{
                          width: `${(count / Math.max(1, m.open.length)) * 100}%`,
                          background: [
                            '#626d53',
                            '#7d896c',
                            '#98a58a',
                            '#b5bd9e',
                            '#c9bea5',
                            '#b5a17e',
                            '#8c7759',
                          ][i % 7],
                        }}
                      />
                    </div>
                  </div>
                );
              })}
          </div>
          <div className="panel-bottom">
            <span>Total em aberto</span>
            <strong>{money(m.pipeline)}</strong>
          </div>
        </section>
      </div>
      <div className="dashboard-bottom">
        <section className="panel">
          <div className="panel-heading">
            <div className="heading-with-icon">
              <Clock3 size={19} />
              <h2>Precisa da sua atenção</h2>
              <span className="count-badge">{pending.length}</span>
            </div>
            <Button variant="ghost" size="sm" onClick={() => navigate('follow_ups')}>
              Ver todos
            </Button>
          </div>
          {pending.length ? (
            <div className="task-list">
              {pending.slice(0, 4).map((f) => (
                <button className="task-row" key={f.id} onClick={() => onOpen('follow_ups', f.id)}>
                  <span className="task-check">
                    <Check size={12} />
                  </span>
                  <div>
                    <strong>{f.name}</strong>
                    <span>{db.customers.find((c) => c.id === f.customer_id)?.name}</span>
                  </div>
                  <Badge>
                    {f.due_date < date
                      ? 'Em atraso'
                      : f.due_date === date
                        ? 'Hoje'
                        : day(f.due_date)}
                  </Badge>
                </button>
              ))}
            </div>
          ) : (
            <Empty title="Tudo em dia" text="Seus acompanhamentos pendentes aparecerão aqui." />
          )}
        </section>
        <section className="panel">
          <div className="panel-heading">
            <div className="heading-with-icon">
              <CalendarDays size={19} />
              <h2>Agenda de hoje</h2>
            </div>
            <Button variant="ghost" size="sm" onClick={() => navigate('appointments')}>
              Ver agenda
            </Button>
          </div>
          {appointments.length ? (
            <div className="agenda-list">
              {appointments.slice(0, 3).map((a) => (
                <button key={a.id} onClick={() => onOpen('appointments', a.id)}>
                  <time>
                    {new Date(a.start_at).toLocaleTimeString('pt-BR', {
                      timeZone: 'America/Sao_Paulo',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </time>
                  <i />
                  <div>
                    <strong>{a.name}</strong>
                    <span>{db.customers.find((c) => c.id === a.customer_id)?.name}</span>
                  </div>
                  <span className="avatar small">
                    {initials(db.profiles.find((p) => p.id === a.responsible_id)?.name || 'D')}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <Empty
              title="Agenda livre por hoje"
              text="Crie um agendamento para organizar o próximo atendimento."
            />
          )}
        </section>
      </div>
      {report && (
        <>
          <div className="mini-stats">
            {[
              ['Ticket médio', m.ticket == null ? '—' : money(m.ticket)],
              ['Clientes recorrentes', m.recurring],
              [
                'Tempo médio de fechamento',
                m.closingDays == null ? '—' : `${m.closingDays.toFixed(0)} dias`,
              ],
              [
                'Projetos em elaboração',
                m.projects.filter((p) => p.status === 'Em elaboração').length,
              ],
              ['Orçamentos enviados', m.quotes.filter((q) => q.sent_at).length],
              ['Orçamentos aprovados', m.quotes.filter((q) => q.status === 'Aprovado').length],
              [
                'Orçamentos pendentes',
                m.quotes.filter((q) => !['Aprovado', 'Recusado', 'Expirado'].includes(q.status))
                  .length,
              ],
              ['Follow-ups pendentes', pending.length],
              ['Agendamentos de hoje', appointments.length],
              ['Novos clientes', m.newCustomers],
            ].map(([l, v]) => (
              <div className="panel" key={l}>
                <span>{l}</span>
                <strong>{v}</strong>
              </div>
            ))}
          </div>
          <div className="dashboard-main">
            <section className="panel">
              <div className="panel-heading">
                <h2>Ambientes mais procurados</h2>
              </div>
              {interests.length ? (
                <ResponsiveContainer width="100%" height={240}>
                  <BarChart data={interests} layout="vertical" margin={{ left: 40, right: 20 }}>
                    <XAxis type="number" allowDecimals={false} />
                    <YAxis dataKey="name" type="category" width={95} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Bar name="Clientes interessados" dataKey="value" radius={[0, 5, 5, 0]}>
                      {interests.map((r, i) => (
                        <Cell
                          key={r.name}
                          fill={['#778467', '#9ba58b', '#b9b8a2', '#b0a089', '#938572'][i]}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <Empty text="Cadastre os ambientes de interesse dos clientes." />
              )}
            </section>
            <section className="panel">
              <div className="panel-heading">
                <h2>Origem dos clientes</h2>
              </div>
              <div className="breakdown">
                {sources
                  .map((s) => ({
                    name: s,
                    count: m.customers.filter((c) => c.source === s).length,
                  }))
                  .filter((r) => r.count)
                  .map((r) => (
                    <div key={r.name}>
                      <span>{r.name}</span>
                      <strong>{r.count}</strong>
                    </div>
                  ))}
              </div>
            </section>
          </div>
          <CommercialBreakdown filters={filters} />
          <ReportInsights filters={filters} />
        </>
      )}
      {newLead && <EntityForm table="customers" onClose={() => setNewLead(false)} />}
    </>
  );
}
function CommercialBreakdown({ filters }: { filters: Filters }) {
  const { db } = useCRM();
  const m = metrics(db, filters),
    wonCustomers = new Set(m.won.map((d) => d.customer_id));
  const groups = [
    {
      title: 'Motivos de perda',
      rows: m.lost.map((d) => ({ label: d.loss_reason || 'Não informado', value: 1 })),
    },
    {
      title: 'Localidades dos compradores',
      rows: m.customers
        .filter((c) => wonCustomers.has(c.id))
        .map((c) => ({ label: c.city || 'Não informada', value: 1 })),
    },
    {
      title: 'Perfil de imóvel dos compradores',
      rows: db.properties
        .filter((p) => wonCustomers.has(p.customer_id))
        .map((p) => ({ label: p.type || 'Não informado', value: 1 })),
    },
    {
      title: 'Receita aprovada por ambiente',
      rows: db.project_rooms
        .filter((r) => m.projects.some((p) => p.id === r.project_id))
        .map((r) => ({ label: r.category || 'Outros', value: Number(r.approved_value) || 0 })),
      currency: true,
    },
  ];
  return (
    <div className="report-grid">
      {groups.map((g) => {
        const totals = g.rows.reduce(
          (a, r) => ({ ...a, [r.label]: (a[r.label] || 0) + r.value }),
          {} as Record<string, number>,
        );
        return (
          <section className="panel" key={g.title}>
            <div className="panel-heading">
              <h2>{g.title}</h2>
            </div>
            {Object.keys(totals).length ? (
              <div className="breakdown">
                {Object.entries(totals).map(([label, value]) => (
                  <div key={label}>
                    <span>{label}</span>
                    <strong>{g.currency ? money(value) : value}</strong>
                  </div>
                ))}
              </div>
            ) : (
              <Empty
                title="Dados insuficientes"
                text="Os registros relacionados serão analisados aqui."
              />
            )}
          </section>
        );
      })}
    </div>
  );
}
