import { requireSessionUser } from '@/lib/auth/session';
import { getRepository } from '@/lib/data';
import {
  apiError,
  apiJson,
  authErrorResponse,
  readJsonBody,
} from '@/app/api/_helpers';

export async function POST(request) {
  const auth = await requireSessionUser(request, ['teacher']);
  if (auth.error) return authErrorResponse(auth);

  try {
    const body = await readJsonBody(request);
    const sessionId = String(body.sessionId || body.session_id || '').trim();
    const questionId = String(body.questionId || body.question_id || '').trim();
    const causes = Array.isArray(body.causes) ? body.causes : [];

    if (!sessionId || !questionId) {
      return apiJson(
        { error: 'VALIDATION_ERROR', message: 'sessionId and questionId are required.' },
        400
      );
    }

    const repo = getRepository();
    const result = await repo.confirmCauses(auth.user, sessionId, questionId, causes);
    return apiJson({ ok: true, ...result });
  } catch (err) {
    return apiError(err, 400, 'CONFIRM_CAUSES_FAILED');
  }
}
