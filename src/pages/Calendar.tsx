import {CalendarIntegration,VisitSuggestions} from '../components/CalendarIntegration';
import { useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, CalendarDays } from 'lucide-react';
import { useCRM } from '../hooks/useCRM';
import { today } from '../lib/utils';
import { Button } from '../components/ui/button';
import { EntityForm } from '../components/EntityForm';
import { EntityTable } from '../components/EntityTable';
export function Calendar({ onOpen }: { onOpen: (t: string, id: string) => void }) {
  const { db } = useCRM();
  const [date, setDate] = useState(today()),
    [view, setView] = useState('month'),
    [creating, setCreating] = useState(false);
  const base = new Date(`${date}T12:00:00`),
    monthStart = new Date(base.getFullYear(), base.getMonth(), 1, 12),
    start = new Date(view === 'month' ? monthStart : base);
  if (view !== 'day') start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  const count = view === 'month' ? 42 : view === 'week' ? 7 : 1,
    days = Array.from({ length: count }, (_, i) => {
      const d = new Date(start);
      d.setDate(d.getDate() + i);
      return d;
    }),
    key = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  function move(dir: number) {
    const d = new Date(base);
    if (view === 'month') d.setMonth(d.getMonth() + dir);
    else d.setDate(d.getDate() + dir * (view === 'week' ? 7 : 1));
    setDate(key(d));
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">PRODUTIVIDADE</div>
          <h1>Espaço na agenda. Atenção ao cliente.</h1>
          <p>Organize visitas, apresentações e os próximos encontros.</p>
        </div>
        <Button onClick={() => setCreating(true)}>
          <Plus size={17} />
          Novo agendamento
        </Button>
      </div>
      <CalendarIntegration/><VisitSuggestions/><section className="panel calendar-panel">
        <div className="calendar-toolbar">
          <div className="toolbar-actions">
            <CalendarDays size={20} />
            <h2>{base.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}</h2>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Período anterior"
              onClick={() => move(-1)}
            >
              <ChevronLeft size={17} />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Próximo período"
              onClick={() => move(1)}
            >
              <ChevronRight size={17} />
            </Button>
            <Button variant="outline" size="sm" onClick={() => setDate(today())}>
              Hoje
            </Button>
          </div>
          <div className="period-tabs">
            {[
              ['day', 'Dia'],
              ['week', 'Semana'],
              ['month', 'Mês'],
            ].map(([v, l]) => (
              <button className={view === v ? 'active' : ''} key={v} onClick={() => setView(v)}>
                {l}
              </button>
            ))}
          </div>
        </div>
        <div className={`calendar-grid ${view === 'day' ? 'day-view' : ''}`}>
          {view !== 'day' &&
            ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].map((d) => (
              <div className="calendar-weekday" key={d}>
                {d}
              </div>
            ))}
          {days.map((d) => {
            const dateKey = key(d);
            return (
              <div
                key={dateKey}
                className={`calendar-day ${d.getMonth() !== base.getMonth() ? 'outside' : ''} ${dateKey === today() ? 'today' : ''}`}
              >
                <span className="day-number">{d.getDate()}</span>
                {db.appointments
                  .filter(
                    (a) =>
                      new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(
                        new Date(a.start_at),
                      ) === dateKey && a.status !== 'Cancelado',
                  )
                  .sort((a, b) => a.start_at.localeCompare(b.start_at))
                  .map((a) => (
                    <button
                      className="calendar-event"
                      key={a.id}
                      onClick={() => onOpen('appointments', a.id)}
                    >
                      <time>
                        {new Date(a.start_at).toLocaleTimeString('pt-BR', {
                          timeZone: 'America/Sao_Paulo',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </time>
                      <strong>{a.name}</strong>
                      <small>{db.customers.find((c) => c.id === a.customer_id)?.name}</small>
                    </button>
                  ))}
              </div>
            );
          })}
        </div>
      </section>
      <h2 className="section-title">Todos os compromissos</h2>
      <EntityTable table="appointments" onOpen={onOpen} />
      {creating && <EntityForm table="appointments" onClose={() => setCreating(false)} />}
    </>
  );
}
