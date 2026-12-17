# Architecture

React/Vite/TypeScript no frontend, Supabase Auth/PostgreSQL/RLS/Storage/Edge Functions no backend temporário e Vercel para hospedagem. A unidade de isolamento é `tenant_id`; o control plane EJUVV usa `platform_memberships` e RPCs protegidas.

Módulos: CRM (`src/components`, `src/pages`), tenancy (`src/services/tenancy.ts`), control plane (`src/pages/PlatformAdmin.tsx`), comercial (`PlatformCommercial.tsx`), onboarding (`PlatformOnboarding.tsx`), integrações (`PlatformIntegrations.tsx`), serviços (`src/services`) e migrations versionadas.

Integrações externas devem passar por adaptadores/Edge Functions. Tokens ficam fora do frontend. O contrato comum de integração está em `tenant_integrations`; consumo, custo, eventos e incidentes são persistidos por tenant.
