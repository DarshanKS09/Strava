// Supabase client configuration. Only the public anon key is used here.

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL?.trim();
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();

export const supabaseConfig = {
  url,
  anonKey,
  missingVars: [
    !url ? 'VITE_SUPABASE_URL' : null,
    !anonKey ? 'VITE_SUPABASE_ANON_KEY' : null,
  ].filter((v): v is string => Boolean(v)),
};

export const isSupabaseConfigured = Boolean(url && anonKey);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(url as string, anonKey as string, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storageKey: 'stride-auth',
      },
    })
  : null;
