import type { SplitlyRepository } from './contracts';
import { MockRepository } from './mock/MockRepository';
import { SupabaseRepository } from './supabase/SupabaseRepository';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim() ?? '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() ?? '';

/**
 * When both Supabase variables are present the app runs against the real backend.
 * Otherwise it uses the seeded, local-only demo repository so the portfolio can be
 * explored without infrastructure. There is no silent partial configuration.
 */
export const isSupabaseMode = supabaseUrl.length > 0 && supabaseAnonKey.length > 0;
export const hasPartialSupabaseConfig =
  (supabaseUrl.length > 0) !== (supabaseAnonKey.length > 0);
export const repositoryMode: 'supabase' | 'demo' = isSupabaseMode ? 'supabase' : 'demo';

export const repository: SplitlyRepository = isSupabaseMode
  ? new SupabaseRepository(supabaseUrl, supabaseAnonKey)
  : new MockRepository();
