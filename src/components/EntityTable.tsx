import {exportWorkbook} from '../services/export';
import { useState } from 'react';
import {
  ArrowDownUp,
  ChevronLeft,
  ChevronRight,
  Download,
  Plus,
  Search,
  Inbox,
} from 'lucide-react';
import type { RecordRow } from '../types';
import { useCRM } from '../hooks/useCRM';
import { entities } from '../lib/entities';
import { day, money, download, initials } from '../lib/utils';
import { csv } from '../lib/rules';
import { Button } from './ui/button';
import { EntityForm } from './EntityForm';
export function Badge({ children }: { children: React.ReactNode }) {
  const s = String(children);
  return (
    <span
      className={`badge ${/Aprovado|Concluído|Compareceu|won/.test(s) ? 'green' : /Alta|Recusado|Cancelado|perdida|Expirado/.test(s) ? 'red' : /Aguardando|Pendente|elaboração|Agendado/.test(s) ? 'amber' : 'neutral'}`}
    >
      {children}
    </span>
  );
}
export function Empty({
  title = 'Nenhum registro por aqui',
  text = 'Adicione o primeiro registro para começar.',
}: {
  title?: string;
  text?: string;
}) {
  return (
    <div className="empty">
      <div>
        <Inbox size={27} />
      </div>
      <strong>{title}</strong>
      <p>{text}</p>
    </div>
  );
}
export function Value({ table, row, column }: { table: string; row: RecordRow; column: string }) {
  const { db } = useCRM();
  const field = entities[table].fields.find((f) => f.key === column),
    v = row[column];
  if (v == null || v === '') return <span className="muted">—</span>;
  if (['actor_id', 'uploaded_by', 'user_id'].includes(column))
    return <span>{db.profiles.find((r) => r.id === v)?.name || 'Sistema'}</span>;
  if (['from_stage', 'to_stage'].includes(column))
    return <span>{db.pipeline_stages.find((r) => r.id === v)?.name || 'Etapa removida'}</span>;
  if (field?.ref)
    return <span>{db[field.ref]?.find((r) => r.id === v)?.name || 'Registro vinculado'}</span>;
  if (column === 'name')
    return (
      <span className="name-cell">
        {table === 'customers' && <span className="avatar small" aria-hidden="true">{initials(v)}</span>}
        <strong>{v}</strong>
      </span>
    );
  if (
    ['amount','paid_amount','price','total', 'value', 'investment', 'estimated_value', 'approved_value', 'unit_value'].includes(
      column,
    )
  )
    return <strong className="tabular">{money(v)}</strong>;
  if (field?.type === 'date' || column === 'created_at') return <span>{day(v)}</span>;
  if (field?.type === 'datetime-local')
    return (
      <span>
        {day(v)} ·{' '}
        {new Date(v).toLocaleTimeString('pt-BR', {
          timeZone: 'America/Sao_Paulo',
          hour: '2-digit',
          minute: '2-digit',
        })}
      </span>
    );
  if (['status', 'priority', 'confirmation', 'role', 'approval', 'kind'].includes(column))
    return <Badge>{v}</Badge>;
  if (typeof v === 'boolean') return <Badge>{v ? 'Ativo' : 'Inativo'}</Badge>;
  return <span>{typeof v === 'object' ? JSON.stringify(v) : String(v)}</span>;
}
export function EntityTable({
  table,
  rows,
  initial = {},
  onOpen,
  compact = false,
  readOnly = false,
}: {
  table: string;
  rows?: RecordRow[];
  initial?: Partial<RecordRow>;
  onOpen?: (table: string, id: string) => void;
  compact?: boolean;
  readOnly?: boolean;
}) {
  const { db, profile } = useCRM(),
    entity = entities[table];
  const [query, setQuery] = useState(''),
    [page, setPage] = useState(0),
    [sort, setSort] = useState('created_at'),
    [descending, setDescending] = useState(true),
    [creating, setCreating] = useState(false),
    [status, setStatus] = useState('');
  const source = rows || db[table] || [],
    statuses = [...new Set(source.map((r) => r.status).filter(Boolean))];
  const filtered = source
    .filter(
      (r) =>
        (!status || r.status === status) &&
        (!query ||
          Object.values(r).some((v) => String(v).toLowerCase().includes(query.toLowerCase())) ||
          Object.entries(r).some(([k, v]) => {
            const ref = entity.fields.find((f) => f.key === k)?.ref;
            return (
              ref &&
              db[ref]
                ?.find((x) => x.id === v)
                ?.name?.toLowerCase()
                .includes(query.toLowerCase())
            );
          })),
    )
    .sort(
      (a, b) =>
        String(a[sort] ?? '').localeCompare(String(b[sort] ?? ''), 'pt-BR', { numeric: true }) *
        (descending ? -1 : 1),
    );
  const sellerReadOnly = profile?.role !== 'admin' && ['catalog_items', 'price_packages', 'room_materials'].includes(table),
    pages = Math.max(1, Math.ceil(filtered.length / 8)),
    current = Math.min(page, pages - 1),
    visible = filtered.slice(current * 8, current * 8 + 8),
    canCreate =
      !readOnly &&
      !sellerReadOnly &&
      entity.fields.length > 0 &&
      table !== 'profiles' &&
      (!entity.admin || profile?.role === 'admin');
  const labels: Record<string, string> = {
    created_at: 'Criado em',
    actor_id: 'Responsável',
    version: 'Versão',
    approval: 'Aprovação',
    user_id: 'Usuário',
    day: 'Dia',
    count: 'Solicitações',
    content: 'Conteúdo',
    read: 'Lida',
    from_stage: 'Etapa anterior',
    to_stage: 'Nova etapa',
  };
  return (
    <>
      <section className={`panel entity-panel ${compact ? 'compact' : ''}`}>
        <div className="table-toolbar">
          <div className="search-inline">
            <Search size={17} />
            <input
              aria-label={`Buscar em ${entity.title}`}
              placeholder={`Buscar ${entity.title.toLowerCase()}...`}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(0);
              }}
            />
          </div>
          <div className="toolbar-actions">
            {statuses.length > 0 && (
              <select
                aria-label="Filtrar por status"
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value);
                  setPage(0);
                }}
              >
                <option value="">Todos os status</option>
                {statuses.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            )}
            {!compact&&<Button variant="outline" size="sm" disabled={!filtered.length} onClick={()=>exportWorkbook(table,filtered)}>Excel</Button>}
            {!compact && (
              <Button
                variant="outline"
                size="sm"
                disabled={!filtered.length}
                onClick={() =>
                  download(
                    `${table}.csv`,
                    csv(
                      filtered.map((r) =>
                        Object.fromEntries(
                          entity.columns.map((k) => [
                            entity.fields.find((f) => f.key === k)?.label || k,
                            entity.fields.find((f) => f.key === k)?.ref
                              ? db[entity.fields.find((f) => f.key === k)!.ref!]?.find(
                                  (x) => x.id === r[k],
                                )?.name
                              : r[k],
                          ]),
                        ),
                      ),
                    ),
                    'text/csv;charset=utf-8',
                  )
                }
              >
                <Download size={15} />
                Exportar
              </Button>
            )}
            {canCreate && (
              <Button size="sm" onClick={() => setCreating(true)}>
                <Plus size={16} />
                Adicionar
              </Button>
            )}
          </div>
        </div>
        {visible.length ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  {entity.columns.map((c) => (
                    <th key={c}>
                      <button
                        onClick={() => {
                          if (sort === c) setDescending(!descending);
                          else {
                            setSort(c);
                            setDescending(false);
                          }
                        }}
                      >
                        {entity.fields.find((f) => f.key === c)?.label || labels[c] || c}
                        <ArrowDownUp size={12} />
                      </button>
                    </th>
                  ))}
                  {onOpen && (
                    <th>
                      <span className="sr-only">Abrir</span>
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {visible.map((r) => (
                  <tr key={r.id}>
                    {entity.columns.map((c, i) => (
                      <td key={c}>
                        {onOpen && i === 0 ? (
                          <button className="row-link" onClick={() => onOpen(table, r.id)}>
                            <Value table={table} row={r} column={c} />
                          </button>
                        ) : (
                          <Value table={table} row={r} column={c} />
                        )}
                      </td>
                    ))}
                    {onOpen && (
                      <td>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Abrir ${r.name || 'registro'}`}
                          onClick={() => onOpen(table, r.id)}
                        >
                          <ChevronRight size={17} />
                        </Button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty
            title={
              query || status
                ? 'Nenhum resultado encontrado'
                : 'Tudo começa com o primeiro registro'
            }
            text={
              query || status
                ? 'Experimente ajustar a busca ou os filtros.'
                : 'As informações cadastradas aparecerão aqui.'
            }
          />
        )}
        <div className="table-footer">
          <span>
            {filtered.length} registro{filtered.length !== 1 ? 's' : ''}
          </span>
          <div>
            <span>
              Página {current + 1} de {pages}
            </span>
            <Button
              variant="ghost"
              size="icon"
              disabled={current === 0}
              onClick={() => setPage(current - 1)}
              aria-label="Página anterior"
            >
              <ChevronLeft size={16} />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              disabled={current >= pages - 1}
              onClick={() => setPage(current + 1)}
              aria-label="Próxima página"
            >
              <ChevronRight size={16} />
            </Button>
          </div>
        </div>
      </section>
      {creating && (
        <EntityForm table={table} initial={initial} onClose={() => setCreating(false)} />
      )}
    </>
  );
}
