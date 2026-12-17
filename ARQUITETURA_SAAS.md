# Arquitetura SaaS multi-tenant — EJUVV

## 1. Decisão arquitetural

Durante desenvolvimento/homologação, adotar **um produto, uma aplicação e um banco PostgreSQL compartilhado no Supabase**, com isolamento lógico obrigatório por `tenant_id` e RLS. O modelo de domínio, repositórios e migrations devem ser escritos para também suportar o MySQL da Hostinger, que é o destino pretendido. A EJUVV terá um plano administrativo central; cada cliente terá um tenant e seus usuários.

Supabase e Vercel ficam como infraestrutura inicial. O código deve depender de portas próprias, não de chamadas Supabase espalhadas pelo domínio:

```text
React/Vite SPA
  -> API/serviços de aplicação (contratos próprios)
     -> repositórios de domínio, identidade, objetos, jobs e integrações
        -> adaptador Supabase/PostgreSQL hoje / adaptador MySQL na Hostinger depois
```

## 2. Contextos e responsabilidades

- **Control plane EJUVV:** tenants, planos, status, limites, suporte, auditoria de plataforma e operadores EJUVV.
- **Tenant plane:** CRM, usuários da empresa, pipeline, catálogo, agenda, arquivos, IA, integrações e configurações.
- **Identity:** autenticação, sessão, recuperação, convite, MFA quando disponível; autorização fica no domínio, não apenas no frontend.
- **Data:** PostgreSQL/RLS inicialmente; camada de persistência portável para MySQL, sem depender do schema `auth`/`storage` do Supabase.
- **Object storage:** interface `put/getSignedUrl/delete/list`; bucket/prefixo por tenant.
- **Integrations:** Google, Gemini, WhatsApp e intake através de adaptadores e webhooks idempotentes.

## 3. Modelo mínimo de tenancy

Criar migrations futuras, sem aplicá-las nesta etapa, para:

- `tenants(id, slug, legal_name, display_name, status, plan_code, timezone, locale, created_at, ...)`;
- `tenant_memberships(tenant_id, user_id, role, status, created_at, ...)`, unique `(tenant_id,user_id)`;
- `platform_memberships(user_id, role)` para `platform_admin`, `support_readonly` e equivalentes;
- `tenant_settings(tenant_id, key, value_json, ...)`;
- `tenant_integrations(tenant_id, provider, status, secret_ref/ciphertext, config_json, ...)`;
- `tenant_usage_daily(tenant_id, metric, day, quantity, ...)`;
- `tenant_id` not-null nas tabelas de negócio e nas tabelas de auditoria/IA/integridade.

As tabelas atuais devem receber `tenant_id` preenchido em backfill controlado. FKs compostas ou triggers devem impedir que `project_id`, `customer_id`, `deal_id`, `profile_id` e similares cruzem tenant. Índices devem começar por `(tenant_id, ...)`; uniques globais devem virar uniques por tenant, exceto IDs e chaves explicitamente globais.

## 4. Isolamento

1. O tenant ativo é resolvido a partir da membership autorizada; nunca confiar somente em `localStorage`, slug ou header enviado pelo navegador.
2. Toda leitura/escrita exige membership ativa no tenant.
3. No Supabase, toda policy RLS usa `tenant_id = app.current_tenant_id()` ou função equivalente validada contra `tenant_memberships`. No MySQL, a mesma regra deverá ser aplicada na camada de aplicação/repositório e, quando possível, reforçada por views/procedures e credenciais de menor privilégio; MySQL não deve ser tratado como se tivesse RLS nativo equivalente ao Supabase.
4. Inserts devem exigir `new.tenant_id` igual ao tenant da sessão; updates não podem alterar `tenant_id`.
5. Operações EJUVV usam funções server-side com papel de plataforma, trilha de auditoria e escopo explícito; não conceder esse poder a usuários comuns do tenant.
6. Arquivos usam prefixo `tenants/{tenant_id}/projects/{project_id}/...`; a autorização consulta projeto e membership antes de gerar URL curta.
7. Webhooks carregam um identificador de integração/tenant obtido de segredo ou assinatura; payload repetido é idempotente por provider event ID.

