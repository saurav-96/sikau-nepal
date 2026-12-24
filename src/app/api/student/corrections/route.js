import { requireSessionUser } from '@/lib/auth/session';
import { getRepository } from '@/lib/data';
import {
  apiError,
  apiJson,
  authErrorResponse,
  readJsonBody,
} from '@/app/api/_helpers';

export async function GET(request) {
  const auth = await requireSessionUser(request, ['student', 'teacher', 'school']);
  if (auth.error) return authErrorResponse(auth);

  try {
    const repo = getRepository();
    const requests = await repo.listCorrectionRequests(auth.user);
    return apiJson({ ok: true, requests });
  } catch (err) {
    return apiError(err, 500, 'CORRECTIONS_LIST_FAILED');
  }
}

export async function POST(request) {
  const auth = await requireSessionUser(request, ['student']);
  if (auth.error) return authErrorResponse(auth);

  try {
    const body = await readJsonBody(request);
    const targetType = String(body.targetType || body.target_type || body.fieldName || body.category || 'other').trim();
    const description = String(body.description || body.details || body.message || '').trim();
    if (!description || description.length < 5) {
      return apiJson(
        { error: 'VALIDATION_ERROR', message: 'Please describe what needs to be corrected (at least 5 characters).' },
        400
      );
    }

    const repo = getRepository();
    const created = await repo.createCorrectionRequest(auth.user, {
      targetType,
      targetId: body.targetId || body.target_id || null,
      description,
    });
    return apiJson({ ok: true, request: created }, 201);
  } catch (err) {
    return apiError(err, 400, 'CORRECTION_CREATE_FAILED');
  }
}

export async function PATCH(request) {
  const auth = await requireSessionUser(request, ['school', 'teacher']);
  if (auth.error) return authErrorResponse(auth);

  try {
    const body = await readJsonBody(request);
    const requestId = String(body.requestId || body.id || '').trim();
    const status = String(body.status || 'resolved').trim().toLowerCase();
    const resolutionNote = String(body.resolutionNote || body.resolution_note || '').trim();

    if (!requestId || !['in_review', 'resolved', 'rejected'].includes(status)) {
      return apiJson(
        {
          error: 'VALIDATION_ERROR',
          message: 'requestId and a valid status (in_review, resolved, rejected) are required.',
        },
        400
      );
    }

    const repo = getRepository();
    const updated = await repo.resolveCorrectionRequest(auth.user, requestId, {
      status,
      resolutionNote,
    });
    return apiJson({ ok: true, request: updated });
  } catch (err) {
    return apiError(err, 400, 'CORRECTION_RESOLVE_FAILED');
  }
}
