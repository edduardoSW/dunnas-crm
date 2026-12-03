import { useState, useRef, useEffect } from 'react';
import {
  DndContext,
  PointerSensor,
  useSensor,
  useSensors,
  useDraggable,
  useDroppable,
  type DragEndEvent,
} from '@dnd-kit/core';
import { CSS } from '@dnd-kit/utilities';
import { Plus, GripVertical, Phone, Clock3, Search, LayoutGrid, List } from 'lucide-react';
import { toast } from 'sonner';
import { useCRM } from '../hooks/useCRM';
import type { RecordRow } from '../types';
import { money, today, initials, day } from '../lib/utils';
import { Button } from '../components/ui/button';
import { EntityForm } from '../components/EntityForm';
import { Badge, EntityTable } from '../components/EntityTable';
import { Dialog } from '../components/ui/dialog';
import { losses } from '../lib/entities';
export function Pipeline({ onOpen }: { onOpen: (t: string, id: string) => void }) {
  const { db, save } = useCRM();
  const topScroll = useRef<HTMLDivElement>(null);
  const boardScroll = useRef<HTMLDivElement>(null);
  const [scrollWidth, setScrollWidth] = useState(0);
  useEffect(() => {
    const board = boardScroll.current;
    if (!board) return;
    const update = () => setScrollWidth(board.scrollWidth);
    const observer = new ResizeObserver(update);
    observer.observe(board);
    Array.from(board.children).forEach(child => observer.observe(child));
    update();
    return () => observer.disconnect();
  });
  const [search, setSearch] = useState(''),
    [creating, setCreating] = useState(false),
    [view, setView] = useState('board'),
    [loss, setLoss] = useState<{ deal: RecordRow; stage: string } | null>(null),
    [busy, setBusy] = useState(false);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }));
  async function move(deal: RecordRow, stage: string, reason?: string) {
    if (stage === deal.stage_id) return;
    const target = db.pipeline_stages.find((s) => s.id === stage);
    if (target?.kind === 'lost' && !reason) {
      setLoss({ deal, stage });
      return;
    }
    setBusy(true);
    try {
      await save('deals', {
        ...deal,
        stage_id: stage,
        loss_reason: reason || null,
        closed_at: target?.kind !== 'open' ? today() : null,
      });
      setLoss(null);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function end(e: DragEndEvent) {
    const deal = db.deals.find((d) => d.id === e.active.id);
    if (deal && e.over) void move(deal, String(e.over.id));
  }
  const filtered = db.deals.filter((d) =>
    `${d.name} ${db.customers.find((c) => c.id === d.customer_id)?.name}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">OPERAÇÃO COMERCIAL</div>
          <h1>Funil de vendas</h1>
          <p>Cada oportunidade tem um próximo passo. Encontre o seu.</p>
        </div>
        <Button onClick={() => setCreating(true)}>
          <Plus size={17} />
          Nova negociação
        </Button>
      </div>
      <div className="pipeline-toolbar">
        <div className="search-inline">
          <Search size={17} />
          <input
            placeholder="Buscar oportunidade ou cliente..."
            aria-label="Buscar oportunidade"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="toolbar-actions">
          <span className="muted">{filtered.length} oportunidades</span>
          <div className="segmented">
            <button
              className={view === 'board' ? 'active' : ''}
              aria-label="Visualização em quadro"
              onClick={() => setView('board')}
            >
              <LayoutGrid size={17} />
            </button>
            <button
              className={view === 'list' ? 'active' : ''}
              aria-label="Visualização em lista"
              onClick={() => setView('list')}
            >
              <List size={17} />
            </button>
          </div>
        </div>
      </div>
      {view === 'board' ? (
        <DndContext sensors={sensors} onDragEnd={end}>
          <div ref={topScroll} className="kanban-top-scroll" tabIndex={0} role="region" aria-label="Rolagem horizontal das etapas" onScroll={e=>{if(boardScroll.current)boardScroll.current.scrollLeft=e.currentTarget.scrollLeft;}}><div style={{width:scrollWidth,height:1}}/></div>
          <div ref={boardScroll} className="kanban" aria-busy={busy} onScroll={e=>{if(topScroll.current)topScroll.current.scrollLeft=e.currentTarget.scrollLeft;}}>
            {db.pipeline_stages
              .slice()
              .sort((a, b) => a.position - b.position)
              .map((stage) => (
                <Column
                  key={stage.id}
                  stage={stage}
                  deals={filtered.filter((d) => d.stage_id === stage.id)}
                  onOpen={(id) => onOpen('deals', id)}
                  onMove={move}
                  busy={busy}
                />
              ))}
          </div>
        </DndContext>
      ) : (
        <EntityTable table="deals" rows={filtered} onOpen={onOpen} />
      )}
      <p className="board-help">
        Arraste os cards entre etapas ou use o seletor de etapa em cada card.
      </p>
      {creating && <EntityForm table="deals" onClose={() => setCreating(false)} />}
      {loss && (
        <Dialog
          open
          onOpenChange={(o) => !o && !busy && setLoss(null)}
          title="Registrar venda perdida"
          description="O motivo ajuda a entender como melhorar os próximos atendimentos."
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const reason = String(new FormData(e.currentTarget).get('reason'));
              void move(loss.deal, loss.stage, reason);
            }}
          >
            <label className="field">
              <span>Motivo da perda</span>
              <select name="reason" required>
                <option value="">Selecione o motivo</option>
                {losses.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            </label>
            <div className="dialog-footer">
              <Button disabled={busy} type="submit">
                Confirmar perda
              </Button>
            </div>
          </form>
        </Dialog>
      )}
    </>
  );
}
function Column({
  stage,
  deals,
  onOpen,
  onMove,
  busy,
}: {
  stage: RecordRow;
  deals: RecordRow[];
  onOpen: (id: string) => void;
  onMove: (d: RecordRow, s: string) => void;
  busy: boolean;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: stage.id, disabled: busy });
  return (
    <div ref={setNodeRef} style={{borderTop:`3px solid ${stageColor(stage)}`}} className={`kanban-column ${isOver ? 'drag-over' : ''}`}>
      <div className="column-heading">
        <div>
          <span className={`stage-marker ${stage.kind}`} style={{background:stageColor(stage)}} />
          <h2>{stage.name}</h2>
          <span>{deals.length}</span>
        </div>
        <p>{money(deals.reduce((s, d) => s + Number(d.value), 0))}</p>
      </div>
      <div className="kanban-cards">
        {deals.map((d) => (
          <DealCard
            key={d.id}
            deal={d}
            onOpen={() => onOpen(d.id)}
            onMove={(s) => onMove(d, s)}
            busy={busy}
          />
        ))}
        {!deals.length && <div className="kanban-empty">Nenhuma oportunidade nesta etapa</div>}
      </div>
    </div>
  );
}
function DealCard({
  deal,
  onOpen,
  onMove,
  busy,
}: {
  deal: RecordRow;
  onOpen: () => void;
  onMove: (s: string) => void;
  busy: boolean;
}) {
  const { db } = useCRM();
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: deal.id,
    disabled: busy,
  });
  const c = db.customers.find((c) => c.id === deal.customer_id),
    overdue = deal.next_activity_at && deal.next_activity_at < today(),
    quote = db.quotes.find((q) => q.project_id === deal.project_id);
  return (
    <article
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), opacity: isDragging ? 0.5 : 1 }}
      className="deal-card"
    >
      <div className="deal-card-top">
        <span className="source-label">{c?.source || 'Não identificada'}</span>
        <button
          className="drag-handle"
          aria-label="Arrastar negociação"
          {...listeners}
          {...attributes}
        >
          <GripVertical size={17} />
        </button>
      </div>
      <button className="deal-title" onClick={onOpen}>
        {c?.name || deal.name}
      </button>
      <span className="deal-phone">
        <Phone size={12} />
        {c?.phone || 'Sem telefone'}
      </span>
      <p className="deal-rooms">{deal.interests || 'Ambientes a definir'}</p>
      <strong className="deal-value">{money(deal.value)}</strong>
      {quote && <Badge>{quote.status}</Badge>}
      <div className={`deal-next ${overdue ? 'overdue' : ''}`}>
        <Clock3 size={13} />
        <span>{deal.next_activity || 'Definir próxima atividade'}</span>
      </div>
      <div className="deal-footer">
        <span>{deal.next_activity_at ? day(deal.next_activity_at) : 'Sem prazo'}</span>
        <span
          className="avatar tiny"
          title={db.profiles.find((p) => p.id === deal.responsible_id)?.name}
        >
          {initials(db.profiles.find((p) => p.id === deal.responsible_id)?.name || 'D')}
        </span>
      </div>
      <select
        className="stage-select"
        aria-label={`Etapa de ${c?.name}`}
        value={deal.stage_id}
        disabled={busy}
        onChange={(e) => onMove(e.target.value)}
      >
        {db.pipeline_stages
          .slice()
          .sort((a, b) => a.position - b.position)
          .map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
      </select>
    </article>
  );
}
function stageColor(stage: RecordRow): string {
  if (/^#[0-9a-f]{6}$/i.test(stage.color || '')) return stage.color;
  const name=String(stage.name||'').toLowerCase();
  const colors:[string,string][]=[['perdid','#dc2626'],['pós-venda','#166534'],['montagem','#0d9488'],['produ','#1e40af'],['contrato','#16a34a'],['negocia','#ca8a04'],['orçamento','#ea580c'],['3d','#4f46e5'],['medi','#9333ea'],['visita','#0891b2'],['qualifica','#2563eb']];
  return colors.find(([key])=>name.includes(key))?.[1]||(stage.kind==='won'?'#16a34a':stage.kind==='lost'?'#dc2626':'#64748b');
}
