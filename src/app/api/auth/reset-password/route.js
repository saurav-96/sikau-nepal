import { isDemoMode, isSupabaseConfigured } from '@/lib/config';
import { checkRateLimit } from '@/lib/auth/rate-limit';
import { createSupabaseServerClient } from '@/lib/auth/supabase-server';
import {
  apiError,
  apiJson,
  applyRateLimit,
  readJsonBody,
} from '@/app/api/_helpers';

export async function POST(request) {
  const limited = applyRateLimit(checkRateLimit, request, 'reset-password', {
    maxAttempts: 6,
    windowMs: 60 * 1000,
  });
  if (limited) return limited;

  try {
    const body = await readJsonBody(request);
    const email = String(body.email || '').trim().toLowerCase();
    if (!email || !email.includes('@')) {
      return apiJson(
        {
          error: 'VALIDATION_ERROR',
          message: 'Please enter a valid email address.',
        },
        400
      );
    }

    if (isDemoMode()) {
      return apiJson({
        ok: true,
        demoMode: true,
        message:
          'Demo mode does not send real emails. Use the demo credentials or reset demo fixtures to restore default passwords.',
      });
    }

    if (!isSupabaseConfigured()) {
      return apiJson(
        {
          error: 'AUTH_NOT_CONFIGURED',
          message: 'Password reset requires Supabase authentication configuration.',
        },
        503
      );
    }

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
    const supabase = await createSupabaseServerClient();
    await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${appUrl.replace(/\/$/, '')}/login?reset=1`,
    });

    return apiJson({
      ok: true,
      message:
        'If an account exists for that email address, a password reset link has been sent.',
    });
  } catch (err) {
    return apiError(err, 500, 'RESET_PASSWORD_FAILED');
  }
}
