import {
  ResponsiveContainer,
  AreaChart,
  Area,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
} from 'recharts';
import { useCRM } from '../hooks/useCRM';
import { metrics } from '../lib/rules';
import { money, today } from '../lib/utils';
import type { Filters } from '../types';
import { Empty } from './EntityTable';
export function ReportInsights({ filters }: { filters: Filters }) {
  const { db } = useCRM(),
    m = metrics(db, filters),
    ids = new Set(m.customers.map((c) => c.id)),
    buyers = new Set(m.won.map((w) => w.customer_id));
  const months = Array.from({ length: 6 }, (_, i) => {
    const date = new Date(`${today().slice(0, 7)}-15T12:00:00`);
    date.setMonth(date.getMonth() - 5 + i);
    const key = date.toISOString().slice(0, 7);
    return {
      month: date.toLocaleDateString('pt-BR', { month: 'short' }),
      leads: db.leads.filter(
        (l) =>
          ids.has(l.customer_id) &&
          l.created_at.slice(0, 7) === key &&
          (!filters.from || l.created_at.slice(0, 10) >= filters.from) &&
          (!filters.to || l.created_at.slice(0, 10) <= filters.to),
      ).length,
    };
  });
  const intervals = m.won.flatMap((w) => {
    const q = db.quotes
      .filter(
        (q) =>
          q.project_id === w.project_id &&
          q.customer_id === w.customer_id &&
          q.sent_at &&
          q.sent_at <= w.closed_at,
      )
      .sort((a, b) => a.sent_at.localeCompare(b.sent_at))[0];
    return q ? [(Date.parse(w.closed_at) - Date.parse(q.sent_at)) / 86400000] : [];
  });
  const ranges = [
    ['Até R$ 20 mil', 0, 20000],
    ['R$ 20 a 50 mil', 20000, 50000],
    ['R$ 50 a 100 mil', 50000, 100000],
    ['Acima de R$ 100 mil', 100000, Infinity],
  ] as const;
  const roomGroups = db.project_rooms
    .filter((r) => db.projects.some((p) => p.id === r.project_id && ids.has(p.customer_id)))
    .reduce(
      (acc, r) => {
        const category = r.category || 'Outros';
        if (!acc[category]) acc[category] = { sum: 0, count: 0 };
        if (r.estimated_value != null) {
          acc[category].sum += Number(r.estimated_value);
          acc[category].count++;
        }
        return acc;
      },
      {} as Record<string, { sum: number; count: number }>,
    );
  const projects = m.projects
    .map((p) => {
      const deals = db.deals.filter((d) => d.project_id === p.id);
      const closed = deals.filter(
        (d) => db.pipeline_stages.find((s) => s.id === d.stage_id)?.kind !== 'open',
      );
      const won = closed.filter(
        (d) => db.pipeline_stages.find((s) => s.id === d.stage_id)?.kind === 'won',
      );
      return {
        name: p.name,
        total: closed.length,
        conversion: closed.length ? (won.length / closed.length) * 100 : null,
      };
    })
    .filter((p) => p.total)
    .sort((a, b) => (b.conversion || 0) - (a.conversion || 0))
    .slice(0, 8);
  return (
    <>
      <div className="dashboard-main">
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>Evolução de leads recebidos</h2>
              <p>Contatos confirmados nos últimos 6 meses</p>
            </div>
          </div>
          {months.some((m) => m.leads) ? (
            <ResponsiveContainer width="100%" height={235}>
              <AreaChart data={months} margin={{ top: 10, right: 25, left: 0, bottom: 10 }}>
                <CartesianGrid strokeDasharray="3 5" vertical={false} stroke="#e8ede0" />
                <XAxis dataKey="month" tickLine={false} axisLine={false} />
                <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={45} />
                <Tooltip />
                <Area
                  name="Leads"
                  dataKey="leads"
                  type="monotone"
                  stroke="#a28e6d"
                  fill="#f1ece1"
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <Empty
              title="Ainda sem dados de evolução"
              text="Os leads cadastrados formarão esta série mensal."
            />
          )}
        </section>
        <section className="panel">
          <div className="panel-heading">
            <h2>Da proposta ao fechamento</h2>
          </div>
          <div className="breakdown">
            <div>
              <span>Tempo médio entre envio e venda</span>
              <strong>
                {intervals.length
                  ? `${(intervals.reduce((a, b) => a + b, 0) / intervals.length).toFixed(1)} dias`
                  : '—'}
              </strong>
            </div>
            <div>
              <span>Negociações com datas válidas</span>
              <strong>{intervals.length}</strong>
            </div>
            <div>
              <span>Clientes novos no período</span>
              <strong>{m.newCustomers}</strong>
            </div>
            <div>
              <span>Clientes com mais de uma compra</span>
              <strong>{m.recurring}</strong>
            </div>
          </div>
          <p className="metric-note">
            Usa o primeiro orçamento enviado do projeto antes do fechamento. Registros sem as duas
            datas não entram na média.
          </p>
        </section>
      </div>
      <div className="report-grid">
        <section className="panel">
          <div className="panel-heading">
            <h2>Valor médio estimado por ambiente</h2>
          </div>
          {Object.keys(roomGroups).length ? (
            <div className="breakdown">
              {Object.entries(roomGroups).map(([name, v]) => (
                <div key={name}>
                  <span>{name}</span>
                  <strong>{v.count ? money(v.sum / v.count) : '—'}</strong>
                </div>
              ))}
            </div>
          ) : (
            <Empty
              title="Dados insuficientes"
              text="Preencha os valores nas fichas dos ambientes."
            />
          )}
        </section>
        <section className="panel">
          <div className="panel-heading">
            <h2>Investimento declarado pelos compradores</h2>
          </div>
          <div className="breakdown">
            {ranges.map(([name, min, max]) => (
              <div key={name}>
                <span>{name}</span>
                <strong>
                  {
                    m.customers.filter(
                      (c) =>
                        buyers.has(c.id) &&
                        c.investment_max != null &&
                        Number(c.investment_max) > min &&
                        Number(c.investment_max) <= max,
                    ).length
                  }
                </strong>
              </div>
            ))}
            <div>
              <span>Não informado</span>
              <strong>
                {m.customers.filter((c) => buyers.has(c.id) && !c.investment_max).length}
              </strong>
            </div>
          </div>
        </section>
        <section className="panel full">
          <div className="panel-heading">
            <div>
              <h2>Conversão por projeto</h2>
              <p>Negociações ganhas sobre encerradas; a quantidade de casos acompanha a taxa.</p>
            </div>
          </div>
          {projects.length ? (
            <div className="breakdown">
              {projects.map((p, i) => (
                <div key={`${p.name}-${i}`}>
                  <span>{p.name}</span>
                  <strong>
                    {p.conversion?.toFixed(0)}% · {p.total} encerradas
                  </strong>
                </div>
              ))}
            </div>
          ) : (
            <Empty
              title="Ainda sem negociações encerradas"
              text="Vincule as negociações aos projetos para comparar os resultados."
            />
          )}
        </section>
      </div>
    </>
  );
}
