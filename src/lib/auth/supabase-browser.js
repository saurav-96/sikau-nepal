import { createBrowserClient } from '@supabase/ssr';
import { isSupabaseConfigured } from '../config.js';

let cachedBrowserClient = null;

/**
 * Creates a singleton browser Supabase SSR client when real Supabase
 * credentials are configured. Returns null otherwise (never silently
 * falls back to demo mode).
 */
export function createSupabaseBrowserClient() {
  if (!isSupabaseConfigured()) {
    return null;
  }
  if (!cachedBrowserClient) {
    cachedBrowserClient = createBrowserClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    );
  }
  return cachedBrowserClient;
}
