import { isDemoMode, isSupabaseConfigured } from '@/lib/config';
import { getRepository } from '@/lib/data';
import { checkRateLimit } from '@/lib/auth/rate-limit';
import { createDemoSessionCookie } from '@/lib/auth/session';
import { createSupabaseServerClient } from '@/lib/auth/supabase-server';
import {
  apiError,
  apiJson,
  applyRateLimit,
  readJsonBody,
} from '@/app/api/_helpers';

export async function POST(request) {
  const limited = applyRateLimit(checkRateLimit, request, 'auth-login', {
    maxAttempts: 12,
    windowMs: 60 * 1000,
  });
  if (limited) return limited;

  try {
    const body = await readJsonBody(request);
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const expectedRole = body.role ? String(body.role).trim().toLowerCase() : null;

    if (!email || !password) {
      return apiJson(
        {
          error: 'MISSING_CREDENTIALS',
          message: 'Email and password are required.',
        },
        400
      );
    }

    const repo = getRepository();

    if (isDemoMode()) {
      const authResult = await repo.authenticateDemoUser(email, password, expectedRole);
      const user = authResult?.user || authResult;
      if (!user || !(user.userId || user.id)) {
        return apiJson(
          {
            error: 'INVALID_CREDENTIALS',
            message: 'Invalid email or password.',
          },
          401
        );
      }

      if (user.status && user.status !== 'approved') {
        const msg =
          user.status === 'pending'
            ? 'Your account is pending school administrator approval.'
            : 'Your school access is currently inactive or revoked.';
        return apiJson(
          {
            error: user.status === 'pending' ? 'ACCOUNT_PENDING' : 'ACCOUNT_REVOKED',
            message: msg,
          },
          403
        );
      }

      const response = apiJson({
        ok: true,
        demoMode: true,
        user,
      });

      const cookie = createDemoSessionCookie({
        userId: user.userId || user.id,
        role: user.role,
        schoolId: user.schoolId || null,
      });

      if (cookie && typeof cookie === 'object' && cookie.name && cookie.value) {
        response.cookies.set(cookie);
      }

      return response;
    }

    if (!isSupabaseConfigured()) {
      return apiJson(
        {
          error: 'AUTH_NOT_CONFIGURED',
          message:
            'Supabase authentication is not configured. Configure Supabase environment variables or start in explicit demo mode.',
        },
        503
      );
    }

    const pendingResponse = apiJson({ ok: true, demoMode: false });
    const supabase = await createSupabaseServerClient(request, pendingResponse);
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error || !data?.user) {
      return apiJson(
        {
          error: 'INVALID_CREDENTIALS',
          message: 'Invalid email or password.',
        },
        401
      );
    }

    const context = await repo.getUserAuthContext(data.user.id);
    if (!context || context.status !== 'approved') {
      await supabase.auth.signOut();
      return apiJson(
        {
          error: context?.status === 'pending' ? 'ACCOUNT_PENDING' : 'ACCOUNT_NOT_APPROVED',
          message:
            context?.status === 'pending'
              ? 'Your account is pending school approval.'
              : 'Your school membership is not active.',
        },
        403
      );
    }

    if (expectedRole && context.role !== expectedRole) {
      await supabase.auth.signOut();
      return apiJson(
        {
          error: 'FORBIDDEN_PORTAL',
          message: `This account belongs to the ${context.role} portal.`,
          actualRole: context.role,
        },
        403
      );
    }

    const finalResponse = apiJson({
      ok: true,
      demoMode: false,
      user: context,
    });
    for (const c of pendingResponse.cookies.getAll()) {
      finalResponse.cookies.set(c);
    }
    return finalResponse;
  } catch (err) {
    return apiError(err, 500, 'LOGIN_FAILED');
  }
}
