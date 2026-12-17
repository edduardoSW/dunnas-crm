# Security

Autorização no backend é a autoridade: RLS, `SECURITY DEFINER` com `search_path=public`, validação de tenant, papéis e auditoria. Webhooks usam chave composta tenant/provedor/evento para idempotência. Logs não devem conter tokens, senhas, chaves, payloads completos ou PII desnecessária.

Credenciais Google/Gemini/WhatsApp ficam em secrets do ambiente/Edge Functions. A segurança de webhook, rotação e retenção deve ser homologada no provedor real. Não declarar conformidade LGPD automática; manter minimização, exportação autorizada, exclusão e retenção documentadas.
