import { requireSessionUser } from '@/lib/auth/session';
import { getRepository } from '@/lib/data';
import {
  apiError,
  apiJson,
  authErrorResponse,
  readJsonBody,
} from '@/app/api/_helpers';

function normalizeActivityStatus(status, action) {
  if (action === 'start') return 'started';
  if (action === 'finish' || action === 'retest') return 'completed';
  if (status === 'planned') return 'suggested';
  if (status === 'in_progress') return 'started';
  if (['suggested', 'started', 'completed', 'opted_out'].includes(status)) return status;
  return undefined;
}

export async function GET(request) {
  const auth = await requireSessionUser(request, ['teacher']);
  if (auth.error) return authErrorResponse(auth);

  try {
    const { searchParams } = new URL(request.url);
    const sessionId = String(searchParams.get('sessionId') || '').trim();
    const skillId = searchParams.get('skillId') || undefined;
    const questionId = searchParams.get('questionId') || undefined;
    if (!sessionId) {
      return apiJson(
        { error: 'VALIDATION_ERROR', message: 'sessionId query parameter is required.' },
        400
      );
    }

    const repo = getRepository();
    const plan = await repo.getSathiRecommendations(auth.user, sessionId, skillId, {
      questionId,
    });
    return apiJson({ ok: true, plan });
  } catch (err) {
    return apiError(err, 400, 'SATHI_PLAN_FAILED');
  }
}

export async function POST(request) {
  const auth = await requireSessionUser(request, ['teacher']);
  if (auth.error) return authErrorResponse(auth);

  try {
    const body = await readJsonBody(request);
    const repo = getRepository();
    const action = String(body.action || 'compute').trim().toLowerCase();

    if (action === 'compute') {
      const sessionId = String(body.sessionId || '').trim();
      if (!sessionId) {
        return apiJson(
          { error: 'VALIDATION_ERROR', message: 'sessionId is required.' },
          400
        );
      }
      const optedOut = Array.isArray(body.optedOutEnrolmentIds)
        ? body.optedOutEnrolmentIds
        : Array.isArray(body.optOutEnrolmentIds)
          ? body.optOutEnrolmentIds
          : [];

      const plan = await repo.getSathiRecommendations(auth.user, sessionId, body.skillId, {
        questionId: body.questionId || undefined,
        excludedPairs: Array.isArray(body.excludedPairs) ? body.excludedPairs : [],
        optedOutEnrolmentIds: optedOut,
        helpRequestIds: Array.isArray(body.helpRequestIds) ? body.helpRequestIds : [],
        maxTutorLoad: body.maxTutorLoad,
      });
      return apiJson({ ok: true, plan });
    }

    if (action === 'update' || action === 'start' || action === 'finish' || action === 'retest' || body.activityId) {
      const activityId = String(body.activityId || body.id || '').trim();
      if (!activityId) {
        return apiJson(
          { error: 'VALIDATION_ERROR', message: 'activityId is required.' },
          400
        );
      }
      const normalizedStatus = normalizeActivityStatus(body.status, action);
      const updated = await repo.updatePeerActivity(auth.user, activityId, {
        status: normalizedStatus,
        tutorEnrolmentId: body.tutorEnrolmentId,
        activityType: body.activityType,
        explanationReason: body.explanationReason || body.reason,
        retestBeforeChoice: body.retestBeforeChoice,
        retestAfterChoice: body.retestAfterChoice ?? body.retestChoice,
        retestPassed: body.retestPassed ?? body.retestCorrect,
        nextReviewDate: body.nextReviewDate,
      });
      return apiJson({ ok: true, activity: updated });
    }

    const saved = await repo.savePeerActivity(auth.user, {
      sessionId: body.sessionId,
      skillId: body.skillId,
      activityType: body.activityType || 'pair',
      tutorEnrolmentId: body.tutorEnrolmentId || null,
      learnerEnrolmentId: body.learnerEnrolmentId,
      explanationReason: body.explanationReason || body.reason || 'Teacher-selected support activity.',
      status: normalizeActivityStatus(body.status, 'save') || 'suggested',
      teacherEdited: Boolean(body.teacherEdited),
      retestBeforeChoice: body.retestBeforeChoice || null,
      retestAfterChoice: body.retestAfterChoice ?? body.retestChoice ?? null,
      retestPassed: body.retestPassed ?? body.retestCorrect ?? null,
      nextReviewDate: body.nextReviewDate || null,
    });
    return apiJson({ ok: true, activity: saved }, 201);
  } catch (err) {
    return apiError(err, 400, 'SATHI_ACTION_FAILED');
  }
}
