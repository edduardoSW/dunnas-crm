import { useState } from 'react';
import { Copy, MessageCircle, Sparkles, Check, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { useCRM } from '../hooks/useCRM';
import { generateAI } from '../services/repository';
import { whatsappLink } from '../lib/rules';
import { Dialog } from './ui/dialog';
import { Button } from './ui/button';
export const intents = [
  'Primeiro contato',
  'Solicitar plantas e medidas',
  'Acompanhar orçamento',
  'Confirmar agendamento',
  'Responder objeção comercial',
  'Apresentar projeto',
  'Reativar contato',
  'Pós-venda',
  'Resumir cliente',
  'Organizar briefing',
  'Sugerir próximas ações',
];
export function Composer({
  customerId: initialId = '',
  inline = false,
}: {
  customerId?: string;
  inline?: boolean;
}) {
  const { db, demo, save, refresh } = useCRM();
  const [customerId, setCustomerId] = useState(initialId),
    [intent, setIntent] = useState(intents[0]),
    [text, setText] = useState(''),
    [busy, setBusy] = useState(false),
    [confirmed, setConfirmed] = useState(false);
  const customer = db.customers.find((c) => c.id === customerId);
  async function ai() {
    if (!customer) return;
    setBusy(true);
    try {
      setText(await generateAI(customer.id, intent));
      await refresh();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function register() {
    if (!confirmed || !customer) return;
    try {
      await save('customer_notes', {
        name: 'Contato via WhatsApp confirmado',
        customer_id: customer.id,
        notes: text,
      });
      setConfirmed(false);
    } catch (e) {
      toast.error((e as Error).message);
    }
  }
  return (
    <div className={inline ? 'composer panel' : 'composer'}>
      <div className="form-grid">
        <label className="field">
          <span>Cliente</span>
          <select
            value={customerId}
            onChange={(e) => {
              setCustomerId(e.target.value);
              setText('');
              setConfirmed(false);
            }}
          >
            <option value="">Selecione um cliente</option>
            {db.customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Objetivo da mensagem</span>
          <select value={intent} onChange={(e) => setIntent(e.target.value)}>
            {intents.map((i) => (
              <option key={i}>{i}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="template-list">
        {db.message_templates.map((t) => (
          <Button
            key={t.id}
            variant="outline"
            size="sm"
            disabled={!customer}
            onClick={() =>
              setText(t.content.replaceAll('{nome}', customer?.name?.split(' ')[0] || ''))
            }
          >
            {t.name}
          </Button>
        ))}
      </div>
      <Button variant="outline" disabled={!customer || busy || demo} onClick={ai}>
        {busy ? <Loader2 className="spin" size={17} /> : <Sparkles size={17} />}Gerar com Gemini
      </Button>
      {demo && (
        <p className="muted small-text">
          A IA está desativada na demonstração. Explore os modelos de mensagem acima.
        </p>
      )}
      <label className="field message-field">
        <span>Revise e edite antes de abrir o WhatsApp</span>
        <textarea
          rows={inline ? 9 : 7}
          placeholder="Escolha um modelo ou gere uma mensagem com as informações cadastradas."
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      <div className="composer-actions">
        <Button
          variant="outline"
          disabled={!text}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(text);
              toast.success('Mensagem copiada.');
            } catch {
              toast.error('Não foi possível copiar. Selecione o texto manualmente.');
            }
          }}
        >
          <Copy size={16} />
          Copiar
        </Button>
        <Button
          disabled={!text || !customer || demo}
          onClick={() => {
            try {
              window.open(
                whatsappLink(customer!.whatsapp || customer!.phone, text),
                '_blank',
                'noopener,noreferrer',
              );
            } catch (e) {
              toast.error((e as Error).message);
            }
          }}
        >
          <MessageCircle size={17} />
          Abrir WhatsApp
        </Button>
      </div>
      <div className="contact-confirm">
        <label>
          <input
            type="checkbox"
            checked={confirmed}
            disabled={!text}
            onChange={(e) => setConfirmed(e.target.checked)}
          />
          Confirmo que realizei o envio manualmente
        </label>
        <Button variant="ghost" size="sm" disabled={!confirmed || !text} onClick={register}>
          <Check size={16} />
          Registrar contato
        </Button>
      </div>
    </div>
  );
}
export function MessageComposer({
  customerId,
  onClose,
}: {
  customerId: string;
  onClose: () => void;
}) {
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="Preparar mensagem"
      description="O envio é manual e acontece no WhatsApp."
    >
      <Composer customerId={customerId} />
    </Dialog>
  );
}
