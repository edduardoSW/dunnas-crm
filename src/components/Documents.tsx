import { useEffect, useRef, useState } from 'react';
import {
  FileText,
  Upload,
  Download,
  ZoomIn,
  ZoomOut,
  Maximize,
  History,
  Image as ImageIcon,
  Loader2,
} from 'lucide-react';
import { toast } from 'sonner';
import { useCRM } from '../hooks/useCRM';
import { uploadDocument, signedFile } from '../services/repository';
import { putDemoFile, getDemoFile } from '../services/demoFiles';
import { supabase } from '../services/supabase';
import { validateUpload } from '../lib/rules';
import { day } from '../lib/utils';
import type { RecordRow } from '../types';
import { Button } from './ui/button';
import { Dialog } from './ui/dialog';
import { Badge, Empty } from './EntityTable';
export function Documents({ projectId, quoteId,roomId,installationId,ticketId }: { projectId: string; quoteId?: string;roomId?:string;installationId?:string;ticketId?:string }) {
  const { db, demo, profile, setDb, refresh } = useCRM();
  const [upload, setUpload] = useState<string | null | false>(false),
    [viewer, setViewer] = useState<RecordRow | null>(null),
    [history, setHistory] = useState<string | null>(null),
    [busy, setBusy] = useState(false);
  const documents = db.project_documents.filter(
    (d) => d.project_id === projectId && (!quoteId || d.quote_id === quoteId)&&(!roomId||d.room_id===roomId)&&(!installationId||d.installation_id===installationId)&&(!ticketId||d.ticket_id===ticketId),
  );
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget),
      file = form.get('file') as File;
    setBusy(true);
    try {
      validateUpload(file);
      if (!file.size) throw new Error('Selecione um arquivo.');
      const name = String(form.get('name') || file.name),
        category = String(form.get('category')),
        description = String(form.get('description') || '');
      if (demo) {
        const documentId = upload || crypto.randomUUID(),
          versionId = crypto.randomUUID();
        await putDemoFile(versionId, file);
        setDb((prev) => ({
          ...prev,
          project_documents: upload
            ? prev.project_documents
            : [
                {
                  id: documentId,
                  created_at: new Date().toISOString(),
                  name,
                  project_id: projectId,
                  quote_id: quoteId,room_id:roomId||String(form.get('room_id')||'')||null,installation_id:installationId,ticket_id:ticketId,
                  category,
                },
                ...prev.project_documents,
              ],
          document_versions: [
            {
              id: versionId,
              created_at: new Date().toISOString(),
              document_id: documentId,
              name,
              version:
                prev.document_versions.filter((v) => v.document_id === documentId).length + 1,
              path: versionId,
              mime: file.type,
              size: file.size,
              description,
              approval: 'Pendente',
              uploaded_by: profile?.id,
            },
            ...prev.document_versions,
          ],
        }));
      } else {
        const documentId=await uploadDocument(
          file,
          projectId,
          quoteId || null,
          name,
          category,
          description,
          upload || undefined,
        );
        const metadata={room_id:roomId||String(form.get('room_id')||'')||null,installation_id:installationId||null,ticket_id:ticketId||null};if(!upload){const updated=await supabase!.from('project_documents').update(metadata).eq('id',documentId);if(updated.error)throw updated.error;}
        await refresh();
      }
      setUpload(false);
      toast.success('Arquivo e versão salvos.');
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function approve(v: RecordRow, status: string) {
    try {
      if (demo)
        setDb((prev) => ({
          ...prev,
          document_versions: prev.document_versions.map((r) =>
            r.id === v.id ? { ...r, approval: status } : r,
          ),
        }));
      else {
        const { error } = await supabase!.rpc('approve_document', {
          p_version: v.id,
          p_status: status,
        });
        if (error) throw error;
        await refresh();
      }
      toast.success('Status de aprovação atualizado.');
    } catch (e) {
      toast.error((e as Error).message);
    }
  }
  return (
    <section>
      <div className="section-toolbar">
        <div>
          <h3>Central de documentos</h3>
          <p className="muted">PDF, imagens e arquivos técnicos · até 20 MB</p>
        </div>
        <Button size="sm" onClick={() => setUpload(null)}>
          <Upload size={16} />
          Adicionar arquivo
        </Button>
      </div>
      {documents.length ? (
        <div className="document-grid">
          {documents.map((d) => {
            const versions = db.document_versions
                .filter((v) => v.document_id === d.id)
                .sort((a, b) => b.version - a.version),
              last = versions[0];
            return (
              <div className="document-card" key={d.id}>
                <div className="file-icon">
                  {last?.mime.startsWith('image/') ? (
                    <ImageIcon size={26} />
                  ) : (
                    <FileText size={26} />
                  )}
                </div>
                <strong>{d.name}</strong>
                <p className="muted">
                  {d.category} · v{last?.version || 1}
                </p>
                <small>{day(last?.created_at)}</small>
                {last && <Badge>{last.approval}</Badge>}
                <div className="document-actions">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={!last}
                    onClick={() => setViewer(last)}
                  >
                    Visualizar
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Histórico de versões"
                    onClick={() => setHistory(d.id)}
                  >
                    <History size={17} />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Enviar nova versão"
                    onClick={() => setUpload(d.id)}
                  >
                    <Upload size={17} />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <Empty
          title="Plantas e documentos em um só lugar"
          text="Adicione o primeiro arquivo deste projeto. Cada atualização preserva a versão anterior."
        />
      )}
      {upload !== false && (
        <Dialog
          open
          onOpenChange={(o) => !o && !busy && setUpload(false)}
          title={upload ? 'Adicionar nova versão' : 'Adicionar documento'}
          description="Os arquivos de produção ficam em armazenamento privado."
        >
          <form onSubmit={submit}>
            <div className="form-grid">
              <label className="field">
                <span>Nome do documento</span>
                <input
                  name="name"
                  required
                  defaultValue={db.project_documents.find((d) => d.id === upload)?.name}
                />
              </label>
              <label className="field">
                <span>Categoria</span>
                <select name="category">
                  {[
                    'Planta baixa',
                    'Projeto arquitetônico',
                    'Fotografia',
                    'Croqui',
                    'Medição',
                    'Renderização 3D',
                    'Referência visual',
                    'Proposta comercial',
                    'Aprovação',
                    'Arquivo técnico',
                  ].map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
              {!upload&&!roomId&&<label className="field"><span>Ambiente</span><select name="room_id"><option value="">Projeto completo</option>{db.project_rooms.filter(r=>r.project_id===projectId).map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>}
              <label className="field full upload-field">
                <Upload />
                <span>Selecione o arquivo</span>
                <input
                  name="file"
                  type="file"
                  required
                  accept=".pdf,.png,.jpg,.jpeg,.webp,.dwg,.dxf,.skp,.zip"
                />
              </label>
              <label className="field full">
                <span>Descrição das alterações</span>
                <textarea name="description" required={!!upload} />
              </label>
            </div>
            <div className="dialog-footer">
              <Button type="submit" disabled={busy}>
                {busy && <Loader2 size={16} className="spin" />}Salvar arquivo
              </Button>
            </div>
          </form>
        </Dialog>
      )}
      {history && (
        <Dialog
          open
          onOpenChange={(o) => !o && setHistory(null)}
          title="Histórico de versões"
          description="As versões anteriores são preservadas."
        >
          <div className="version-list">
            {db.document_versions
              .filter((v) => v.document_id === history)
              .sort((a, b) => b.version - a.version)
              .map((v) => (
                <div key={v.id}>
                  <div>
                    <strong>Versão {v.version}</strong>
                    <p>{v.description || 'Sem descrição'}</p>
                    <small>
                      {day(v.created_at)} · {db.profiles.find((p) => p.id === v.uploaded_by)?.name}
                    </small>
                  </div>
                  <select
                    aria-label={`Aprovação da versão ${v.version}`}
                    value={v.approval}
                    onChange={(e) => void approve(v, e.target.value)}
                  >
                    {['Pendente', 'Aprovado', 'Recusado'].map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setHistory(null);
                      setViewer(v);
                    }}
                  >
                    Abrir
                  </Button>
                </div>
              ))}
          </div>
        </Dialog>
      )}
      {viewer && <FileViewer version={viewer} onClose={() => setViewer(null)} />}
    </section>
  );
}
function FileViewer({ version, onClose }: { version: RecordRow; onClose: () => void }) {
  const { demo } = useCRM();
  const [url, setUrl] = useState(''),
    [error, setError] = useState(''),
    [zoom, setZoom] = useState(100),
    [page, setPage] = useState(1);
  const container = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let alive = true,
      objectUrl = '';
    (async () => {
      try {
        const u = demo
          ? (objectUrl = URL.createObjectURL(await getDemoFile(version.path)))
          : await signedFile(version.path);
        if (alive) setUrl(u);
      } catch (e) {
        if (alive) setError((e as Error).message);
      }
    })();
    return () => {
      alive = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [version.path, demo]);
  async function download() {
    try {
      const blob = demo
        ? await getDemoFile(version.path)
        : await fetch(url).then((r) => {
            if (!r.ok) throw new Error('Link expirado. Reabra o documento.');
            return r.blob();
          });
      const u = URL.createObjectURL(blob),
        a = document.createElement('a');
      a.href = u;
      a.download = `${version.name || 'documento'}.${version.path.split('.').pop()?.length < 8 ? version.path.split('.').pop() : version.mime === 'application/pdf' ? 'pdf' : version.mime.split('/')[1] || 'bin'}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(u), 1000);
    } catch (e) {
      toast.error((e as Error).message);
    }
  }
  return (
    <Dialog
      open
      wide
      onOpenChange={(o) => !o && onClose()}
      title={version.name || 'Documento'}
      description={`Versão ${version.version} · ${day(version.created_at)} · ${version.approval}`}
    >
      <div className="viewer" ref={container}>
        <div className="viewer-toolbar"><Button variant="outline" disabled={!url} onClick={()=>window.open(url,'_blank','noopener,noreferrer')}>Abrir para imprimir</Button><Button variant="outline" disabled={!url||demo} onClick={async()=>{try{const fresh=await signedFile(version.path);await navigator.clipboard.writeText(fresh);toast.success('Link copiado. Acesso temporário por 5 minutos.');}catch{toast.error('Não foi possível copiar o link.');}}}>Copiar link temporário</Button>
          <Button
            variant="outline"
            size="icon"
            aria-label="Diminuir zoom"
            onClick={() => setZoom(Math.max(25, zoom - 25))}
          >
            <ZoomOut size={16} />
          </Button>
          <span>{zoom}%</span>
          <Button
            variant="outline"
            size="icon"
            aria-label="Aumentar zoom"
            onClick={() => setZoom(Math.min(300, zoom + 25))}
          >
            <ZoomIn size={16} />
          </Button>
          {version.mime === 'application/pdf' && (
            <label>
              Página{' '}
              <input
                type="number"
                aria-label="Página do PDF"
                min={1}
                value={page}
                onChange={(e) => setPage(Math.max(1, Number(e.target.value)))}
              />
            </label>
          )}
          <Button
            variant="outline"
            size="icon"
            aria-label="Tela cheia"
            onClick={() =>
              container.current
                ?.requestFullscreen()
                .catch(() => toast.error('Tela cheia indisponível neste navegador.'))
            }
          >
            <Maximize size={16} />
          </Button>
          <Button variant="outline" size="sm" disabled={!url} onClick={download}>
            <Download size={16} />
            Download
          </Button>
        </div>
        {error ? (
          <p className="error">{error}</p>
        ) : !url ? (
          <div className="skeleton tall" />
        ) : version.mime === 'application/pdf' ? (
          <iframe
            title="Visualizador de PDF"
            src={`${url}#page=${page}&zoom=${zoom}`}
            className="pdf-frame"
          />
        ) : version.mime.startsWith('image/') ? (
          <div className="image-viewer">
            <img
              alt={version.name || 'Documento do projeto'}
              src={url}
              style={{ width: `${zoom}%`, maxWidth: 'none' }}
            />
          </div>
        ) : (
          <Empty
            title="Arquivo técnico"
            text="Este formato pode ser baixado e aberto no software apropriado."
          />
        )}
      </div>
    </Dialog>
  );
}
