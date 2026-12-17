# Onboarding e design system multi-tenant — Etapa 5

## Fluxo

O control plane EJUVV inicia uma empresa suspensa, cria o perfil empresarial, checklist, configuração de experiência e associação opcional ao plano. O fluxo acompanha os estados `started`, `awaiting_information`, `configuring`, `awaiting_validation`, `ready` e `active`.

A ativação é uma RPC protegida e só pode ocorrer após os itens obrigatórios do checklist estarem concluídos. O tenant continua em uma única base, com UUID próprio e RLS.

## Experiência por tenant

`tenant_experience_configs` separa `draft` de `published`. O ambiente do cliente consulta somente `published`; alterações de rascunho ficam inativas até publicação. `tenant_experience_versions` mantém histórico de versões e ações. A configuração contempla tema, logo/identidade, nome comercial, home, ordem de menu, nomenclaturas e funil.

O frontend aplica tokens CSS (`--tenant-primary`, `--tenant-secondary`, `--tenant-accent`, `--tenant-background`, `--tenant-font`) no carregamento do tenant. O fallback é a identidade EJUVV. A marca institucional “Desenvolvido pela EJUVV” permanece na prévia e pode ser aplicada à tela de acesso/rodapé.

## Segmentos

Foram cadastrados modelos reutilizáveis para marcenarias/móveis planejados, prestadores de serviços, empresas comerciais e serviços profissionais. Cada modelo é uma configuração inicial copiável; alterações posteriores são específicas do tenant.

## Direção visual

A referência oficial da EJUVV comunica “Estratégia para negócios. Experiência para o futuro.”, organização antes da construção, soluções digitais e acompanhamento do projeto. O SaaS traduz essa direção em um control plane profissional, modular e sóbrio, com verdes/olivas, superfícies claras, estados vazios e linguagem operacional, sem reproduzir o site institucional.

## Segurança e portabilidade

Somente `platform_admin` executa as RPCs de onboarding e edição. Usuários de tenant podem ler apenas a experiência publicada do próprio tenant. Logos atualmente são URLs validadas pelo editor; o armazenamento de arquivos de marca deve ser conectado ao Storage privado em etapa posterior. Nenhuma dependência de Vercel foi adicionada e a estrutura pode ser portada para MySQL por tabelas JSON/versionadas e autorização na aplicação.

## Pendências

Convites reais via Supabase Auth, upload validado de logos, restauração visual explícita, campos personalizados completos, onboarding guiado do usuário final e integrações externas permanecem etapas de aprofundamento. Não foram criados repositórios ou bancos independentes.
