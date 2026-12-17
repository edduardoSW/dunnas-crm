# Painel administrativo central da EJUVV

## Escopo entregue

A Etapa 3 adiciona um control plane separado do CRM de cada empresa. O painel só é carregado para usuários com registro ativo em `platform_memberships` com papel `platform_admin`.

Áreas entregues:

- visão geral com contagens reais de tenants, status, usuários ativos, planos cadastrados e consumo de IA registrado;
- cadastro e edição de empresas, suspensão e reativação, sem exclusão destrutiva;
- consulta de usuários, ativação/inativação e manutenção de vínculos, papel e status;
- consulta de logs administrativos;
- áreas preparadas para planos, consumo ampliado, integrações e configurações globais, com estados indisponíveis explícitos quando não há fonte implementada.

Não foram implementados billing, cobrança, onboarding automático, catálogo de integrações ou contabilização de custos.

## Segurança

O frontend não define autorização. As operações administrativas são RPCs `SECURITY DEFINER` protegidas por `is_platform_admin()`, e as leituras de perfis, tenants, memberships, auditoria e resumo de uso têm RLS. O painel não consulta tabelas comerciais nem seleciona tenant ativo.

Cada alteração administrativa gera registro em `platform_audit_logs`, sem tokens, senhas ou segredos. Usuários de tenant não podem executar as RPCs do painel.

## Fonte dos indicadores

Os números exibidos são derivados do banco atual. MRR, custos, incidentes, limites e status de integrações permanecem indisponíveis até que existam tabelas e contratos de dados próprios; a interface não estima esses valores.

## Arquivos principais

- `src/pages/PlatformAdmin.tsx`: shell e telas do painel.
- `src/services/platformAdmin.ts`: consultas e comandos administrativos.
- `supabase/migrations/202612160002_platform_admin.sql`: schema, RLS, funções e auditoria.
- `src/hooks/useCRM.tsx` e `src/App.tsx`: seleção do shell por identidade.
