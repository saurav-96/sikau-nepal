import { requireSessionUser } from '@/lib/auth/session';
import { getRepository } from '@/lib/data';
import { apiError, apiJson, authErrorResponse } from '@/app/api/_helpers';

export async function GET(request) {
  const auth = await requireSessionUser(request, ['student']);
  if (auth.error) return authErrorResponse(auth);

  try {
    const repo = getRepository();
    const overview = await repo.getStudentOverview(auth.user);
    return apiJson({ ok: true, ...overview });
  } catch (err) {
    return apiError(err, 500, 'STUDENT_OVERVIEW_FAILED');
  }
}
