import { requireSessionUser } from '@/lib/auth/session';
import { getRepository } from '@/lib/data';
import {
  apiError,
  apiJson,
  authErrorResponse,
  readJsonBody,
} from '@/app/api/_helpers';

export async function GET(request) {
  const auth = await requireSessionUser(request, ['school']);
  if (auth.error) return authErrorResponse(auth);

  try {
    const repo = getRepository();
    const settings = await repo.getIntegrationSettings(auth.user);
    return apiJson({ ok: true, settings });
  } catch (err) {
    return apiError(err, 500, 'INTEGRATION_SETTINGS_FAILED');
  }
}

export async function PATCH(request) {
  const auth = await requireSessionUser(request, ['school']);
  if (auth.error) return authErrorResponse(auth);

  try {
    const body = await readJsonBody(request);
    const origins = Array.isArray(body.allowedEmbedOrigins)
      ? body.allowedEmbedOrigins
      : typeof body.allowedEmbedOrigins === 'string'
        ? body.allowedEmbedOrigins
            .split(/[\n,]/)
            .map((item) => item.trim())
            .filter(Boolean)
        : [];

    for (const origin of origins) {
      try {
        const parsed = new URL(origin);
        if (!['http:', 'https:'].includes(parsed.protocol) || parsed.origin !== origin) {
          return apiJson(
            {
              error: 'INVALID_ORIGIN',
              message: `Invalid embed origin "${origin}". Use exact origin format like https://erp.school.edu.np.`,
            },
            400
          );
        }
      } catch {
        return apiJson(
          {
            error: 'INVALID_ORIGIN',
            message: `Invalid embed origin "${origin}".`,
          },
          400
        );
      }
    }

    const repo = getRepository();
    const updated = await repo.updateIntegrationSettings(auth.user, {
      allowedEmbedOrigins: origins,
    });
    return apiJson({ ok: true, settings: updated });
  } catch (err) {
    return apiError(err, 400, 'INTEGRATION_UPDATE_FAILED');
  }
}
