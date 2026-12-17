# Testes de isolamento — Etapa 2

## Execução

Comando:

```powershell
npm.cmd run test:db
```

Resultado real desta etapa: **18 verificações de banco aprovadas**. As migrations foram aplicadas em PGlite com stubs de Auth/Storage.

## Cenários cobertos

- visitante anônimo não lê nem insere clientes;
- perfil inativo não acessa registros comerciais;
- vendedor vinculado ao tenant consegue criar cliente/projeto dentro do próprio escopo;
- tenant B não lê clientes nem arquivos do tenant A;
- tenant B não consegue inserir linha com `tenant_id` de A;
- usuário não consegue selecionar tenant sem membership;
- administrador de A não cria membership em B;
- vendedor não promove a própria conta nem altera configurações/campanhas;
- duplicidade, perda obrigatória, histórico, versões e conflito de agenda continuam protegidos;
- upload privado exige projeto pertencente ao tenant;
- versões documentais permanecem append-only;
- quota de IA é reservada somente por RPC de serviço e respeita limite;
- landing, administrador final, exclusão protegida e fila de privacidade continuam funcionais.

## Outros comandos

- `npm.cmd run lint`: passou, exit code 0.
- `npm.cmd test`: passou fora do sandbox; 17/17 testes passaram (13 de regras e 4 de workflow). O timeout da suíte de UI foi ajustado para o custo real do diretório sincronizado.
- `npm.cmd run build`: passou fora do sandbox; `tsc -b` e Vite concluídos. O bundle gerou aviso não impeditivo de chunks acima de 500 kB. No sandbox, o erro observado foi resolução/acesso do esbuild ao `vite.config.ts`.

O teste de banco não comprova integração real com Supabase Auth, Storage, Edge Functions, Google ou webhooks. Esses testes são pré-requisito da homologação.
- AtualizaÃ§Ã£o Etapa 3: o teste de banco passou com **19 verificaÃ§Ãµes**, incluindo platform admin sem acesso comercial, gestÃ£o auditada de tenant e bloqueio das RPCs para usuÃ¡rios de tenant.
- AtualizaÃ§Ã£o Etapa 4: o teste de banco passou com **20 verificaÃ§Ãµes**, incluindo catÃ¡logo comercial, assinatura, MRR, entitlements, consumo e bloqueio server-side de limite.
- AtualizaÃ§Ã£o Etapa 5: o teste de banco passou com **21 verificaÃ§Ãµes**, incluindo onboarding, templates de segmento, rascunho/publicaÃ§Ã£o de experiÃªncia e isolamento de configuraÃ§Ãµes.
