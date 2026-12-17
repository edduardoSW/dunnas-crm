# Políticas RLS implementadas

## Regra central

As tabelas comerciais mantêm suas policies de negócio existentes e recebem uma policy **RESTRICTIVE** adicional baseada em `public.tenant_member(tenant_id)`. Ser usuário ativo não basta: é necessário possuir membership ativa no tenant da linha.

## Tenant ativo

`set_active_tenant(uuid)` só grava `user_tenant_context` quando o usuário possui membership ativa e o tenant está `active`. `current_tenant_id()` revalida contexto, membership, perfil ativo e status do tenant.

## RBAC no banco

- `tenant_admin`: equivalente ao administrador comercial da empresa.
- `seller`: permanece sujeito ao escopo de vendedor existente, inclusive responsável nos registros comerciais.
- `member`: papel extensível para operação futura.
- `platform_admin`/`support_readonly`: ficam em `platform_memberships`, sem acesso comercial implícito.

`profiles` passou a ter policy restritiva que limita leitura/alteração aos membros do tenant ativo ou ao próprio usuário. `tenant_memberships` permite leitura do próprio vínculo e gestão apenas por administrador do tenant ou plataforma.

## Storage

O bucket continua privado. As policies de leitura/upload validam que a primeira pasta do objeto é um `project_id` pertencente ao tenant ativo. A remoção exige administrador do tenant ou proprietário sem versão registrada. URLs assinadas continuam sendo emitidas pelo Storage privado.

## Triggers e RPCs

Auditoria, histórico de etapas, versões de orçamento, quota de IA e exclusão de privacidade foram adaptados para propagar `tenant_id`. A exclusão de privacidade remove metadados documentais antes de apagar projetos, preservando os caminhos na fila de limpeza.

## Verificações obrigatórias antes de produção

Executar as policies em Supabase real, com dois tenants e Storage real. O PGlite cobre a lógica SQL principal, mas não substitui a homologação do gateway Auth, PostgREST, Storage, Edge Functions e webhooks.
