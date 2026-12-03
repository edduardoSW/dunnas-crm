import {
  authenticate,
  adminClient,
  respond,
  preflight,
  limitedBody,
  uuid,
} from '../_shared/http.ts';
Deno.serve(async (req: Request) => {
  const early = preflight(req);
  if (early) return early;
  try {
    const { user, profile } = await authenticate(req);
    if (profile.role !== 'admin')
      return respond(req, { error: 'Apenas administradores podem executar esta ação.' }, 403);
    const body = await limitedBody(req),
      admin = adminClient();
    if (body.action === 'retry_cleanup') {
      if (!uuid(body.job_id)) return respond(req, { error: 'Job inválido' }, 400);
      const { data: job } = await admin
        .from('privacy_jobs')
        .select('*')
        .eq('id', body.job_id)
        .single();
      if (!job) return respond(req, { error: 'Job inexistente' }, 404);
      if (job.paths.length) {
        const { error } = await admin.storage.from('project-documents').remove(job.paths);
        if (error) return respond(req, { error: 'Limpeza pendente; tente novamente.' }, 503);
      }
      const { error } = await admin
        .from('privacy_jobs')
        .update({ completed: true, paths: [] })
        .eq('id', job.id);
      if (error) throw error;
      return respond(req, { ok: true });
    }
    if (!uuid(body.customer_id)) return respond(req, { error: 'Cliente inválido' }, 400);
    if (body.action === 'delete') {
      const { data: jobId, error } = await admin.rpc('enqueue_customer_erasure', {
        p_customer: body.customer_id,
        p_actor: user.id,
      });
      if (error) throw error;
      const { data: job, error: jobError } = await admin
        .from('privacy_jobs')
        .select('*')
        .eq('id', jobId)
        .single();
      if (jobError) throw jobError;
      if (job.paths.length) {
        const { error: storageError } = await admin.storage
          .from('project-documents')
          .remove(job.paths);
        if (storageError) return respond(req, { ok: true, pending_cleanup: true, job_id: jobId });
      }
      const { error: doneError } = await admin
        .from('privacy_jobs')
        .update({ completed: true, paths: [] })
        .eq('id', jobId);
      return respond(req, { ok: true, pending_cleanup: !!doneError, job_id: jobId });
    }
    if (body.action !== 'export') return respond(req, { error: 'Ação inválida' }, 400);
    const result: Record<string, unknown[]> = {};
    const read = async (table: string, key: string, ids: string[]) => {
      if (!ids.length) {
        result[table] = [];
        return [];
      }
      let all: any[] = [];
      for (let offset = 0; ; offset += 1000) {
        const { data, error } = await admin
          .from(table)
          .select('*')
          .in(key, ids)
          .range(offset, offset + 999);
        if (error) throw error;
        all = all.concat(data);
        if (data.length < 1000) break;
      }
      result[table] = all;
      return all;
    };
    await read('customers', 'id', [body.customer_id]);
    const projects = await read('projects', 'customer_id', [body.customer_id]);
    const quotes = await read('quotes', 'customer_id', [body.customer_id]);
    const deals = await read('deals', 'customer_id', [body.customer_id]);
    for (const t of [
      'properties',
      'leads',
      'appointments',
      'follow_ups',
      'customer_notes',
      'after_sales','installations','warranties','service_tickets','briefings','partner_referrals',
      'ai_generations',
    ])
      await read(t, 'customer_id', [body.customer_id]);
    for (const t of ['project_rooms', 'room_measurements', 'project_references'])
      await read(
        t,
        'project_id',
        projects.map((p) => p.id),
      );
    const docs = await read(
      'project_documents',
      'project_id',
      projects.map((p) => p.id),
    );
    await read(
      'document_versions',
      'document_id',
      docs.map((d) => d.id),
    );
    for (const t of ['quote_items', 'quote_versions'])
      await read(
        t,
        'quote_id',
        quotes.map((q) => q.id),
      );
    await read(
      'deal_stage_history',
      'deal_id',
      deals.map((d) => d.id),
    );
    const contracts=await read('contracts','customer_id',[body.customer_id]);
    const installments=await read('installments','contract_id',contracts.map(r=>r.id));
    await read('receipts','installment_id',installments.map(r=>r.id));
    await read('commissions','contract_id',contracts.map(r=>r.id));
    await read('installation_checks','installation_id',(result.installations as {id:string}[]).map(r=>r.id));
    await read('room_materials','room_id',(result.project_rooms as {id:string}[]).map(r=>r.id));
    // Export metadata; private files are downloaded separately through authenticated signed URLs.
    return respond(req, { exported_at: new Date().toISOString(), data: result });
  } catch (e) {
    const auth = /autorizado|inativo/.test((e as Error).message);
    return respond(
      req,
      { error: auth ? 'Acesso não autorizado.' : 'Não foi possível concluir a operação.' },
      auth ? 401 : 500,
    );
  }
});
