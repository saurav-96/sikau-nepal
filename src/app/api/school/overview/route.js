import { requireSessionUser } from '@/lib/auth/session';
import { getRepository } from '@/lib/data';
import { apiError, apiJson, authErrorResponse } from '@/app/api/_helpers';

export async function GET(request) {
  const auth = await requireSessionUser(request, ['school']);
  if (auth.error) return authErrorResponse(auth);

  try {
    const repo = getRepository();
    const overview = await repo.getSchoolOverview(auth.user);
    return apiJson({ ok: true, ...overview });
  } catch (err) {
    return apiError(err, 500, 'SCHOOL_OVERVIEW_FAILED');
  }
}
