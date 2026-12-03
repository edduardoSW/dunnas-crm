# Operação, backups e recuperação

## Backups

Antes do uso real, defina responsáveis, retenção e destino privado dos backups. Configure os backups gerenciados disponíveis no plano Supabase e, se necessário, recuperação pontual (PITR). Verifique a cobertura do plano contratado; não há garantia de backup apenas por executar a aplicação.

O script `scripts/backup.ps1` cria dumps de esquema e dados usando a CLI autenticada e vinculada ao projeto. O destino é `.local/backups`, ignorado pelo Git. Os arquivos contêm dados pessoais e devem ser copiados para armazenamento privado com acesso restrito e criptografia. Não envie os dumps a repositórios, chat ou pastas públicas.

```powershell
.\scripts\backup.ps1
```

Um dump PostgreSQL **não inclui o conteúdo dos objetos do Supabase Storage**. Implemente também uma rotina autenticada de cópia do bucket privado, conforme os recursos do projeto, e teste a restauração conjunta de metadados e arquivos. Homologue a restauração em um projeto separado; não restaure sobre produção sem plano aprovado.

## Exclusão de dados

Administradores usam **Clientes → Exportar dados** ou **Excluir**. A exclusão pede a digitação de `EXCLUIR`. O backend faz a exclusão transacional das relações e cria um job com caminhos de arquivos. Em seguida remove os objetos privados.

Se o Storage estiver indisponível, o retorno informa `pending_cleanup: true`. Para identificar pendências, consulte no SQL Editor:

```sql
select id, created_at, completed from public.privacy_jobs where not completed;
```

Um administrador autenticado pode invocar `customer-privacy` com `{"action":"retry_cleanup","job_id":"UUID_REAL"}`. A função verifica a permissão no backend e é idempotente para arquivos já removidos. O job concluído mantém somente identificador técnico, sem a lista de caminhos. Ajuste a retenção dos logs e backups à política da empresa. Cópias de segurança seguem seu ciclo de retenção próprio.

Projetos com arquivos não são excluídos diretamente pela interface, para evitar objetos órfãos. Use a exclusão administrativa do cliente quando todo o conjunto de dados precisar ser removido. Remover um orçamento preserva documentos já associados ao projeto.

## Acessos

Cadastros Auth novos ficam inativos. Ative o perfil somente depois de conferir a identidade e o acesso necessário. Não exponha a chave service role. Em desligamentos, desative o perfil e revogue sessões pelo Supabase Auth. Tokens existentes permanecem incapazes de acessar as tabelas depois da desativação, pois RLS consulta o perfil ativo.

## Homologação antes de produção

1. Configure um projeto Supabase de teste e aplique as migrations.
2. Entre com administrador, atendente, usuário inativo e visitante; confira as diferenças de acesso.
3. Crie cliente, imóvel, projeto, dois ambientes, medidas e orçamento. Tente relacionar entidades de clientes diferentes e confirme a rejeição.
4. Teste cliente duplicado, venda perdida sem motivo e sobreposição de horários.
5. Envie PDF e imagem, adicione segunda versão, confira versão anterior, aprovação, download e expiração da URL assinada.
6. Execute Gemini com uma conta de teste e confirme limite, logs e tratamento de indisponibilidade. Revise o conteúdo gerado.
7. Teste recuperação de senha no domínio definitivo.
8. Teste exportação e exclusão de um cliente descartável, incluindo limpeza do Storage e retentativa de job.
9. Confira filtros, cálculos e CSV usando um conjunto conhecido de vendas.
10. Confira teclado, leitura, zoom e telas pequenas no navegador utilizado pela equipe.
11. Confirme identidade visual com a logomarca original e teste restauração de backup.

Nenhum teste local substitui essas verificações dos serviços reais.
