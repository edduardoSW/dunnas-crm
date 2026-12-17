# Gestão comercial do SaaS EJUVV — Etapa 4

## Implementação

A migration `202612160003_billing_entitlements.sql` adiciona catálogo de planos, funcionalidades, limites, addons, assinaturas, pagamentos, histórico comercial, entitlements por empresa, overrides de limite e consumo mensal.

Os planos iniciais são cadastrados como dados configuráveis: Essencial com referência de R$ 487 para quatro usuários, Completo com referência de R$ 589 para seis usuários e Pro sem preço presumido. Os valores podem ser alterados pela EJUVV no painel; o código não usa esses preços para calcular receita.

Assinaturas têm os estados `trialing`, `active`, `past_due`, `delinquent`, `suspended` e `canceled`. A gestão é manual e auditada. Não existe gateway obrigatório, cobrança automática ou pagamento fictício nesta etapa.

## Segurança e limites

`tenant_feature_enabled`, `tenant_effective_limit` e `consume_tenant_usage` são funções do banco. A última registra uso e bloqueia o incremento quando o limite efetivo do plano/override seria excedido. A leitura e escrita do catálogo financeiro são exclusivas do platform admin por RLS e RPCs protegidas.

As operações de produto que consumirem recursos devem chamar essas funções no backend antes de executar o efeito externo. A arquitetura evita confiar em contadores fornecidos pelo frontend.

## Financeiro

`platform_finance_summary` calcula MRR, ARR, ticket médio, estados de assinatura e valores previsto/recebido/pendente a partir de assinaturas e pagamentos persistidos. Sem registros de assinatura/pagamento, o painel exibe zero e não projeta receita fictícia. Churn detalhado por coorte exige histórico de períodos e permanece pendente.

## Design system EJUVV

O painel usa uma camada visual própria com sidebar, cards, tabelas, formulários, estados vazios e indicadores. A direção visual foi alinhada à comunicação institucional observada em [ejuvv.com](https://ejuvv.com/): estratégia para negócios, experiência para o futuro, organização antes da construção e linguagem profissional com acentos verde/oliva.

Os tokens de tenant devem futuramente ser armazenados em `tenant_settings`/tabelas de tema, com fallback para a marca EJUVV. A personalização deve permanecer configuracional, em uma única base de código, sem cópia de aplicações por cliente.

## Limitações desta etapa

- não há integração com gateway, emissão fiscal ou conciliação bancária;
- não há cobrança automática nem webhook financeiro;
- addons estão modelados e catalogados, mas a tela de contratação detalhada e pagamentos ainda são manuais;
- os módulos comerciais existentes ainda precisam inserir chamadas a `consume_tenant_usage` em cada operação faturável;
- a migração para Hostinger/MySQL não foi executada.
