import { requireSessionUser } from '@/lib/auth/session';
import { getRepository } from '@/lib/data';
import { apiError, apiJson, authErrorResponse } from '@/app/api/_helpers';

export async function GET(request) {
  const auth = await requireSessionUser(request, ['school']);
  if (auth.error) return authErrorResponse(auth);

  try {
    const { searchParams } = new URL(request.url);
    const limit = Math.min(200, Math.max(1, Number(searchParams.get('limit') || 50)));
    const repo = getRepository();
    const events = await repo.listAuditEvents(auth.user, { limit });
    return apiJson({ ok: true, events });
  } catch (err) {
    return apiError(err, 500, 'AUDIT_LIST_FAILED');
  }
}
