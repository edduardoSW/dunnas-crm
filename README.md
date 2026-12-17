# Dunnas CRM

CRM comercial em React e TypeScript, com backend preparado para Supabase e implantação em Vercel. O sistema conecta clientes, imóveis, negociações, projetos, ambientes, medidas, documentos, orçamentos, agenda, follow-ups e pós-venda.

**Estado da entrega:** implementação local e configuração de infraestrutura. Não há projeto Supabase, credenciais Gemini ou implantação Vercel provisionados. As integrações externas exigem a configuração abaixo e homologação no ambiente real.

## Executar localmente

Requisitos: Node.js 22.12+ e npm.

```powershell
npm ci
npm run dev
```

Abra o endereço exibido pelo Vite e escolha **Explorar demonstração**. Em desenvolvimento, a demonstração é habilitada sem configurar serviços externos. Os dados são fictícios e ficam em `localStorage`; arquivos de demonstração ficam em IndexedDB. Nenhum dado de demonstração é importado automaticamente para produção. O envio por WhatsApp e a geração Gemini ficam desativados na demonstração; modelos de mensagem permanecem utilizáveis.

```powershell
npm test
npm run test:db
npm run build
```

O teste de banco usa PostgreSQL embarcado (PGlite), com stubs dos esquemas Auth e Storage. Executa as migrations e verifica RLS, perfis inativos, escalada de permissões, duplicidade, perda obrigatória, agenda, versões, arquivos privados, limite de IA e exclusão de dados. Isso não substitui homologação dos serviços Auth, Storage e Edge Functions no Supabase real.

## Configurar o Supabase

1. Crie um projeto Supabase destinado exclusivamente à Dunnas. Guarde a senha do banco em um gerenciador de senhas.
2. Instale e autentique a CLI oficial do Supabase. No diretório deste projeto:

```powershell
supabase login
supabase link --project-ref SEU_PROJECT_REF
supabase db push
```

Alternativamente, execute os arquivos de `supabase/migrations` no SQL Editor, **em ordem de nome e uma única vez**. Não execute `scripts/generate-schema.mjs` para atualizar um banco existente: o gerador é uma ferramenta de desenvolvimento da migration inicial. Mudanças posteriores precisam de novas migrations.

3. Em Authentication, desabilite cadastro público e configure a URL do aplicativo e as URLs de redirecionamento permitidas. Ative políticas de senha forte e os limites de autenticação adequados à operação. Configure SMTP para recuperação de senha.
4. Crie o primeiro usuário no painel **Authentication → Users**. Ele receberá automaticamente um perfil inativo. Promova apenas o UUID conferido, pelo SQL Editor:

```sql
update public.profiles
set role = 'admin', active = true
where id = 'UUID_REAL_DO_USUARIO_CRIADO';
```

O aplicativo não promove usuários automaticamente. Após o primeiro administrador, crie os demais usuários em Auth e ative/defina seus perfis em **Usuários e permissões** no CRM. O último administrador ativo não pode ser desativado.

5. Copie `.env.example` para `.env.local`. Preencha a URL do projeto e a chave pública anon do Supabase. Nunca coloque a chave `service_role` ou a chave Gemini em variáveis que começam com `VITE_`.

```dotenv
VITE_SUPABASE_URL=https://SEU_PROJECT_REF.supabase.co
VITE_SUPABASE_ANON_KEY=SUA_CHAVE_PUBLICA_ANON
VITE_ENABLE_DEMO=false
```

Reinicie o Vite depois de alterar variáveis. Em produção, a demonstração é sempre desabilitada pelo código, independentemente de variáveis de ambiente.

## Configurar Edge Functions e Gemini

As funções verificam o token com `auth.getUser()` e o perfil ativo no backend. A opção `verify_jwt=false` no arquivo de configuração evita depender da validação legada do gateway; **não significa acesso anônimo à IA ou à exclusão de dados**. A integração da landing page usa segredo exclusivo entre servidores.

Configure os segredos no painel Supabase, em **Edge Functions → Secrets**:

