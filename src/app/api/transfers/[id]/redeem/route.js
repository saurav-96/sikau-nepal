import { requireSessionUser } from '@/lib/auth/session';
import { getRepository } from '@/lib/data';
import {
  apiError,
  apiJson,
  authErrorResponse,
  readJsonBody,
} from '@/app/api/_helpers';

export async function POST(request, context) {
  const auth = await requireSessionUser(request, ['school']);
  if (auth.error) return authErrorResponse(auth);

  try {
    const params = await context.params;
    const transferId = String(params?.id || '').trim();
    const body = await readJsonBody(request);
    const grantToken = String(body.grantToken || body.grant_token || '').trim();
    const targetClassId = String(body.targetClassId || body.target_class_id || '').trim();

    if (!transferId || !grantToken || !targetClassId) {
      return apiJson(
        {
          error: 'VALIDATION_ERROR',
          message: 'transferId, grantToken, and targetClassId are required to redeem a transfer.',
        },
        400
      );
    }

    const repo = getRepository();
    const result = await repo.redeemTransferGrant(auth.user, {
      transferId,
      grantToken,
      targetClassId,
    });

    return apiJson({ ok: true, ...result });
  } catch (err) {
    return apiError(err, 400, 'TRANSFER_REDEEM_FAILED');
  }
}
