import { requireSessionUser } from '@/lib/auth/session';
import { getRepository } from '@/lib/data';
import { apiError, apiJson, authErrorResponse } from '@/app/api/_helpers';

export async function GET(request) {
  const auth = await requireSessionUser(request, ['teacher']);
  if (auth.error) return authErrorResponse(auth);

  try {
    const { searchParams } = new URL(request.url);
    const cursor = searchParams.get('cursor') || null;
    const classId = searchParams.get('classId') || null;

    const repo = getRepository();
    const changes = await repo.pullChanges(auth.user, { cursor, classId });
    return apiJson({
      ok: true,
      nextCursor: changes?.cursor || new Date().toISOString(),
      ...changes,
    });
  } catch (err) {
    return apiError(err, 403, 'PULL_CHANGES_FAILED');
  }
}
