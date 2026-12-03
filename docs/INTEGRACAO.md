# Integração com a landing page

A função `landing-intake` recebe eventos somente de um backend confiável. Não coloque `LANDING_INTAKE_SECRET` no navegador. O formulário atual precisa ser conectado por quem administra seu backend; não se presume acesso, API do WhatsApp ou suporte do provedor atual.

Endpoint: `https://SEU_PROJECT_REF.supabase.co/functions/v1/landing-intake`.

Método: `POST`. Cabeçalhos: `Content-Type: application/json`, `x-intake-key: SEGREDO_DO_BACKEND`.

```json
{
  "event": "lead",
  "name": "Nome informado no formulário",
  "phone": "5581999999999",
  "email": "email-opcional@example.com",
  "interests": "Cozinha e quarto",
  "campaign_id": "UUID_REAL_OPCIONAL_DA_CAMPANHA",
  "utm_source": "instagram",
  "utm_medium": "paid_social",
  "utm_campaign": "campanha",
  "utm_content": "criativo-a",
  "utm_term": ""
}
```

Omita `campaign_id` quando a campanha não for conhecida. A origem será `Landing page`; não é feita inferência automática entre UTM e campanhas existentes. Telefones nacionais com 10/11 dígitos recebem o prefixo 55. Telefone e e-mail têm restrições de unicidade no banco. Um cliente existente pode ter vários contatos/leads registrados.

Para um clique, envie um evento separado com `event: "click"`, um `campaign_id` válido e os UTMs. Não envie nome, telefone, endereço IP ou identificação pessoal para esse evento. O clique não cria cliente nem lead.

O endpoint tem limite transacional de 1.000 eventos/dia por projeto. O backend da landing page deve aplicar seus próprios controles de origem, validação, antispam e idempotência para evitar reenvio do mesmo evento. Não faça retentativas cegas após respostas ambíguas.

Respostas: `201` com ID do evento; `400` para dados rejeitados; `401` para segredo inválido; `403` para origem não autorizada. A integração deve registrar apenas IDs e resultados, nunca segredos ou conteúdos pessoais desnecessários.

# Orçamentos externos

O CRM registra manualmente valores, itens, condições, validade e status. O PDF é anexado em Documentos com categoria Proposta comercial. A interface `ExternalQuoteAdapter` é o ponto de extensão para uma futura integração. Nenhum endpoint ou regra industrial foi inventado.
