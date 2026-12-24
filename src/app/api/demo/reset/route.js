import { isDemoMode } from '@/lib/config';
import { getRepository } from '@/lib/data';
import { apiError, apiJson } from '@/app/api/_helpers';

export async function POST() {
  if (!isDemoMode()) {
    return apiJson(
      {
        error: 'DEMO_MODE_DISABLED',
        message: 'Demo data reset is only available when explicit demo mode is enabled.',
      },
      403
    );
  }

  try {
    const repo = getRepository();
    const result = await repo.resetDemoData();
    return apiJson({
      ok: true,
      reset: true,
      mode: 'demo',
      summary: result || null,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    return apiError(err, 500, 'DEMO_RESET_FAILED');
  }
}
