import { supabase } from './supabase';
import { invokeDemoAI } from './ai';
import { entities, tables } from '../lib/entities';
import { validateUpload } from '../lib/rules';
import type { Database, RecordRow } from '../types';
export async function fetchDatabase(admin: boolean): Promise<Database> {
  if (!supabase) throw new Error('Supabase não configurado.');
  const result: Database = Object.fromEntries(tables.map((t) => [t, []]));
  await Promise.all(
    tables
      .filter(
        (t) =>
          admin ||
          !entities[t].admin ||
          ['profiles', 'pipeline_stages', 'lead_sources', 'loss_reasons','price_packages','availability_rules','schedule_blocks','business_profile'].includes(t),
      )
      .map(async (table) => {
        let offset = 0;
        while (true) {
          const { data, error } = await supabase!
            .from(table)
            .select('*')
            .order('created_at', { ascending: false })
            .order('id', { ascending: false })
            .range(offset, offset + 999);
          if (error) throw new Error(`${entities[table].title}: ${error.message}`);
          result[table].push(...data);
          if (data.length < 1000) break;
          offset += 1000;
        }
      }),
  );
  return result;
}
export async function saveRecord(table: string, row: Partial<RecordRow>) {
  if (!supabase) throw new Error('Supabase não configurado.');
  const { data, error } = await supabase.from(table).upsert(row).select().single();
  if (error) throw new Error(error.message);
  return data as RecordRow;
}
export async function removeRecord(table: string, id: string) {
  const { error } = await supabase!.from(table).delete().eq('id', id);
  if (error) throw new Error(error.message);
}
export async function uploadDocument(
  file: File,
  projectId: string,
  quoteId: string | null,
  name: string,
  category: string,
  description: string,
  documentId?: string,
) {
  validateUpload(file);
  const ext = file.name.split('.').pop()?.toLowerCase();
  const path = `${projectId}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase!.storage
    .from('project-documents')
    .upload(path, file, { upsert: false, contentType: file.type || 'application/octet-stream' });
  if (error) throw new Error(error.message);
  const result = await supabase!.rpc('register_document_version', {
    p_project: projectId,
    p_quote: quoteId,
    p_document: documentId || null,
    p_name: name,
    p_category: category,
    p_path: path,
    p_mime: file.type || 'application/octet-stream',
    p_size: file.size,
    p_description: description,
  });
  if (result.error) {
    await supabase!.storage.from('project-documents').remove([path]);
    throw new Error(result.error.message);
  }
  return result.data;
}
export async function signedFile(path: string) {
  const { data, error } = await supabase!.storage
    .from('project-documents')
    .createSignedUrl(path, 300);
  if (error) throw new Error(error.message);
  return data.signedUrl;
}
export async function generateAI(customerId: string, intent: string, context?: Record<string, unknown>, demo = false) {
  if (demo || !supabase) {
    const action = /orçamento|proposta/i.test(intent) ? 'proposal' : /resumir|briefing/i.test(intent) ? 'summary' : /próxim|acompan|reativar|pós/i.test(intent) ? 'followup' : 'briefing';
    const data = await invokeDemoAI({ action, customer_id: customerId, intent, context });
    return data.content;
  }
  const { data, error } = await supabase!.functions.invoke('commercial-assistant', {
    body: { customer_id: customerId, intent },
  });
  if (error)
    throw new Error(
      'Não foi possível gerar a mensagem. Verifique a configuração da IA e o limite de uso.',
    );
  if (data.error) throw new Error(data.error);
  return data.content as string;
}
export interface ExternalQuoteAdapter {
  readonly name: string;
  importQuote(file: File): Promise<Partial<RecordRow>>;
}
// An adapter can be implemented only after the external system's contract is supplied.
