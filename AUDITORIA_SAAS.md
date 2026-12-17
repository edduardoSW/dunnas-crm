# Auditoria técnica — Dunnas CRM para SaaS multi-tenant

**Data da auditoria:** 16/12/2026  
**Escopo:** repositório local, sem alteração de banco de produção, sem deploy e sem migração.

## 1. Diagnóstico executivo

O repositório é um CRM web funcional em React 19 + TypeScript + Vite, com persistência principal em Supabase/PostgreSQL e publicação preparada para Vercel. A base é reaproveitável para um SaaS, especialmente os módulos comerciais, agenda, documentos, pós-venda, relatórios e trilhas de auditoria.

O sistema, porém, ainda é **single-tenant**. As tabelas não possuem `tenant_id`/`organization_id`; as políticas RLS liberam dados comerciais para qualquer perfil ativo da mesma base. O papel atual é apenas `admin` ou `attendant`, e o administrador significa administrador da Dunnas, não operador da plataforma EJUVV. A comercialização exige primeiro uma camada de organização, associação usuário-empresa, escopos e configuração por cliente.

Há acoplamento relevante ao Supabase: cliente JS direto no frontend, consultas genéricas a tabelas, RPCs, RLS, Storage, Auth, Edge Functions e tabelas auxiliares. A futura troca para MySQL não será apenas migração de hospedagem: exigirá reescrita de SQL, funções, triggers, constraints, controle de autorização e testes. A Vercel está restrita ao build/hosting de SPA e pode ser substituída com menor esforço, desde que o frontend permaneça estático.

## 2. Evidências do repositório

- `package.json`: React 19, TypeScript 5.9, Vite 7, `@supabase/supabase-js`, Vitest, ESLint e PGlite.
- `src/pages`: Dashboard, Pipeline, Operations, Calendar e módulos de negócio.
- `src/components`: formulários/tabelas genéricos, documentos, propostas PDF, calendário, inbox, IA e inteligência de aquisição.
- `src/services/repository.ts`: leitura paginada de todas as entidades, upsert/delete, upload para bucket, URLs assinadas, RPC de versão e invocação de Edge Function.
- `src/hooks/useCRM.tsx`: sessão, carregamento global, modo demo e persistência.
- `supabase/migrations`: 29 migrations, incluindo esquema core, operações, privacidade, calendário, IA, inbox, Google Calendar e escopo de vendedor.
- `supabase/functions`: `commercial-assistant`, `commercial-insights`, `ai-workbench`, `demo-ai`, `landing-intake`, `customer-privacy`, `whatsapp-cloud`, `google-calendar` e callback OAuth.
- `vercel.json`: `npm run build`, saída `dist`, rewrite SPA e cabeçalhos básicos.
- `.env.example`: URL/chave pública Supabase, flag de demo e parâmetros Gemini; credenciais privadas são esperadas nos secrets do backend.

## 3. Estado do Git

No início da auditoria:

```text
## main...origin/main
 M supabase/functions/_shared/google.ts
 M supabase/functions/google-calendar/index.ts
```

Essas alterações locais pré-existentes foram preservadas. Os quatro documentos desta auditoria são novas alterações desta etapa. Não foi usado `reset`, checkout destrutivo ou limpeza do worktree.

## 4. Funcionalidades e reaproveitamento

| Área atual | Situação | Reaproveitamento SaaS |
|---|---|---|
| Clientes, leads, imóveis, negócios e pipeline | Implementada | Alto; adicionar organização, escopos e configuração por tenant |
| Projetos, ambientes, medidas e referências | Implementada | Alto; manter modelo e incluir tenant nas raízes |
| Orçamentos, itens, snapshots e PDF | Implementada | Alto; separar regras/modelos por empresa |
| Agenda, conflitos e Google Calendar/Meet | Implementada com Edge Functions | Médio; mover para adaptador de integração e credenciais por tenant/usuário |
| Follow-up, templates e pós-venda | Implementada | Alto; templates e regras devem ser tenant-scoped |
| Documentos e versões | Implementada com bucket privado | Alto; caminho e autorização devem incluir tenant e validação server-side |
| IA/Gemini | Implementada no backend Supabase | Médio; criar porta de IA, orçamento por tenant e isolamento de prompts |
| WhatsApp | Link/manual e função Cloud em código | Médio; provedor, número e webhook devem ser configuração do tenant |
| Landing intake | Contrato documentado | Médio; segredo e destino devem ser por tenant/campanha |
| Demo local | Implementada em localStorage/IndexedDB | Apenas demonstração; não misturar com dados SaaS |

Não há no repositório ERP de produção, estoque, CAD/renderização, modelagem 3D ou envio automático de WhatsApp. Essas ausências não devem ser tratadas como funcionalidades existentes.

## 5. Autenticação, permissões e dados

Auth é o Supabase Auth. Um trigger cria `profiles` inativo para cada `auth.users`; o primeiro administrador é promovido manualmente. `current_role()` consulta o perfil ativo. RLS protege as tabelas contra visitantes e contas inativas e limita exclusões/configurações a `admin`.

