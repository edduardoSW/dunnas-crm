# Roadmap incremental para SaaS

## Princípios

Preservar os módulos atuais, não alterar produção nesta etapa, entregar migrations reversíveis/ensaiadas, manter modo demo isolado e converter dependências de provedor em adaptadores antes de migrar infraestrutura.

## Fase 0 — preparação e decisões (agora)

- Aprovar tenancy compartilhado + RLS.
- Congelar inventário do esquema, integrações, jobs, buckets e variáveis por ambiente.
- Corrigir o teste de banco que falha no cenário autenticado e criar dois tenants de teste.
- Definir matriz de papéis EJUVV/tenant e requisitos LGPD/retenção.
- Executar build/testes em diretório não sincronizado e CI.

**Saída:** ADR aprovado, matriz de autorização, baseline verde e inventário assinado.

## Fase 1 — fundação de tenancy

- Criar `tenants`, memberships, papéis de plataforma, settings e usage.
- Adicionar `tenant_id` às raízes e tabelas dependentes com backfill exclusivo da Dunnas.
- Criar funções/policies RLS, FKs, índices e constraints de consistência.
- Implementar resolução de tenant e seleção segura no shell.
- Criar migração de configuração global para configuração por tenant.

**Aceite:** dois tenants sintéticos não compartilham qualquer registro, arquivo ou configuração; Dunnas mantém comportamento atual.

## Fase 2 — extração de portas

- Encapsular Auth, dados, Storage, RPC, Edge Functions e webhooks.
- Substituir chamadas diretas do frontend por casos de uso/repositórios.
- Padronizar erros, paginação, idempotência e correlation ID.
- Manter Supabase como adaptador oficial de desenvolvimento/homologação.

## Fase 3 — control plane e onboarding

- Painel EJUVV para criar/suspender tenant, plano, limites, domínio e suporte.
- Convites, memberships, troca de tenant, recuperação de acesso e trilha de auditoria.
- Provisionamento de defaults (pipeline, templates, regras, business profile) por tenant.

## Fase 4 — integrações e arquivos

- Configuração Google/Gemini/WhatsApp por tenant.
- Webhooks assinados, deduplicados e reprocessáveis.
- Prefixos de objeto por tenant, download autorizado e job de limpeza.
- Testes de expiração/revogação de tokens e falhas parciais.

## Fase 5 — hardening e comercialização

- Testes de carga por tenant, limites e quotas.
- DAST/dependency scan, revisão RLS, threat model e incidente de vazamento.
- Exportação/importação por tenant, retenção, backup e restauração testada.
- Contratos de suporte, SLA, monitoramento e runbooks.

## Fase 6 — preparação obrigatória para MySQL na Hostinger

- Confirmar o plano MySQL da Hostinger, limites de conexões, charset/collation, backups, acesso remoto e TLS.
- Criar uma matriz PostgreSQL → MySQL para tipos, UUID, JSON, timestamps, índices, constraints, triggers, funções, agenda e auditoria.
- Implementar o adaptador MySQL e migrations próprias; não converter automaticamente os arquivos SQL do Supabase.
- Reimplementar autorização tenant-scoped na aplicação e testar contra dois tenants; RLS não estará disponível como mecanismo equivalente.
- Homologar Auth, Storage, webhooks, jobs e integrações separadamente.

Durante a transição, a alternativa operacional é manter Supabase para PostgreSQL/Auth/Storage e usar a Hostinger para frontend/backend compatível. O alvo final MySQL somente deve ser aceito após paridade funcional e validação de restauração.

## Backlog técnico priorizado

| Prioridade | Item | Risco mitigado |
|---|---|---|
| P0 | Corrigir harness RLS e CI | Falso positivo de segurança |
| P0 | Modelo tenant/membership e policies | Vazamento entre clientes |
| P0 | Backfill/teste de dois tenants | Migração insegura |
| P1 | Portas de dados/Auth/Storage/integrações | Acoplamento ao Supabase |
| P1 | Configurações e mensagens por tenant | Dependência Dunnas |
| P1 | Idempotência de webhooks e jobs | Duplicidade/perda de eventos |
| P2 | Control plane EJUVV | Operação comercial |
| P2 | Quotas, observabilidade e exportação | Escala e suporte |
| P3 | Prova de migração Hostinger | Risco de fornecedor |
- Etapa 3 concluÃ­da: control plane EJUVV com shell separado, tenants, usuÃ¡rios/memberships, auditoria e estados explÃ­citos para mÃ³dulos sem fonte. Billing, onboarding, integraÃ§Ãµes e consumo ampliado ficam para a prÃ³xima etapa.
- Etapa 4 em desenvolvimento concluída no código: catálogo comercial, assinaturas manuais, limites/entitlements server-side, addons e indicadores financeiros sem dados fictícios. Gateway, cobrança automática, coortes de churn e migração MySQL permanecem pendentes.
