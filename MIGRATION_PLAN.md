# Migration plan

Não migrar nesta Sprint 0. Futuramente: backup/restore em ambiente isolado; exportar PostgreSQL e Storage; converter UUID/JSON/timestamps/constraints/triggers/RLS para MySQL + autorização na aplicação; migrar Auth por fluxo de convite/reset; migrar arquivos; validar contagens, hashes, relacionamentos, RLS-equivalente, webhooks e rollback.

Dependências PostgreSQL que exigem adaptação: RLS, funções PL/pgSQL, triggers, `jsonb`, tipos/índices parciais e Storage integrado. Preservar Supabase durante cutover ou usar serviços gerenciados equivalentes sem VPS.
