import { useMemo, useState } from 'react';
import { MessageCircle, Paperclip, Send, UserRound } from 'lucide-react';
import { toast } from 'sonner';
import { useCRM } from '../hooks/useCRM';
import { Button } from './ui/button';
import { today } from '../lib/utils';

export function ConversationCenter({ onOpen }: { onOpen: (table: string, id: string) => void }) {
  const { db, profile, save } = useCRM();
  const [selectedId, setSelectedId] = useState('');
  const [filter, setFilter] = useState('pending');
  const [text, setText] = useState('');
  const conversations = db.conversations || [];
  const visible = useMemo(() => conversations.filter((c) => {
    if (filter === 'pending') return c.status !== 'closed';
    if (filter === 'mine') return c.assigned_to === profile?.id;
    return true;
  }), [conversations, filter, profile?.id]);
  const selected = visible.find((c) => c.id === selectedId) || visible[0];
  const customer = selected && db.customers.find((c) => c.id === selected.customer_id);
  const messages = selected ? (db.messages || []).filter((m) => m.conversation_id === selected.id) : [];
  const quickReplies = db.message_templates || [];

  async function send() {
    if (!selected || !text.trim()) return;
    try {
      await save('messages', { conversation_id: selected.id, body: text.trim(), direction: 'outbound', author_id: profile?.id, sent_at: new Date().toISOString() });
      await save('conversations', { ...selected, status: 'open', last_message_at: new Date().toISOString(), last_message_preview: text.trim().slice(0, 120) });
      setText('');
    } catch (e) { toast.error((e as Error).message); }
  }

  return <>
    <div className="page-heading"><div><div className="eyebrow">DUNNAS · ATENDIMENTO</div><h1>Central de atendimento</h1><p>Converse com cada cliente com contexto, histórico e próximos passos.</p></div></div>
    <div className="inbox-layout">
      <section className="panel inbox-list">
        <div className="inbox-toolbar"><select value={filter} onChange={e => setFilter(e.target.value)}><option value="pending">Pendentes</option><option value="mine">Comigo</option><option value="all">Todas</option></select><span>{visible.length} conversas</span></div>
        {visible.map(c => { const person = db.customers.find(x => x.id === c.customer_id); return <button className={`conversation-row ${selected?.id === c.id ? 'active' : ''}`} key={c.id} onClick={() => setSelectedId(c.id)}><span className="avatar"><UserRound size={16}/></span><span><strong>{person?.name || c.external_name || 'Contato não identificado'}</strong><small>{c.last_message_preview || 'Sem mensagens'}</small></span><i>{c.status === 'pending' ? 'Pendente' : c.channel}</i></button>; })}
        {!visible.length && <div className="empty-state"><MessageCircle size={26}/><strong>Nenhum atendimento pendente</strong><span>As conversas recebidas pela integração aparecerão aqui.</span></div>}
      </section>
      <section className="panel conversation-panel">
        {selected ? <>
          <header className="conversation-header"><div><span className="eyebrow">{selected.channel || 'Canal'}</span><h2>{customer?.name || selected.external_name}</h2><p>{customer?.phone || selected.external_phone || 'Contato ainda não vinculado'}</p></div><div className="conversation-actions"><select value={selected.assigned_to || ''} onChange={e => void save('conversations', { ...selected, assigned_to: e.target.value || null })}><option value="">Distribuir atendimento</option>{db.profiles.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select>{customer && <Button variant="outline" onClick={() => onOpen('customers', customer.id)}>Abrir CRM</Button>}</div></header>
          <div className="message-history">{messages.map(m => <div className={`message-bubble ${m.direction === 'outbound' ? 'outbound' : ''}`} key={m.id}><span>{m.body}</span><small>{new Date(m.sent_at || m.created_at).toLocaleString('pt-BR')}</small></div>)}{!messages.length && <div className="empty-state"><MessageCircle size={26}/><span>O histórico de mensagens aparecerá aqui.</span></div>}</div>
          <div className="quick-replies">{quickReplies.slice(0, 4).map(t => <button key={t.id} onClick={() => setText(String(t.content || '').replace('{nome}', customer?.name || ''))}>{t.name}</button>)}</div>
          <div className="composer-bar"><textarea aria-label="Mensagem" value={text} onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send(); } }} placeholder="Escreva uma resposta..."/><button aria-label="Anexar proposta" title="Anexar proposta em PDF" onClick={() => toast.info('Selecione uma proposta no CRM para anexá-la.') }><Paperclip size={18}/></button><Button onClick={() => void send()} disabled={!text.trim()}><Send size={16}/>Enviar</Button></div>
          <div className="conversation-footer"><span>IA: sugestões somente para revisão humana</span><Button variant="ghost" size="sm" onClick={() => void save('conversations', { ...selected, status: selected.status === 'closed' ? 'open' : 'closed', closed_at: selected.status === 'closed' ? null : today() })}>{selected.status === 'closed' ? 'Reabrir' : 'Encerrar conversa'}</Button></div>
        </> : <div className="empty-state"><MessageCircle size={32}/><strong>Selecione uma conversa</strong></div>}
      </section>
    </div>
  </>;
}
