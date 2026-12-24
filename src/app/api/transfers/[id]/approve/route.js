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
    const action = String(body.action || 'approve').trim().toLowerCase();

    if (!transferId || !['approve', 'deny', 'revoke'].includes(action)) {
      return apiJson(
        {
          error: 'VALIDATION_ERROR',
          message: 'Valid transfer ID and action (approve, deny, revoke) are required.',
        },
        400
      );
    }

    const selectedFields = Array.isArray(body.selectedFields)
      ? body.selectedFields.map((f) => String(f).trim()).filter(Boolean)
      : undefined;
    const expiryHours = body.expiryHours !== undefined ? Number(body.expiryHours) : 72;

    const repo = getRepository();
    const result = await repo.reviewTransferRequest(auth.user, transferId, {
      action,
      selectedFields,
      expiryHours,
      decisionNote: String(body.decisionNote || body.note || '').trim(),
    });

    return apiJson({ ok: true, ...result });
  } catch (err) {
    return apiError(err, 400, 'TRANSFER_REVIEW_FAILED');
  }
}
