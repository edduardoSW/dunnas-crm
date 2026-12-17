# Database

As migrations `202612160001` a `202612160005` adicionam tenancy, control plane, comercial, onboarding/experiência e observabilidade. Tabelas de configuração/consumo possuem `tenant_id`, RLS e índices/constraints de idempotência.

Funções críticas: `current_tenant_id`, `is_platform_admin`, `consume_tenant_usage`, `record_saas_usage`, `accept_integration_webhook`, `claim_automation_execution` e RPCs administrativas. O harness `scripts/test-database.mjs` executa as migrations em PGlite; isso não substitui homologação no Supabase real.
