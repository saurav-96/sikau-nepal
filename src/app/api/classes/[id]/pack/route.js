import { requireSessionUser } from '@/lib/auth/session';
import { getRepository } from '@/lib/data';
import { apiError, apiJson, authErrorResponse } from '@/app/api/_helpers';

export async function GET(request, context) {
  const auth = await requireSessionUser(request, ['teacher']);
  if (auth.error) return authErrorResponse(auth);

  try {
    const params = await context.params;
    const classId = String(params?.id || '').trim();
    if (!classId) {
      return apiJson(
        { error: 'VALIDATION_ERROR', message: 'Class ID is required.' },
        400
      );
    }

    const repo = getRepository();
    const pack = await repo.getOfflinePack(auth.user, classId);
    return apiJson({ ok: true, pack });
  } catch (err) {
    return apiError(err, 403, 'OFFLINE_PACK_FAILED');
  }
}
