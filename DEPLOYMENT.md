# Deployment

Desenvolvimento/homologação: Supabase + Vercel. Configure somente variáveis públicas `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` e `VITE_ENABLE_DEMO`; secrets ficam no Supabase Edge Functions. Execute `npm ci`, `npm run lint`, `npx tsc -b`, `npm test`, `npm run test:db` e `npm run build` antes de deploy.

Hostinger não foi homologada como substituta completa. Validar runtime, backend, cron/filas, webhooks, Storage, Auth, SSL, variáveis, limites e MySQL antes de migrar; não usar VPS.
