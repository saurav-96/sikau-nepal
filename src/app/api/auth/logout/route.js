import { isDemoMode, isSupabaseConfigured } from '@/lib/config';
import { clearSessionCookies } from '@/lib/auth/session';
import { createSupabaseServerClient } from '@/lib/auth/supabase-server';
import { apiError, apiJson } from '@/app/api/_helpers';

export async function POST(request) {
  try {
    const response = apiJson({ ok: true, signedOut: true });
    if (!isDemoMode() && isSupabaseConfigured()) {
      try {
        const supabase = await createSupabaseServerClient(request, response);
        if (supabase) await supabase.auth.signOut();
      } catch {
        // Continue clearing session cookies even if remote signOut fails
      }
    }

    clearSessionCookies(response, request);
    return response;
  } catch (err) {
    return apiError(err, 500, 'LOGOUT_FAILED');
  }
}
