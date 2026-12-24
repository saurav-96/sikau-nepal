import { requireSessionUser } from '@/lib/auth/session';
import { getRepository } from '@/lib/data';
import {
  apiError,
  apiJson,
  authErrorResponse,
  readJsonBody,
} from '@/app/api/_helpers';

async function handleSaveReview(request) {
  const auth = await requireSessionUser(request, ['teacher']);
  if (auth.error) return authErrorResponse(auth);

  try {
    const body = await readJsonBody(request);
    const learnerId = String(body.learnerId || body.learner_id || '').trim();
    const enrolmentId = String(body.enrolmentId || body.enrolment_id || '').trim();
    const skillId = String(body.skillId || body.skill_id || '').trim();
    const status = String(body.status || '').trim();

    if ((!learnerId && !enrolmentId) || !skillId || !['not_checked', 'practising', 'demonstrated'].includes(status)) {
      return apiJson(
        {
          error: 'VALIDATION_ERROR',
          message:
            'learnerId (or enrolmentId), skillId, and a valid status (not_checked, practising, demonstrated) are required.',
        },
        400
      );
    }

    const strengthEn = String(body.strengthEn ?? body.strengthNote ?? body.strength_note ?? '').trim();
    const strengthNe = String(body.strengthNe ?? strengthEn).trim();
    const evidenceEn = String(body.evidenceEn ?? body.evidenceSummary ?? body.evidence_summary ?? '').trim();
    const evidenceNe = String(body.evidenceNe ?? evidenceEn).trim();
    const nextStepEn = String(body.nextStepEn ?? body.nextActivity ?? body.next_activity ?? '').trim();
    const nextStepNe = String(body.nextStepNe ?? nextStepEn).trim();
    const nextCheckDate = body.nextCheckDate ?? body.nextReviewDate ?? body.next_review_date ?? null;

    const repo = getRepository();
    const review = await repo.saveSkillReview(auth.user, {
      id: body.id || undefined,
      learnerId: learnerId || undefined,
      enrolmentId: enrolmentId || undefined,
      sessionId: body.sessionId || body.session_id || null,
      skillId,
      status,
      strengthEn,
      strengthNe,
      evidenceEn,
      evidenceNe,
      nextStepEn,
      nextStepNe,
      nextCheckDate,
    });

    return apiJson({ ok: true, review }, 201);
  } catch (err) {
    return apiError(err, 400, 'SKILL_REVIEW_SAVE_FAILED');
  }
}

export async function POST(request) {
  return handleSaveReview(request);
}

export async function PATCH(request) {
  return handleSaveReview(request);
}
