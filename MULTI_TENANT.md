# Multi-tenant

Usuário de tenant recebe contexto por `set_active_tenant` somente se tiver membership ativa. Dados comerciais, integrações, consumo, chatbot, automações e experiência publicada são filtrados por tenant/RLS. Platform admin gerencia catálogo e metadados sem carregar dados comerciais do CRM.

Não reutilizar IDs, tokens, Storage paths ou contextos entre empresas. Toda nova tabela deve conter `tenant_id`, policy restritiva e teste negativo entre dois tenants.
