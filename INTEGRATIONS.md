# Integrations

Google Calendar/Meet possui OAuth PKCE, conexão por usuário, sincronização, links e conflitos no Edge Function `google-calendar`; depende de OAuth configurado e homologação real. WhatsApp, chatbot, IA, análises externas, webhooks e automações possuem contratos persistentes em `tenant_integrations`, `tenant_chatbot_configs`, `tenant_automation_rules` e eventos idempotentes.

A central não afirma conexão sem credenciais. Providers oficiais/gerenciados devem ser priorizados; sessões locais permanentes e browser automation não são requisitos aceitos.
