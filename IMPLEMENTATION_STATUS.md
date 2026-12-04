# Dunnas CRM — status da implementação

Atualizado em 03/12/2026.

## Entregue nesta etapa

- Central de atendimento com fila de pendências, filtros, distribuição entre colaboradores, vínculo ao CRM, histórico de mensagens, respostas rápidas, encerramento/reabertura e registro local/dados reais via repositório.
- Migration `202612030001_inbox_integrations.sql` com conversas, mensagens e configuração de integração WhatsApp.
- Edge Function `whatsapp-cloud` preparada para verificação de webhook, recebimento oficial da WhatsApp Business Cloud API, persistência no CRM e envio autenticado pela Graph API quando os secrets oficiais existirem.
- Origens de aquisição ampliadas para os canais solicitados, com cadastro de origens personalizadas já disponível em `lead_sources`.
- UTMs mantidas nos registros de leads e campanhas; painel de campanhas já calcula leads, contratos/vendas atribuídas, receita, conversão, CPL, CAC e ROAS a partir dos registros existentes.
- `.env.example` atualizado com os parâmetros Gemini solicitados. A chave permanece exclusivamente em Edge Functions.
- Dados demonstrativos adicionados para testar a central de atendimento sem apresentar esses registros como produção.

## Já existente e preservado

- CRM, funil, agenda, follow-ups, financeiro, catálogo, materiais, parceiros, projetos, documentos, calculadora determinística de orçamentos, versões e PDF comercial.
- IA centralizada em Edge Functions com limites, registro de tokens, validação de documentos e aprovação humana.

## Dependências externas ainda necessárias

- Aplicar as migrations no Supabase.
- Configurar secrets `GEMINI_API_KEY`, modelos Gemini, `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_APP_SECRET` e `WHATSAPP_ACCESS_TOKEN` no backend.
- Cadastrar o app Meta, número da WhatsApp Business Cloud API e URL pública do webhook.
- Dados comerciais oficiais, tabela de preços, logo e regras contratuais da Dunnas.
- Integrações SketchUp, Promob, Din e Up Mob 3 dependem de formatos/SDKs/documentação dos fornecedores; não foram simuladas.

## Validação

- TypeScript: aprovado com `npm exec tsc -- --noEmit`.
- Build Vite: a compilação TypeScript passa, mas o empacotamento foi bloqueado pelo sandbox ao resolver o caminho absoluto do `vite.config.ts`.
- Barra lateral: rolagem interna corrigida com `min-height: 0`, scrollbar visível e rodapé fixo.
- Demo: massa de dados ampliada para cobrir módulos financeiros, operacionais, catálogo, parceiros, IA e atendimento.
- Ambiente local: `.env` criado com Supabase real; credenciais Meta/Google ainda dependem de configuração externa.

## Backend remoto

- Projeto Supabase confirmado: `jctarkvyfvpexejvutdb` / Dunnas CRM.
- Migrations `202612010001` até `202612030001` aplicadas e conferidas como sincronizadas no remoto.
- Tipos gerados em `src/types/database.generated.ts`.
- Edge Functions publicadas: `landing-intake`, `whatsapp-cloud`, `ai-workbench`, `commercial-assistant`, `customer-privacy` e `google-calendar`.
- JWT obrigatório confirmado para as quatro funções privadas; intake e WhatsApp permanecem públicos apenas nos endpoints próprios, com verificação de chave/assinatura HMAC.
- Secret `GEMINI_API_KEY` presente no projeto remoto sem exposição do valor; modelos e limites Gemini configurados.
- `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` configurados no `.env` local; `VITE_ENABLE_DEMO=false`.

## Inteligência de aquisição — 03/12/2026

- Migration `202612030004_acquisition_intelligence.sql` aplicada no Supabase remoto.

## Google Calendar e análise digital — 04/12/2026

- Corrigido o bloqueio do modo demo que desabilitava o botão de conexão; a demonstração agora oferece entrada OAuth para uma conta real sem misturar dados fictícios.
- O boot prioriza sessão autenticada mesmo com `VITE_ENABLE_DEMO=true`; sem sessão, mantém a demonstração pública.
- Callback público, comandos Calendar protegidos por JWT, tokens criptografados por usuário e renovação via refresh token preservados.
- Grounding Google Search e URL Context adicionados somente à análise digital estratégica, com URLs HTTPS limitadas, fontes persistidas e cache.
- Indicadores de conversão continuam calculados pelo CRM; métricas externas não são inventadas.
- Criadas estruturas para integrações oficiais de marketing, snapshots de métricas e cache de análises estratégicas.
- RPC `acquisition_snapshot` consolida leads, qualificados, contratos e receita por canal no backend.
- Edge Function autenticada `commercial-insights` publicada; usa cache por período/hash, Gemini sob demanda e metadados reais de tokens.
- `demo-ai` publicado com análise estratégica real, cache, limite por visitante e resposta JSON do Gemini.
- Painel de inteligência adicionado em Campanhas e Origens; não dispara IA no carregamento.
- Integrações oficiais Instagram/Meta Ads/GA4/Search Console/Google Ads preparadas, aguardando credenciais e autorizações externas.
