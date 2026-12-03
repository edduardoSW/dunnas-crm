# Dunnas CRM — execução em andamento

Não é uma entrega final. Base existente preservada; não há Supabase remoto provisionado.

## Verificações confirmadas antes desta continuação
- TypeScript aprovado após correção de seis opções inválidas nos testes.
- 17 testes de frontend/regras aprovados.
- 17 verificações de migrations/RLS aprovadas antes das migrations de 02/12.
- Build anterior aprovado; precisa ser repetido para a versão atual.
- Revisão visual não realizada: browser integrado indisponível e acesso à janela privada do Chrome rejeitado.

## Trabalho desta continuação
- [ ] Entidades e migrations: financeiro, catálogo, preços, montagem, garantias, assistência, parceiros, comissões, disponibilidade.
- [ ] Integração das entidades à navegação e fichas.
- [ ] Calculadora determinística, versões, PDF privado, imagens e compartilhamento.
- [ ] Sugestões de horários e confirmação transacional.
- [ ] Google OAuth, tokens backend, free/busy e sincronização.
- [ ] Gemini: qualificação, plantas, briefing, insights e cotas configuráveis.
- [ ] Galeria, documentos por ambiente, etapas operacionais, landing intake atualizado.
- [ ] Testes, ESLint, build, migrations, RLS, integração e revisão responsiva.

## Dependências externas
Supabase e Vercel, credenciais Gemini e Google OAuth, autorização individual Google, logomarca e dados comerciais oficiais, tabela de preços, regras de agenda e condições contratuais. Não inventar esses dados.
