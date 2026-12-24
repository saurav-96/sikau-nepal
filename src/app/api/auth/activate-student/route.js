import { getRepository } from '@/lib/data';
import { checkRateLimit } from '@/lib/auth/rate-limit';
import {
  apiError,
  apiJson,
  applyRateLimit,
  readJsonBody,
} from '@/app/api/_helpers';

export async function POST(request) {
  const limited = applyRateLimit(checkRateLimit, request, 'activate-student', {
    maxAttempts: 10,
    windowMs: 60 * 1000,
  });
  if (limited) return limited;

  try {
    const body = await readJsonBody(request);
    const invitationCode = String(body.invitationCode || body.code || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const fullName = body.fullName ? String(body.fullName).trim() : undefined;

    if (!invitationCode || !email || password.length < 8) {
      return apiJson(
        {
          error: 'VALIDATION_ERROR',
          message: 'Invitation code, email, and a password of at least 8 characters are required.',
        },
        400
      );
    }

    const repo = getRepository();
    const result = await repo.activateStudent({
      invitationCode,
      email,
      password,
      fullName,
    });

    return apiJson(
      {
        ok: true,
        message: 'Student account activated. You can now sign in to the Student Portal.',
        activation: result,
      },
      201
    );
  } catch (err) {
    return apiError(err, 400, 'STUDENT_ACTIVATION_FAILED');
  }
}
