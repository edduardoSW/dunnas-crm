import { createClient } from '@supabase/supabase-js';
const url = import.meta.env.VITE_SUPABASE_URL,
  key = import.meta.env.VITE_SUPABASE_ANON_KEY;
export const supabase = url && key ? createClient(url, key) : null;
// Dados demonstrativos nunca devem ser expostos em um deployment público.
// O opt-in de demonstração continua disponível apenas durante o desenvolvimento local.
export const demoAllowed = import.meta.env.DEV;