O problema estrutural para SaaS é que as políticas usam apenas “perfil ativo”/“papel” e não uma empresa. Além disso, `profiles` referencia diretamente `auth.users`, não existe membership, convite, SSO, superadmin EJUVV ou seleção de tenant. Algumas migrações posteriores adicionam escopo de vendedor, mas ainda não criam isolamento entre empresas.

O esquema contém clientes, leads, negócios, projetos, ambientes, medições, referências, quotes, agenda, follow-ups, campanhas, configurações, perfis, documentos/versionamento, auditoria, IA e integrações. A maioria das tabelas depende de raízes como `customers`, `projects` ou `profiles`; o `tenant_id` deverá ser adicionado nas raízes e, por segurança e indexação, também nas tabelas operacionais.

## 6. Segurança e débitos técnicos prioritários

1. **Risco crítico de cross-tenant futuro:** adicionar uma coluna sem reescrever todas as policies não cria isolamento. A regra deve comparar `tenant_id` com membership ativo e bloquear alteração de tenant.
2. **RLS atual é global por base:** adequado a uma única empresa, inadequado para comercialização.
3. **Frontend acessa tabelas diretamente:** espalha detalhes do provedor e dificulta trocar backend, versionar contratos e aplicar autorização contextual.
4. **`fetchDatabase` carrega muitas entidades em memória:** custo, latência e superfície de dados crescem por tenant; migrar gradualmente para consultas por módulo/paginação.
5. **Upload recebe `projectId` do cliente:** a policy atual valida existência do projeto, mas o desenho SaaS precisa validar pertencimento do projeto ao tenant e autorização do usuário no backend/RLS.
6. **Configuração da empresa está em linhas globais:** `settings`, `pipeline_stages`, `business_profile`, templates e regras precisam de chave por tenant.
7. **Integrações externas:** tokens Google são cifrados em banco, mas o modelo deve incluir tenant, consentimento, rotação, revogação e auditoria. Segredos nunca devem ir para variáveis `VITE_`.
8. **Testes de integração são limitados:** o teste de banco usa PGlite/stubs, não comprova Auth, Storage, OAuth, Edge Functions ou webhooks reais.
9. **Build no diretório sincronizado:** o Vite não concluiu neste ambiente; validar em diretório local não sincronizado/CI antes de aceitar a entrega.
10. **Codificação textual inconsistente:** alguns arquivos exibem caracteres acentuados corrompidos no terminal; deve ser verificado no editor/CI e padronizado em UTF-8.

## 7. Verificações executadas

Resultados reais desta etapa:

| Comando | Resultado |
|---|---|
| `npm.cmd run lint` | **Passou**, sem saída de erro, exit code 0 |
| `npm.cmd run build` no sandbox | **Falhou**: esbuild não conseguiu ler diretório pai e resolver `vite.config.ts` |
| `npm.cmd run build` autorizado | Vite iniciou (`transforming...`), mas não concluiu no diretório OneDrive; execução interrompida após ficar sem progresso |
| `npm.cmd test` no sandbox | **Falhou ao iniciar**: esbuild não resolveu `vite.config.ts` por acesso ao diretório |
| `npm.cmd run test:db` | Migrations aplicadas; depois **falhou** no cenário autenticado ao inserir `customers` por política RLS |

O teste de banco chegou a aplicar as migrations de `202612010001_core.sql` até `202612040007_google_calendar_events.sql`, passou nos cenários “anonymous has no customer access” e “inactive profile has no commercial access”, e falhou antes dos demais cenários. Não há base para declarar a suíte completa aprovada.

## 8. Dependências específicas da Dunnas

Textos de marca, logo, domínio, Instagram, mensagens e defaults citam Dunnas diretamente em `App.tsx`, entidades/demo, aquisição, templates SQL, propostas e calendário. A substituição deve ocorrer por configuração tenant-scoped, catálogo de mensagens inicial por tenant e identidade configurável. O núcleo funcional não precisa ser reescrito.

## 9. Impacto específico do destino MySQL

O esquema atual usa recursos PostgreSQL que não possuem equivalência automática no MySQL: `auth.uid()`, RLS, `security definer`, `pgcrypto`, `btree_gist`, exclusão por faixa `tstzrange`, RPCs PL/pgSQL, triggers e o schema interno `storage`. O desenho deve manter essas capacidades atrás de portas e implementar equivalentes MySQL de forma explícita. IDs UUID, timestamps, JSON, índices, constraints, concorrência de agenda e auditoria precisam de uma matriz de equivalência e testes de paridade.

O Supabase/PostgreSQL continuará sendo a referência de desenvolvimento/homologação até existir um ambiente MySQL de prova. Não se deve executar uma conversão direta de dump SQL como estratégia de migração.

## 10. Conclusão e pré-requisitos

Antes de iniciar a implementação multi-tenant: decidir modelo de isolamento (PostgreSQL/RLS agora e autorização equivalente na aplicação para MySQL), definir papéis EJUVV/tenant, criar matriz de autorização, inventariar dados Dunnas, aprovar slug/domínios, definir política de retenção/LGPD, confirmar ambientes Supabase e MySQL de prova e corrigir o harness de teste RLS. Nenhuma migration de produção deve ser aplicada antes de backup, ensaio e teste de cross-tenant negativo.
