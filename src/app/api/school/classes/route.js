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
    const classes = await repo.listSchoolClasses(auth.user);
    return apiJson({ ok: true, classes });
  } catch (err) {
    return apiError(err, 500, 'SCHOOL_CLASSES_LIST_FAILED');
  }
}

export async function POST(request) {
  const auth = await requireSessionUser(request, ['school']);
  if (auth.error) return authErrorResponse(auth);

  try {
    const body = await readJsonBody(request);
    const name = String(body.name || '').trim();
    const grade = String(body.grade || '').trim();
    const section = String(body.section || 'A').trim();
    const academicYear = String(body.academicYear || body.academic_year || '2083 BS').trim();

    if (!name || !grade) {
      return apiJson(
        { error: 'VALIDATION_ERROR', message: 'Class name and grade are required.' },
        400
      );
    }

    const repo = getRepository();
    const created = await repo.createClass(auth.user, {
      name,
      grade,
      section,
      academicYear,
    });
    return apiJson({ ok: true, class: created }, 201);
  } catch (err) {
    return apiError(err, 400, 'CLASS_CREATE_FAILED');
  }
}

export async function PATCH(request) {
  const auth = await requireSessionUser(request, ['school']);
  if (auth.error) return authErrorResponse(auth);

  try {
    const body = await readJsonBody(request);
    const classId = String(body.classId || body.id || '').trim();
    if (!classId) {
      return apiJson(
        { error: 'VALIDATION_ERROR', message: 'classId is required.' },
        400
      );
    }

    const repo = getRepository();
    const updated = await repo.updateClass(auth.user, classId, {
      name: body.name,
      grade: body.grade,
      section: body.section,
      academicYear: body.academicYear || body.academic_year,
    });
    return apiJson({ ok: true, class: updated });
  } catch (err) {
    return apiError(err, 400, 'CLASS_UPDATE_FAILED');
  }
}

export async function DELETE(request) {
  const auth = await requireSessionUser(request, ['school']);
  if (auth.error) return authErrorResponse(auth);

  try {
    const { searchParams } = new URL(request.url);
    let classId = searchParams.get('classId') || searchParams.get('id');
    if (!classId) {
      const body = await readJsonBody(request);
      classId = body.classId || body.id;
    }
    if (!classId) {
      return apiJson(
        { error: 'VALIDATION_ERROR', message: 'classId is required to archive a class.' },
        400
      );
    }

    const repo = getRepository();
    const archived = await repo.archiveClass(auth.user, String(classId));
    return apiJson({ ok: true, archived });
  } catch (err) {
    return apiError(err, 400, 'CLASS_ARCHIVE_FAILED');
  }
}
