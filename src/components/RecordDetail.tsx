import {ReferenceGallery} from './ReferenceGallery';
import {VisitSuggestions} from './CalendarIntegration';
import {QuoteCalculator} from './QuoteCalculator';
import {Financial} from '../pages/BusinessModules';
import { useState } from 'react';
import {
  Pencil,
  MessageCircle,
  Trash2,
  Download,
  Check,
  Clock3,
  ExternalLink,
  Home,
  FolderOpen,
} from 'lucide-react';
import { toast } from 'sonner';
import { useCRM } from '../hooks/useCRM';
import { entities } from '../lib/entities';
import { day, download, today } from '../lib/utils';
import { supabase } from '../services/supabase';
import { Dialog } from './ui/dialog';
import { Button } from './ui/button';
import { EntityForm } from './EntityForm';
import { EntityTable, Value, Empty } from './EntityTable';
import { MessageComposer } from './MessageComposer';
import { Documents } from './Documents';
export function RecordDetail({
  table,
  id,
  onClose,
  onOpen,
}: {
  table: string;
  id: string;
  onClose: () => void;
  onOpen: (t: string, id: string) => void;
}) {
  const { db, profile, demo, save, remove, refresh } = useCRM(),
    row = db[table]?.find((r) => r.id === id),
    e = entities[table];
  const [tab, setTab] = useState('overview'),
    [editing, setEditing] = useState(false), [calculating,setCalculating]=useState(false),
    [message, setMessage] = useState(false),
    [deleting, setDeleting] = useState(false),
    [busy, setBusy] = useState(false);
  const sellerReadOnly = profile?.role !== 'admin' && ['catalog_items', 'price_packages', 'room_materials'].includes(table);
  if (!row) return null;
  const customerId =
      table === 'customers'
        ? id
        : row.customer_id || db.projects.find((p) => p.id === row.project_id)?.customer_id,
    projectId = table === 'projects' ? id : row.project_id;
  const children =
    table === 'customers'
      ? [
          'properties',
          'leads',
          'projects',
          'quotes',
          'appointments',
          'follow_ups',
          'customer_notes',
          'after_sales','installations','warranties','service_tickets','briefings',
        ]
      : table === 'projects'
        ? [
            'project_rooms',
            'room_measurements',
            'project_references',
            'quotes',
            'appointments',
            'after_sales','installations','warranties','service_tickets','briefings',
          ]
        : table === 'installations' ? ['installation_checks','installation_members'] : table === 'contracts' ? ['installments'] : table === 'installments' ? ['receipts'] : table === 'project_rooms' ? ['room_materials'] : table === 'quotes'
          ? ['quote_items', 'quote_versions']
          : table === 'deals'
            ? ['deal_stage_history']
            : [];
  const initial = { ...(table==='installations'?{installation_id:id}:{}),...(table==='contracts'?{contract_id:id}:{}),...(table==='installments'?{installment_id:id}:{}),...(table==='project_rooms'?{room_id:id}:{}),
    ...(customerId ? { customer_id: customerId } : {}),
    ...(projectId ? { project_id: projectId } : {}),
    ...(table === 'quotes' ? { quote_id: id } : {}),
    ...(table === 'deals' ? { deal_id: id } : {}),
  };
  function related(child: string) {
    return db[child].filter((r) =>
      table === 'customers'
        ? r.customer_id === id
        : table === 'projects'
          ? r.project_id === id
          : table === 'quotes'
            ? r.quote_id === id
            : table==='installations'?r.installation_id===id:table==='contracts'?r.contract_id===id:table==='installments'?r.installment_id===id:table==='project_rooms'?r.room_id===id:r.deal_id === id,
    );
  }
  async function action(fn: () => Promise<unknown>) {
    try {
      await fn();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }
  async function erase() {
    setBusy(true);
    try {
      if (table === 'customers' && !demo) {
        const { data, error } = await supabase!.functions.invoke('customer-privacy', {
          body: { action: 'delete', customer_id: id },
        });
        if (error || data?.error)
          throw new Error(data?.error || 'Não foi possível excluir o cliente.');
        toast.success(
          data.pending_cleanup
            ? 'Dados excluídos; limpeza de arquivos pendente.'
            : 'Dados e arquivos excluídos.',
        );
        await refresh();
      } else await remove(table, id);
      onClose();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function exportPersonal() {
    if (!demo) {
      await action(async () => {
        const { data, error } = await supabase!.functions.invoke('customer-privacy', {
          body: { action: 'export', customer_id: id },
        });
        if (error || data?.error) throw new Error(data?.error || 'Falha na exportação.');
        download(`cliente-${id}.json`, JSON.stringify(data, null, 2));
      });
      return;
    }
    const projectIds = db.projects.filter((p) => p.customer_id === id).map((p) => p.id),
      quoteIds = db.quotes.filter((q) => q.customer_id === id).map((q) => q.id),
      docs = db.project_documents.filter((d) => projectIds.includes(d.project_id));
    const result = Object.fromEntries(
      Object.entries(db).map(([t, rows]) => [
        t,
        rows.filter(
          (r) =>
            (t === 'customers' && r.id === id) ||
            r.customer_id === id ||
            projectIds.includes(r.project_id) ||
            quoteIds.includes(r.quote_id) ||
            docs.some((d) => d.id === r.document_id),
        ),
      ]),
    );
    download(`cliente-${id}.json`, JSON.stringify(result, null, 2));
  }
  return (
    <>
      <Dialog
        open
        wide
        onOpenChange={(o) => !o && onClose()}
        title={row.name || e.title}
        description={e.description}
      >
        <div className="detail-actions">{table==='quotes'&&<Button onClick={()=>setCalculating(true)}>Editar proposta / gerar PDF</Button>}
          {e.fields.length > 0 && !sellerReadOnly && (!e.admin || profile?.role === 'admin') && (
            <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
              <Pencil size={15} />
              Editar
            </Button>
          )}
          {customerId && (
            <Button variant="outline" size="sm" onClick={() => setMessage(true)}>
              <MessageCircle size={15} />
              WhatsApp
            </Button>
          )}
          {table === 'customers' && profile?.role === 'admin' && (
            <Button variant="outline" size="sm" onClick={exportPersonal}>
              <Download size={15} />
              Exportar dados
            </Button>
          )}
          {table === 'follow_ups' && row.status !== 'Concluído' && (
            <>
              <Button
                size="sm"
                onClick={() => action(() => save(table, { ...row, status: 'Concluído' }))}
              >
                <Check size={15} />
                Concluir
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  const d = new Date(`${today()}T12:00:00`);
                  d.setDate(d.getDate() + 1);
                  void action(() =>
                    save(table, { ...row, due_date: d.toISOString().slice(0, 10) }),
                  );
                }}
              >
                <Clock3 size={15} />
                Adiar para amanhã
              </Button>
            </>
          )}
          {profile?.role === 'admin' && e.fields.length > 0 && table !== 'profiles' && (
            <Button
              variant="ghost"
              size="icon"
              className="danger-text"
              aria-label="Excluir registro"
              onClick={() => setDeleting(true)}
            >
              <Trash2 size={16} />
            </Button>
          )}
        </div>
        <div className="detail-tabs">{table==='customers'&&<button onClick={()=>setTab('suggestions')}>Sugerir visita</button>}{table==='customers'&&profile?.role==='admin'&&<button onClick={()=>setTab('finance')}>Financeiro</button>}
          <button className={tab === 'overview' ? 'active' : ''} onClick={() => setTab('overview')}>
            Visão geral
          </button>
          {children.map((child) => (
            <button
              key={child}
              className={tab === child ? 'active' : ''}
              onClick={() => setTab(child)}
            >
              {entities[child].title}
              <span>{related(child).length}</span>
            </button>
          ))}
          {(projectId || table === 'customers') && (
            <button
              className={tab === 'documents' ? 'active' : ''}
              onClick={() => setTab('documents')}
            >
              Plantas e documentos
            </button>
          )}
          <button className={tab === 'history' ? 'active' : ''} onClick={() => setTab('history')}>
            Histórico
          </button>
        </div>
        <div className="detail-body">
          {tab === 'overview' ? (
            <>
              <div className="detail-summary">
                <div className="summary-icon">
                  {table === 'customers' ? <Home size={30} /> : <FolderOpen size={30} />}
                </div>
                <div>
                  <div className="eyebrow">{e.singular.toUpperCase()}</div>
                  <h2>{row.name || e.title}</h2>
                  <span className="muted">Cadastrado em {day(row.created_at)}</span>
                </div>
              </div>
              <div className="detail-fields">
                {e.fields
                  .filter((f) => row[f.key] != null && row[f.key] !== '')
                  .map((f) => (
                    <div className={f.type === 'textarea' ? 'full' : ''} key={f.key}>
                      <span>{f.label}</span>
                      {f.type === 'url' ? (
                        <a
                          href={/^https:\/\//.test(row[f.key]) ? row[f.key] : undefined}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Abrir referência <ExternalLink size={13} />
                        </a>
                      ) : (
                        <Value table={table} row={row} column={f.key} />
                      )}
                    </div>
                  ))}
              </div>
              {table === 'quote_versions' && (
                <pre className="json-view">{JSON.stringify(row.snapshot, null, 2)}</pre>
              )}
            </>
          ) : tab==='project_references'&&table==='projects' ? (<ReferenceGallery projectId={id} onOpen={onOpen}/>) : tab === 'suggestions' ? (<VisitSuggestions customerId={id}/>) : tab === 'finance' ? (<Financial customerId={id} onOpen={onOpen}/>) : tab === 'documents' ? (
            projectId ? (
              <Documents projectId={projectId} quoteId={table === 'quotes' ? id : undefined} roomId={table==='project_rooms'?id:undefined} installationId={table==='installations'?id:undefined} ticketId={table==='service_tickets'?id:undefined}/>
            ) : (
              <div>
                {db.projects.filter((p) => p.customer_id === id).length ? (
                  db.projects
                    .filter((p) => p.customer_id === id)
                    .map((p) => (
                      <div className="customer-doc-project" key={p.id}>
                        <h3>{p.name}</h3>
                        <Documents projectId={p.id} />
                      </div>
                    ))
                ) : (
                  <Empty
                    title="Cadastre um projeto primeiro"
                    text="Os documentos ficam vinculados aos projetos do cliente."
                  />
                )}
              </div>
            )
          ) : tab === 'history' ? (
            <EntityTable
              table="activity_logs"
              rows={db.activity_logs.filter((l) => l.entity_table === table && l.entity_id === id)}
              compact
              readOnly
            />
          ) : (
            <EntityTable
              table={tab}
              rows={related(tab)}
              initial={initial}
              compact
              readOnly={['quote_versions', 'deal_stage_history'].includes(tab)}
              onOpen={onOpen}
            />
          )}
        </div>
      </Dialog>
      {calculating&&<QuoteCalculator quote={row} onClose={()=>setCalculating(false)} onOpen={onOpen}/>}
      {editing && <EntityForm table={table} initial={row} onClose={() => setEditing(false)} />}
      {message && <MessageComposer customerId={customerId} onClose={() => setMessage(false)} />}
      {deleting && (
        <Dialog
          open
          onOpenChange={(o) => !o && !busy && setDeleting(false)}
          title="Excluir registro?"
          description={
            table === 'customers'
              ? 'A exclusão em produção remove também os projetos, documentos e demais dados vinculados ao cliente.'
              : 'Esta ação não pode ser desfeita e pode remover registros vinculados.'
          }
        >
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (new FormData(event.currentTarget).get('confirmation') === 'EXCLUIR') void erase();
            }}
          >
            <label className="field">
              <span>Digite EXCLUIR para confirmar</span>
              <input name="confirmation" required pattern="EXCLUIR" autoComplete="off" />
            </label>
            <div className="dialog-footer">
              <Button variant="outline" type="button" onClick={() => setDeleting(false)}>
                Cancelar
              </Button>
              <Button variant="destructive" disabled={busy} type="submit">
                Excluir definitivamente
              </Button>
            </div>
          </form>
        </Dialog>
      )}
    </>
  );
}