| Segredo                 | Uso                                                                                                  |
| ----------------------- | ---------------------------------------------------------------------------------------------------- |
| `APP_ORIGINS`           | Origens exatas separadas por vírgula, por exemplo `http://127.0.0.1:5173,https://seu-crm.vercel.app` |
| `GEMINI_API_KEY`        | Chave privada da conta Google AI da empresa                                                          |
| `GEMINI_MODEL`          | Identificador do modelo habilitado na conta e compatível com `generateContent`                       |
| `LANDING_INTAKE_SECRET` | Segredo aleatório forte, exclusivo do backend da landing page                                        |

`SUPABASE_URL`, `SUPABASE_ANON_KEY` e `SUPABASE_SERVICE_ROLE_KEY` são variáveis internas do ambiente Supabase. Nunca as exponha em logs, commits ou arquivos públicos.

```powershell
supabase functions deploy commercial-assistant
supabase functions deploy landing-intake
supabase functions deploy customer-privacy
```

A IA tem limite de 50 tentativas por usuário/dia, reservado atomicamente no banco antes da chamada externa. Tentativas com falha também consomem cota. O limite de saída é 1.200 tokens e o timeout é 25 segundos. Apenas primeiro nome, interesses, preferências limitadas e informações comerciais selecionadas são enviados ao Gemini. Endereço, telefone, e-mail, documentos e plantas não são enviados. A sugestão sempre exige revisão humana; nenhuma mensagem é enviada automaticamente.

## Implantar na Vercel

1. Publique este código em um repositório privado da empresa, sem arquivos `.env`, `.local`, `node_modules` ou documentos de clientes.
2. Importe o repositório na Vercel usando o preset **Vite**.
3. Configure `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` e `VITE_ENABLE_DEMO=false` nas variáveis de produção.
4. Execute a implantação. `vercel.json` já define build, saída `dist`, fallback de navegação e cabeçalhos básicos.
5. Adicione a URL definitiva às URLs permitidas no Supabase Auth e ao segredo `APP_ORIGINS`. Reimplante as funções caso necessário.
6. Homologue autenticação, reset de senha, upload/download privado, isolamento de perfis e geração Gemini com contas de teste antes de usar dados de clientes.

## Operação

- **Clientes:** cadastro com deduplicação por telefone e e-mail; imóveis, leads, múltiplos projetos, agenda, notas e pós-venda no painel do cliente.
- **Funil:** nove etapas iniciais, alteração por arraste ou seletor acessível, motivo obrigatório de perda e histórico automático. Administradores personalizam nomes e ordem.
- **Projetos:** ficha técnica, ambientes, medidas manuais preliminares/confirmadas, referências HTTPS, documentos e propostas.
- **Arquivos:** bucket privado `project-documents`, limite de 20 MB, URLs assinadas com 5 minutos, nomes de objeto exclusivos, versões imutáveis e aprovação registrada. PDFs usam o visualizador nativo do navegador para navegação e zoom; imagens têm zoom e tela cheia. CAD/SKP/ZIP são armazenados para download, sem edição ou renderização interna.
- **Orçamentos:** valor total e itens informados pelo sistema externo; alterações geram snapshots automáticos. Não há cálculo industrial nem API externa presumida. Para anexar um PDF, vincule o orçamento a um projeto e use a aba de documentos.
- **Agenda:** mês, semana e dia, com conflitos de horários bloqueados no frontend e também no PostgreSQL. Reagendamento, cancelamento, presença e ausência são feitos por edição do registro. Datas e horários da interface usam Brasília.
- **Follow-ups:** atualização pelas regras configuradas, geração de mensagem, adiamento, conclusão e notas. Não há envio automático. As regras são avaliadas ao atualizar a operação e pelo botão de atualização.
- **WhatsApp:** modelo ou rascunho editável, link oficial `wa.me`, envio manual e confirmação separada para registrar o contato. Abrir a conversa não registra envio ou leitura.
- **Relatórios:** cálculos sobre registros reais, filtros, comparação com o período anterior quando há intervalo definido, CSV com neutralização de fórmulas e estados sem amostra.
- **Pós-venda:** datas de venda/entrega/instalação, garantia, assistência, satisfação e novos ambientes na aba do cliente ou projeto.

### Definições dos indicadores