## 5. Autorização proposta

| Escopo | Papéis iniciais | Responsabilidade |
|---|---|---|
| Plataforma EJUVV | platform_admin, support_readonly | tenants, suporte e operação; sem acesso implícito a conteúdo de cliente |
| Tenant | owner/admin, manager, seller, operator, viewer | configurações, equipe, comercial e leitura conforme matriz |
| Recurso | regras específicas | responsável, equipe ou acesso compartilhado, quando necessário |

Manter `profiles` como projeção de identidade durante a transição, mas mover decisão para membership + policy. O frontend deve esconder ações por UX, enquanto o backend/RLS permanece a autoridade.

## 6. Painéis

O domínio/shell comum pode ser um único SPA. Após autenticação, o usuário escolhe ou recebe o tenant autorizado.

- `/platform`: visão EJUVV, tenants, status, plano, limites, auditoria, health checks e suporte.
- `/app/:tenantSlug`: dashboard, clientes, funil, projetos, agenda, documentos, pós-venda, relatórios, configurações e integrações do cliente.

O painel de plataforma não deve consultar indiscriminadamente tabelas do tenant no navegador. Use endpoints administrativos auditados e respostas minimizadas.

## 7. Portas e adaptadores

Definir interfaces no código para `AuthPort`, `TenantPort`, `CrmRepository`, `ObjectStoragePort`, `JobPort`, `EmailPort`, `CalendarPort`, `AiPort` e `WebhookVerifier`. O adaptador Supabase pode implementar essas portas agora. O frontend não deve saber se uma operação é RPC, REST, Edge Function ou endpoint Node.

O Vite/Vercel deve servir apenas o frontend. Funções de negócio, segredos e webhooks devem ficar em uma camada backend controlada, mesmo que inicialmente executada como Edge Functions. Isso reduz o impacto de trocar o runtime.

## 8. Observabilidade e operação

Adicionar correlation ID, tenant ID não sensível, usuário, operação, latência, resultado e provider event ID aos logs. Nunca registrar tokens, chaves, conteúdo integral de documentos ou PII desnecessária. Definir métricas por tenant, limites de IA, filas pendentes, falhas de webhook, storage e jobs.

## 9. Implementação da Etapa 2

A migration `202612160001_multitenant_foundation.sql` implementa a fundação descrita neste documento: tenants, memberships, papéis de plataforma, contexto ativo, `tenant_id` nas tabelas comerciais, integridade de relacionamentos, RLS restritiva, Storage privado tenant-scoped e adaptação de auditoria/IA/privacidade. O frontend usa `src/services/tenancy.ts` para selecionar somente memberships autorizadas.

## 10. Critérios de segurança da primeira implementação

- testes negativos para leitura, insert, update, delete, Storage e RPC entre dois tenants;
- teste de alteração maliciosa de `tenant_id`;
- teste de usuário removido/inativo;
- teste de operador EJUVV sem acesso ao conteúdo por padrão;
- auditoria de convite, mudança de papel, exportação, exclusão, integração e arquivo;
- backup restaurado em ambiente isolado antes de qualquer backfill.
- O control plane EJUVV da Etapa 3 usa shell separado, selecionado por `platform_memberships.role = platform_admin`. UsuÃ¡rios de plataforma nÃ£o carregam tenant ativo nem tabelas comerciais; comandos passam por RPCs `SECURITY DEFINER` e RLS.
- O painel cobre tenants, usuÃ¡rios/memberships, auditoria e indicadores com fonte real. Billing, onboarding, custos, incidentes e catÃ¡logo central de integraÃ§Ãµes permanecem fora do escopo.
