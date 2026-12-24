import { getAppMode, isDemoMode } from '@/lib/config';
import { getSessionUser } from '@/lib/auth/session';
import { apiError, apiJson } from '@/app/api/_helpers';

export async function GET(request) {
  try {
    const user = await getSessionUser(request);
    return apiJson({
      authenticated: Boolean(user),
      user: user || null,
      mode: getAppMode(),
      demoMode: isDemoMode(),
    });
  } catch (err) {
    return apiError(err, 500, 'AUTH_CHECK_FAILED');
  }
}
