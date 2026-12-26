# Handoff da Sprint 0 — SaaS EJUVV

## Estado validado

- Aplicação: Supabase + Vercel, sem migração de infraestrutura.
- Rota administrativa: `/admin`, autorizada pelo RPC `is_platform_admin()` no servidor.
- Multi-tenancy: `current_tenant_id()`, memberships e RLS; operações de plataforma usam RPCs `SECURITY DEFINER` com `search_path=public`.
- Catálogo comercial: planos, preços, assinaturas, pagamentos manuais, histórico, add-ons, entitlements e overrides por empresa.
- Onboarding: empresa, perfil empresarial, plano, checklist, identidade visual em rascunho/publicada, limites e convite persistido do primeiro administrador.
- Integrações: contratos por tenant, eventos, webhooks idempotentes, consumo/custos e RPC administrativo auditado para ativar/desativar configurações.

## Procedimento do primeiro Super Admin

1. Criar ou confirmar o usuário no Supabase Auth por um canal administrativo seguro.
2. Confirmar o UUID e o e-mail com o responsável da EJUVV.
3. Inserir o vínculo em `platform_memberships` com `role = 'platform_admin'` usando sessão administrativa protegida, nunca pelo cliente anônimo.
4. Acessar `/admin` e validar empresas, planos, operações e logs.

Não promover usuários demo, não reutilizar credenciais e não registrar segredos em `tenant_integrations.config`. Integrações devem referenciar um segredo por `secret_ref`.

## Matriz resumida

| Área | Situação | Evidência |
| --- | --- | --- |
| Planos, limites e feature flags | Implementada e validada | Testes de banco, RPCs de enforcement |
| Assinaturas e financeiro | Implementada e validada | `platform_finance_summary`, pagamentos persistidos |
| Onboarding e personalização | Implementada e validada | RPCs, checklist, publicação de experiência |
| RBAC e isolamento | Implementada e validada | Testes negativos de RLS e tenant |
| Suporte, monitoramento e auditoria | Implementada e validada | Tabelas, RPCs e eventos persistidos |
| Integrações externas reais | Parcial | Contratos, idempotência e observabilidade prontas; homologação depende de credenciais |
| WhatsApp/Gemini/Google em produção | Pendente de homologação | Não há credenciais reais autorizadas |
| Primeiro Super Admin real | Pendente manual | Não existe identidade autenticada autorizada no ambiente atual |

## Comandos de transferência

```text
npm run lint
npm test -- --run
npm run test:db
npm run build
npx supabase migration list --remote=jctarkvyfvpexejvutdb
```

## Próximos passos

- Cadastrar o primeiro Super Admin real e validar login autenticado em produção.
- Homologar cada provedor externo com secrets gerenciados e ambiente de teste controlado.
- Adicionar observabilidade de disponibilidade por provedor após as credenciais serem fornecidas.
- Avaliar migração futura para Hostinger/MySQL somente após plano de compatibilidade e sem alterar o ambiente da Sprint 0.
