# Sprint 0 — encerramento técnico

## Resultado

A base multi-tenant, RBAC, control plane EJUVV, planos/assinaturas, limites, onboarding, personalização e contratos de integrações estão implementados no repositório. Supabase/Vercel permanecem temporários; Hostinger/MySQL não foi executada.

## Evidências

- lint: aprovado;
- TypeScript: aprovado;
- Vitest: 17/17 testes;
- banco/RLS/integrado: 22/22 verificações em PGlite;
- build Vite: aprovado, com aviso não impeditivo de chunks maiores que 500 kB;
- `git diff --check`: aprovado.

## Classificação

- Implementada e validada: isolamento, RBAC, control plane, catálogo comercial, assinatura manual, limites, onboarding, temas publicados, idempotência de webhook, consumo e automação claim.
- Implementada, aguardando homologação: WhatsApp, Gemini, Google Calendar/Meet, Storage, webhooks reais e provedores externos.
- Parcialmente implementada: convites Auth, upload de logos, restauração visual, chatbot visual completo, execução assíncrona de automações e rateio de infraestrutura.
- Pendente: gateway/pagamentos automáticos, observabilidade externa, E2E com provedores, migração Hostinger/MySQL.
- Bloqueada por dependência externa: homologação de credenciais, quotas, contratos e planos dos provedores.

## Repasse

Começar pela homologação Supabase real e contratos de integração. Não executar migrations em produção sem backup, revisão e aprovação. Cada novo módulo deve adicionar testes cross-tenant, documentação e uma porta de adaptador.

## Auditoria de dependências

`npm audit --omit=dev` encontrou 8 vulnerabilidades transitivas (6 moderadas, 2 altas) em `exceljs`/`glob`/`unzipper`/`uuid`. A correção automática `--force` propõe downgrade incompatível de `exceljs` e não foi aplicada. O item deve ser tratado em branch própria, com testes de exportação e revisão de impacto.
