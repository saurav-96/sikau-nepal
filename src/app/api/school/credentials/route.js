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
    const { searchParams } = new URL(request.url);
    const learnerId = searchParams.get('learnerId') || undefined;
    const repo = getRepository();
    const credentials = await repo.listCredentials(auth.user, learnerId);
    return apiJson({ ok: true, credentials });
  } catch (err) {
    return apiError(err, 500, 'CREDENTIALS_LIST_FAILED');
  }
}

export async function POST(request) {
  const auth = await requireSessionUser(request, ['school']);
  if (auth.error) return authErrorResponse(auth);

  try {
    const body = await readJsonBody(request);
    const learnerId = String(body.learnerId || '').trim();
    if (!learnerId) {
      return apiJson(
        { error: 'VALIDATION_ERROR', message: 'learnerId is required to reissue QR credential.' },
        400
      );
    }

    const repo = getRepository();
    const reissued = await repo.reissueCredential(auth.user, learnerId);
    return apiJson({ ok: true, credential: reissued }, 201);
  } catch (err) {
    return apiError(err, 400, 'CREDENTIAL_REISSUE_FAILED');
  }
}
