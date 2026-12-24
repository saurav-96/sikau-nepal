import { createServerClient } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';
import { isSupabaseConfigured, isSupabaseServiceRoleConfigured } from '../config.js';

function parseCookieHeader(cookieHeader) {
  if (!cookieHeader || typeof cookieHeader !== 'string') {
    return [];
  }
  return cookieHeader
    .split(';')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const idx = part.indexOf('=');
      if (idx === -1) {
        return { name: part, value: '' };
      }
      return {
        name: part.slice(0, idx).trim(),
        value: decodeURIComponent(part.slice(idx + 1).trim()),
      };
    });
}

/**
 * Creates a request-scoped Supabase SSR client for Route Handlers and Server Components.
 * Uses server-side cookie storage; always call supabase.auth.getUser() to verify identity.
 */
export async function createSupabaseServerClient(request = null, responseForCookies = null) {
  if (!isSupabaseConfigured()) {
    return null;
  }

  let nextCookiesStore = null;
  if (!request) {
    try {
      const { cookies } = await import('next/headers');
      nextCookiesStore = await cookies();
    } catch {
      nextCookiesStore = null;
    }
  }

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          if (request && request.cookies && typeof request.cookies.getAll === 'function') {
            return request.cookies.getAll();
          }
          if (request && request.headers) {
            return parseCookieHeader(request.headers.get('cookie'));
          }
          if (nextCookiesStore && typeof nextCookiesStore.getAll === 'function') {
            return nextCookiesStore.getAll();
          }
          return [];
        },
        setAll(cookiesToSet) {
          if (responseForCookies && responseForCookies.cookies) {
            for (const { name, value, options } of cookiesToSet) {
              responseForCookies.cookies.set(name, value, options);
            }
            return;
          }
          if (nextCookiesStore && typeof nextCookiesStore.set === 'function') {
            try {
              for (const { name, value, options } of cookiesToSet) {
                nextCookiesStore.set(name, value, options);
              }
            } catch {
              // Server Component context may be read-only; middleware handles cookie refresh.
            }
          }
        },
      },
    }
  );
}

/**
 * Creates a trusted server-only admin Supabase client using SUPABASE_SERVICE_ROLE_KEY.
 * Must NEVER be exposed to browser code or used to bypass authorization for ordinary routes.
 */
export function createSupabaseAdminClient() {
  if (!isSupabaseServiceRoleConfigured()) {
    return null;
  }
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    }
  );
}
