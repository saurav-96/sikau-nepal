import { requireSessionUser } from '@/lib/auth/session';
import { getRepository } from '@/lib/data';
import { apiError, apiJson, authErrorResponse } from '@/app/api/_helpers';

export async function GET(request) {
  const auth = await requireSessionUser(request, ['teacher']);
  if (auth.error) return authErrorResponse(auth);

  try {
    const { searchParams } = new URL(request.url);
    const classId = searchParams.get('classId');
    const repo = getRepository();

    if (classId) {
      const workspace = await repo.getClassWorkspace(auth.user, classId);
      return apiJson({ ok: true, workspace });
    }

    const classes = await repo.listTeacherClasses(auth.user);
    return apiJson({ ok: true, classes });
  } catch (err) {
    return apiError(err, 403, 'TEACHER_CLASSES_FAILED');
  }
}
