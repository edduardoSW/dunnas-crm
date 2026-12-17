# Plano de migração futura para Hostinger/MySQL

**Status:** planejamento; nenhuma migração ou contratação foi executada.

## 1. Compatibilidade preliminar

O frontend Vite produz uma SPA estática e é o componente mais portátil. A documentação atual da Hostinger informa suporte a Node.js web apps em planos Web/Cloud e lista React/Vite entre os presets ([opções Node.js](https://www.hostinger.com/support/node-js-hosting-options-at-hostinger/), [deploy Node.js](https://www.hostinger.com/support/how-to-deploy-a-nodejs-website-in-hostinger/)). Isso não comprova o plano, limites ou configuração contratados pela EJUVV.

O ponto bloqueador é o backend atual: o sistema depende de PostgreSQL, RLS, Supabase Auth, Supabase Storage, RPCs, Edge Functions, secrets, OAuth callback, webhooks e jobs. O destino informado é MySQL na Hostinger. Isso exige uma migração de aplicação e dados, não apenas mudança de DNS: RLS, `auth.uid()`, PL/pgSQL, extensões, `tstzrange`, exclusão por faixa, triggers e RPCs precisam de equivalentes ou ser movidos para a camada de aplicação. A documentação da Hostinger informa que PostgreSQL não é hospedado nos planos Web/Cloud e que MySQL é o banco disponível nesses planos ([bancos e ferramentas](https://www.hostinger.com/support/which-databases-and-data-tools-are-supported-at-hostinger/)).

Planos Web/Cloud também têm limite de 120 segundos, não suportam WebSockets de entrada nem workers sempre ativos ([limites Node.js](https://www.hostinger.com/support/hostinger-node-js-limits-for-web-and-cloud-plans/)). Portanto, webhooks e processamento assíncrono precisam ser validados como requests curtos/cron suportado ou permanecer em provedor externo. Não presumir Edge Functions, filas, cron, SMTP transacional, OAuth callback irrestrito ou storage compatível.

## 2. Matriz de validação obrigatória

| Componente | Necessidade atual | Pergunta para o plano Hostinger | Critério sem VPS |
|---|---|---|---|
| Frontend | Vite `dist`, SPA fallback, env públicas | Node/static deploy e rewrite funcionam? | Pode migrar |
| Backend | APIs, casos de uso, webhooks | Processo Node persistente, timeout e rotas HTTPS? | Prova com health check |
| Banco | PostgreSQL, RLS, RPC, extensões | MySQL, charset/collation, TLS, conexões, backups e limites? | Adaptador MySQL + autorização na aplicação |
| Auth | sessão, recovery, convite, OAuth | Pode manter Supabase Auth e redirect? | Adaptador; não trocar sem plano |
| Storage | privado, URLs assinadas, 20 MB | S3-compatible ou API privada, lifecycle e CORS? | Adaptador + teste de download |
| Webhooks | Google, intake, WhatsApp | URL pública, TLS, timeout, retry e logs? | Endpoint curto/idempotente |
| Jobs | sync, limpeza, privacy, outbox | cron/queue confiável? | cron externo ou provider atual |
| Segredos | env backend e rotação | secret manager e env separadas? | nunca no bundle |
| Email | recovery/convites | SMTP transacional e limites? | provedor SMTP dedicado |
| Observabilidade | logs e auditoria | retenção, exportação e alertas? | monitoramento externo se necessário |
| DNS/TLS | domínio por produto/tenant | wildcard, certificados e redirects? | comprovar com domínio de teste |

## 3. Estratégia recomendada de portabilidade

1. Fazer o frontend depender de APIs/portas próprias, não de `supabase.from`, `.storage` ou `.functions.invoke` diretamente.
2. Manter o domínio e contratos de dados portáveis; SQL específico deve ficar em adaptadores PostgreSQL/MySQL separados. Não depender de schemas internos `auth`/`storage` fora do adaptador Supabase.
3. Manter arquivos em uma interface de objetos; registrar `provider`, `bucket`, `object_key`, hash, tamanho e mime no banco.
4. Manter tokens de integração cifrados com uma chave controlada pela aplicação e metadados de provider; nunca depender de mecanismo exclusivo para recuperar segredo.
5. Isolar jobs e webhooks por idempotency key e tabela outbox/inbox; permitir execução via cron, endpoint ou worker externo.
6. Exportar dados em formato versionado (CSV/JSONL + manifest + hashes) e arquivos por prefixo, sem depender de dump proprietário para restauração lógica.

## 4. Fases de migração futura

### A. Preparação

- Congelar versão e janela; inventariar linhas, constraints, sequences, funções, extensões, buckets, objetos, Auth users, secrets e callbacks.
- Obter backup lógico do PostgreSQL, export de Auth e inventário de Storage.
- Criar matriz de conversão de tipos, índices, constraints, triggers, funções, RPCs e regras de concorrência.
- Criar ambiente Hostinger de prova, sem dados reais, e registrar limites.

### B. Banco PostgreSQL → MySQL

- Criar o schema MySQL por migrations próprias; não executar diretamente as migrations PostgreSQL.
- Converter UUID, `timestamptz`, numeric, boolean, JSON, índices parciais, constraints e chaves compostas com decisão registrada.
- Reimplementar funções, triggers, RPCs e conflitos de agenda em MySQL ou no backend; não assumir que `auth.uid()` ou RLS existem no destino.
- Enviar `tenant_id` resolvido pelo backend em toda consulta e operação; bloquear alteração de tenant.
- Comparar contagens por tenant, chaves, uniques, órfãos, timestamps, JSON, valores monetários, auditoria e vínculos.
- Executar testes de isolamento, carga e transações.

### C. Autenticação

- Preferir manter Auth externo inicialmente.
- Se trocar, mapear usuários por ID estável, email normalizado, status, memberships, papéis e recovery; senhas não devem ser exportadas em claro.
- Forçar reset de senha se o novo provedor não aceitar hash compatível; validar convites, logout, refresh, MFA e OAuth.

### D. Storage

- Copiar objetos para destino compatível, verificando hash/tamanho/mime e manifest.
- Atualizar apenas o adaptador/provider; preservar `object_key` lógico.
- Testar URLs assinadas, expiração, remoção, CORS, limites e restauração.

### E. Backend, webhooks e frontend

- Publicar backend portável em staging; configurar env/segredos por ambiente.
- Registrar novamente callbacks Google/WhatsApp e validar assinatura, timeout, retry e idempotência.
- Publicar `dist`, fallback SPA, headers, domínio e health check.
- Rodar smoke tests de login, CRUD, upload, PDF, agenda, integração, IA, exportação e privacidade.

## 5. Backup, restauração e reversão

- Backup automático diário, retenção definida por contrato e cópia fora do provedor; backup antes/depois de migration.
- Testar restauração mensal em ambiente isolado, incluindo banco + manifest de Storage + configuração versionada. Medir RPO/RTO reais, sem inventá-los.
- Toda migração usa cutover com freeze de escrita ou replicação/dupla escrita explicitamente testada; não fazer cópia única e apontar DNS sem reconciliação.
- Validar: contagem por tabela/tenant, somas de negócio, referências, status de memberships, objetos, hashes, permissions, webhooks pendentes e auditoria.
- Reversão: manter origem intacta e disponível, TTL DNS baixo previamente, janela de retorno, restauração do backend anterior e reprocessamento/descartar eventos por idempotency key.
- Após cutover, monitorar erros e divergências antes de descomissionar Supabase. Descomissionamento somente com aceite formal e backup final.

## 6. Gate de decisão

Não migrar dados para MySQL se a prova não comprovar paridade funcional, isolamento entre tenants, backup/restauração, performance e integridade. Durante a preparação, manter Supabase como origem de homologação e, se necessário, publicar frontend/backend na Hostinger mantendo PostgreSQL/Auth/Storage gerenciados externamente. O cutover final só ocorre após aceite formal da matriz de conversão e dos testes de reversão.
