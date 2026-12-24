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
    const transfers = await repo.listTransfers(auth.user);
    return apiJson({ ok: true, ...transfers });
  } catch (err) {
    return apiError(err, 500, 'TRANSFERS_LIST_FAILED');
  }
}

export async function POST(request) {
  const auth = await requireSessionUser(request, ['school']);
  if (auth.error) return authErrorResponse(auth);

  try {
    const body = await readJsonBody(request);
    const rawToken = String(body.rawToken || body.token || '').trim();
    const purpose = String(body.purpose || '').trim();
    const authorityNote = String(body.authorityNote || body.authority_note || '').trim();
    const selectedFields = Array.isArray(body.selectedFields)
      ? body.selectedFields.map((f) => String(f).trim()).filter(Boolean)
      : ['learner_ref', 'full_name', 'skill_reviews', 'term_results'];

    if (!rawToken || !purpose || !authorityNote) {
      return apiJson(
        {
          error: 'VALIDATION_ERROR',
          message: 'Passport reference token, transfer purpose, and authority note are required.',
        },
        400
      );
    }

    const repo = getRepository();
    const transfer = await repo.createTransferRequest(auth.user, {
      rawToken,
      purpose,
      authorityNote,
      selectedFields,
    });

    return apiJson({ ok: true, transfer }, 201);
  } catch (err) {
    return apiError(err, 400, 'TRANSFER_REQUEST_FAILED');
  }
}
