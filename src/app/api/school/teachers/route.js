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
    const teachers = await repo.listSchoolTeachers(auth.user);
    return apiJson({ ok: true, teachers });
  } catch (err) {
    return apiError(err, 500, 'SCHOOL_TEACHERS_LIST_FAILED');
  }
}

export async function PATCH(request) {
  const auth = await requireSessionUser(request, ['school']);
  if (auth.error) return authErrorResponse(auth);

  try {
    const body = await readJsonBody(request);
    const membershipId = String(body.membershipId || body.id || '').trim();
    const action = String(body.action || '').trim().toLowerCase();
    const classIds = Array.isArray(body.classIds) ? body.classIds : undefined;
    const subjectIds = Array.isArray(body.subjectIds) ? body.subjectIds : undefined;

    if (!membershipId || !['approve', 'reject', 'revoke', 'assign', 'update_assignments'].includes(action)) {
      return apiJson(
        {
          error: 'VALIDATION_ERROR',
          message: 'membershipId and a valid action (approve, reject, revoke, assign) are required.',
        },
        400
      );
    }

    const repo = getRepository();
    const result = await repo.reviewTeacherRequest(auth.user, membershipId, {
      action: action === 'assign' ? 'update_assignments' : action,
      classIds: classIds || [],
      subjectIds: subjectIds || [],
    });
    return apiJson({ ok: true, teacher: result });
  } catch (err) {
    return apiError(err, 400, 'TEACHER_REVIEW_FAILED');
  }
}
