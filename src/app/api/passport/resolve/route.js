import { getSessionUser } from '@/lib/auth/session';
import { checkRateLimit } from '@/lib/auth/rate-limit';
import { getRepository } from '@/lib/data';
import {
  apiError,
  apiJson,
  applyRateLimit,
  readJsonBody,
} from '@/app/api/_helpers';

export async function GET() {
  return apiJson(
    {
      error: 'METHOD_NOT_ALLOWED',
      message: 'Passport tokens must be submitted via POST JSON body, never in URL query strings.',
    },
    405
  );
}

export async function POST(request) {
  const limited = applyRateLimit(checkRateLimit, request, 'passport-resolve', {
    maxAttempts: 25,
    windowMs: 60 * 1000,
  });
  if (limited) return limited;

  try {
    const body = await readJsonBody(request);
    const rawToken = String(body.token || '').trim();
    if (!rawToken) {
      return apiJson(
        {
          error: 'MISSING_TOKEN',
          message: 'A passport reference token is required.',
        },
        400
      );
    }

    const actor = await getSessionUser(request);
    const repo = getRepository();
    const resolved = await repo.resolvePassportToken(actor || null, rawToken);

    return apiJson({
      ok: true,
      ...resolved,
    });
  } catch (err) {
    return apiError(err, 400, 'PASSPORT_RESOLVE_FAILED');
  }
}
