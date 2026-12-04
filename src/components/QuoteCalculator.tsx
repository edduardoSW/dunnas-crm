import { useState } from 'react';
import { toast } from 'sonner';
import { useCRM } from '../hooks/useCRM';
import { Dialog } from './ui/dialog';
import { Button } from './ui/button';
import { proposalPdf } from '../services/proposalPdf';
import type { RecordRow } from '../types';

export function QuoteCalculator({ quote, onClose, onOpen }: { quote?: RecordRow; onClose: () => void; onOpen: (table: string, id: string) => void }) {
  const { db, save } = useCRM();
  const [values, setValues] = useState<Partial<RecordRow>>(() => ({ kind: 'Proposta', status: 'Em elaboração', ...(quote || {}) }));
  const [busy, setBusy] = useState(false);
  const set = (key: string, value: unknown) => setValues((current) => ({ ...current, [key]: value }));
  async function submit(event: React.FormEvent) {
    event.preventDefault(); setBusy(true);
    try {
      const saved = await save('quotes', { ...values, total: Number(values.total || 0), discount: Number(values.discount || 0) });
      const versions = [...db.quote_versions, { id: crypto.randomUUID(), quote_id: saved.id, created_at: new Date().toISOString(), version: 1, total: saved.total, status: saved.status, snapshot: saved }];
      const file = await proposalPdf({ ...db, quote_versions: versions }, saved);
      const url = URL.createObjectURL(file), link = document.createElement('a'); link.href = url; link.download = file.name; link.click(); setTimeout(() => URL.revokeObjectURL(url), 60000);
      toast.success('Proposta salva e PDF gerado.'); onClose(); onOpen('quotes', saved.id);
    } catch (error) { toast.error((error as Error).message); } finally { setBusy(false); }
  }
  return <Dialog open wide title={quote ? 'Editar proposta' : 'Nova proposta'} onOpenChange={(open) => !open && onClose()} description="Preencha manualmente as informações comerciais. O CRM não calcula preços automaticamente.">
    <form onSubmit={submit}><div className="form-grid">
      <label className="field"><span>Nome do projeto / proposta</span><input required value={values.name || ''} onChange={(e) => set('name', e.target.value)} /></label>
      <label className="field"><span>Cliente</span><select required value={values.customer_id || ''} onChange={(e) => set('customer_id', e.target.value)}><option value="">Selecione</option>{db.customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
      <label className="field"><span>Projeto</span><select value={values.project_id || ''} onChange={(e) => set('project_id', e.target.value || null)}><option value="">Selecione</option>{db.projects.filter((p) => !values.customer_id || p.customer_id === values.customer_id).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <label className="field"><span>Ambientes contemplados</span><input value={values.environments || ''} onChange={(e) => set('environments', e.target.value)} placeholder="Cozinha, closet, home..." /></label>
      <label className="field"><span>Valor informado manualmente (R$)</span><input required type="number" min="0" step="0.01" value={values.total ?? ''} onChange={(e) => set('total', e.target.value)} /></label>
      <label className="field"><span>Status</span><select value={values.status || ''} onChange={(e) => set('status', e.target.value)}>{['Em elaboração', 'Enviado', 'Aguardando resposta', 'Em negociação', 'Aprovado', 'Recusado'].map((status) => <option key={status}>{status}</option>)}</select></label>
      <label className="field"><span>Validade da proposta</span><input type="date" value={values.valid_until || ''} onChange={(e) => set('valid_until', e.target.value)} /></label>
      <label className="field"><span>Prazo estimado</span><input value={values.delivery_terms || ''} onChange={(e) => set('delivery_terms', e.target.value)} placeholder="Ex.: 45 dias após aprovação" /></label>
      <label className="field"><span>Condições de pagamento</span><input value={values.payment_terms || ''} onChange={(e) => set('payment_terms', e.target.value)} /></label>
      <label className="field full"><span>Materiais e acabamentos</span><textarea rows={3} value={values.materials || ''} onChange={(e) => set('materials', e.target.value)} /></label>
      <label className="field full"><span>Descrição dos serviços, referências e observações</span><textarea rows={5} value={values.notes || ''} onChange={(e) => set('notes', e.target.value)} /></label>
    </div><p className="notice">Valores, materiais, ferragens, mão de obra, margens e impostos são informados manualmente pela equipe Dunnas.</p><div className="dialog-footer"><Button type="button" variant="outline" onClick={onClose}>Cancelar</Button><Button type="submit" disabled={busy}>{busy ? 'Salvando…' : 'Salvar e gerar PDF'}</Button></div></form>
  </Dialog>;
}
