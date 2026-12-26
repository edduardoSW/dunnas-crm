# Design system

O design system usa componentes React compartilhados e tokens CSS. O tema publicado por tenant define `--tenant-primary`, `--tenant-secondary`, `--tenant-accent`, `--tenant-background` e `--tenant-font`; na ausência, aplica o tema EJUVV. O control plane nunca recebe o tema do cliente.

A direção institucional considera o site oficial da EJUVV: estratégia, experiência, futuro, organização e sistemas personalizados. Personalização visual não altera entitlements, permissões nem dados.
# Direção visual da Sprint frontend

As referências foram usadas apenas como princípios: Pipedrive para contexto de pipeline e próxima ação; RD Station para clareza operacional e atendimento; Deploya para narrativa modular, estados e acabamento SaaS; Rugvista para respiro editorial e apresentação de materiais. Não há cópia de marca, depoimentos, métricas ou preços de terceiros.

Tokens de plataforma:

- `--platform-ink`, `--platform-muted`, `--platform-line` e `--platform-canvas` definem a base neutra.
- `--platform-accent` e `--platform-accent-soft` sustentam estados de ação e sucesso.
- `--platform-radius-sm`, `--platform-radius-lg` e `--platform-shadow` uniformizam controles, cards e superfícies.
- `--tenant-primary`, `--tenant-secondary`, `--tenant-accent`, `--tenant-background` e `--tenant-font` continuam sendo aplicados somente ao ambiente da empresa autenticada.

Componentes reutilizados: `Button`, `Dialog`, `Metric`, tabelas administrativas, estados vazios, formulários, editor de experiência e navegação responsiva. A landing pública usa dados institucionais neutros e não afirma clientes, resultados ou conectividade real.
