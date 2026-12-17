# Mapeamento multi-tenant implementado

## Escopos

- `tenants`: empresa, slug, status e fuso.
- `tenant_memberships`: vínculo usuário–empresa, papel e status.
- `platform_memberships`: papel da EJUVV separado do acesso comercial.
- `tenant_settings`: configuração por empresa.
- `user_tenant_context`: tenant ativo validado no banco, não confiado ao navegador.

## Dados tenant-scoped

Receberam `tenant_id` e índice: clientes, imóveis, leads, negociações, projetos, ambientes, medições, referências, orçamentos, agenda, follow-ups, campanhas, pós-venda, templates, pipeline, configurações, notificações, documentos, versões, auditoria, IA, catálogos, operações, parceiros, inbox e integrações de calendário/marketing.

`profiles` continua sendo identidade de usuário. A associação por empresa está em `tenant_memberships`, permitindo evolução para memberships múltiplas. Tabelas demo/anônimas e `intake_usage` não foram convertidas em dados comerciais de tenant.

## Integridade

`validate_tenant_links()` rejeita relacionamentos entre tenants para referências de cliente, projeto, imóvel, negociação, orçamento, ambiente, conversa, instalação, parceiro, campanha, agenda e documento. O tenant padrão `dunnas` é um backfill de desenvolvimento/homologação; dados reais de produção exigem plano específico.

## Contexto da aplicação

Após autenticar, o frontend lista memberships ativas, escolhe o tenant salvo somente se o usuário realmente possuir o vínculo e chama `set_active_tenant`. A sessão é então recarregada sob o contexto validado pelo banco. Trocar o valor no `localStorage` não concede acesso.

## Limites desta etapa

Não foi criado painel completo da EJUVV, onboarding, cobrança ou convite visual. O superadministrador foi modelado no banco (`platform_memberships`), mas suas telas serão entregues em etapa posterior. Novos usuários precisam ser vinculados por fluxo administrativo futuro; não são associados automaticamente a todas as empresas.

## Migração futura para MySQL

O domínio não deve depender de `auth`, `storage`, RPC ou RLS como regra de negócio. Supabase/RLS é o mecanismo atual; o adaptador MySQL deverá reproduzir a autorização na camada de aplicação e em queries tenant-scoped.