- Leads: registros da tabela `leads` criados no intervalo.
- Novos clientes: cadastros criados no intervalo.
- Receita: soma do valor das negociações ganhas pela data de fechamento. Não é faturamento contábil.
- Conversão: negociações ganhas ÷ negociações encerradas (ganhas + perdidas).
- Ticket: receita ÷ quantidade de negociações ganhas.
- Valor em negociação: saldo **atual** das oportunidades abertas; não representa reconstrução histórica do funil.
- Recorrência: cliente com mais de uma negociação ganha registrada.
- Receita por ambiente: valores aprovados informados manualmente nas fichas de ambiente; não distribui automaticamente a receita de uma venda.
- CPL: investimento da campanha ÷ leads atribuídos. CAC: investimento ÷ clientes compradores distintos. ROAS: receita atribuída ÷ investimento.
- Campanhas: a atribuição é registrada, não inferida a partir de características pessoais. Sem denominador, o indicador mostra ausência de dados.

## Landing page e sistema externo

A landing page existente **não foi alterada**. `docs/INTEGRACAO.md` descreve o contrato entre o backend desse formulário e `landing-intake`, incluindo UTMs e separação entre cliques e leads. O segredo não pode ficar no JavaScript público. O adaptador de orçamento em `src/services/repository.ts` é apenas a interface para uma integração futura documentada; a versão atual registra os dados manualmente.

## Segurança, privacidade e backup

- Todos os perfis novos começam inativos. RLS impede leitura por visitantes e contas inativas. Dados administrativos e campanhas são restritos a administradores; registros comerciais são compartilhados pela equipe ativa desta única empresa.
- As chaves de IA ficam no backend. Buckets são privados, e arquivos não são sobrescritos. Contas com acesso ao projeto Supabase continuam tendo privilégios de infraestrutura e devem ser limitadas.
- A exportação e a exclusão de dados do cliente são ações administrativas em `customer-privacy`. A exclusão usa uma fila transacional de caminhos e remove arquivos do Storage; falhas de limpeza ficam em `privacy_jobs` para nova tentativa. Consulte `docs/OPERACAO.md` para recuperação e backups.
- A demonstração não tem controles de produção. Não cadastre dados reais nela.
- A adequação operacional à LGPD depende também de bases legais, avisos, retenção, contratos com operadores e procedimentos internos da empresa. Esta entrega implementa mecanismos técnicos, não certificação jurídica.

## Estrutura

```text
src/components/     formulários, tabelas, documentos, painéis e UI
src/pages/          módulos comerciais e dashboards
src/hooks/          sessão, carregamento e persistência
src/services/       Supabase, IA, arquivos e demonstração
src/lib/            entidades, validações, indicadores e testes
src/types/          contratos TypeScript
supabase/migrations esquema relacional, RLS, triggers e RPCs
supabase/functions  IA, entrada de leads e privacidade
scripts/            geração inicial, testes de banco e backup
docs/               integração, operação e homologação
```

## Identidade e limites de homologação

O site oficial `https://dunnasplanejados.com.br/` não pôde ser acessado durante a implementação. A marca textual e a paleta são provisórias, baseadas na direção neutra/amadeirada solicitada. Cadastre a URL HTTPS da logomarca original em `Configurações → brand_logo_url`; a imagem usa `object-fit: contain` para preservar proporções. A conferência final com a identidade oficial continua necessária.

Não há chatbot, disparos, automação do WhatsApp Web, CAD, modelagem 3D, geração de plantas, cálculo industrial, estoque ou ERP de produção.

Referências técnicas: [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security), [Supabase Storage](https://supabase.com/docs/guides/storage/security/access-control), [Gemini](https://ai.google.dev/gemini-api/docs/text-generation), [PGlite](https://pglite.dev/extensions/).
## Sprint 0 SaaS EJUVV

O repositório inclui control plane, onboarding, personalização por tenant, planos/assinaturas, limites, integrações, consumo, custos e automações. Consulte `SPRINT_0_REPORT.md`, `INTEGRATIONS.md`, `SECURITY.md`, `ONBOARDING_DESIGN_SYSTEM.md` e `MIGRATION_PLAN.md` antes de continuar o desenvolvimento. A validação integrada atual executa 22 cenários de banco; integrações externas ainda exigem credenciais e homologação reais.
