# Matriz RBAC da Etapa 2

| Capacidade | platform_admin | support_readonly | tenant_admin | seller | member |
|---|---:|---:|---:|---:|---:|
| Ver tenants da plataforma | Sim | Sim | Não | Não | Não |
| Administrar memberships do tenant | Plataforma | Não | Próprio tenant | Não | Não |
| Ver dados comerciais | Não implícito | Não | Próprio tenant | Próprio tenant/escopo vendedor | Próprio tenant, conforme policy |
| Alterar configurações comerciais | Plataforma por fluxo auditado | Não | Próprio tenant | Não | Não |
| Excluir registros comerciais | Não implícito | Não | Próprio tenant | Conforme policies existentes | Não |
| Trocar tenant | Somente membership existente | Somente membership existente | Membership existente | Membership existente | Membership existente |
| Gerenciar plataforma | Sim | Leitura limitada | Não | Não | Não |

## Decisões

1. Papel de plataforma não concede acesso comercial automaticamente.
2. Papel do tenant é resolvido no banco a partir do usuário autenticado e da membership.
3. A interface oculta páginas administrativas para vendedores, mas isso é somente UX; RLS e policies de vendedor são a autoridade.
4. O `profiles.role` legado é mantido como compatibilidade e projetado para `tenant_admin`/`seller` no carregamento do CRM.
5. Convites, múltiplas memberships visuais, superadmin UI e suporte com acesso excepcional permanecem pendentes.
- O painel administrativo central Ã© exclusivo de `platform_admin`. Esse papel administra tenants, memberships, status e auditoria/agregados, sem acesso implÃ­cito a dados comerciais; papÃ©is de tenant nÃ£o executam suas RPCs.
