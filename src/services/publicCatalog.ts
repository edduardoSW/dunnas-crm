import { supabase } from './supabase';

export type PublicPlan = {
  code: string;
  name: string;
  description: string;
  monthly_price: number | null;
  max_users: number | null;
  features: Array<{ key: string; enabled: boolean }>;
  limits: Array<{ key: string; value: number }>;
};

export async function loadPublicPlans(): Promise<PublicPlan[]> {
  if (!supabase) return [];
  const { data, error } = await supabase.rpc('public_saas_plans');
  if (error) throw new Error(error.message);
  return (data || []) as PublicPlan[];
}
