import { requireSessionUser } from '@/lib/auth/session';
import { getRepository } from '@/lib/data';
import { parseRosterCsv } from '@/lib/domain/csv';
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
    const students = await repo.listSchoolStudents(auth.user);
    return apiJson({ ok: true, students });
  } catch (err) {
    return apiError(err, 500, 'SCHOOL_STUDENTS_LIST_FAILED');
  }
}

export async function POST(request) {
  const auth = await requireSessionUser(request, ['school']);
  if (auth.error) return authErrorResponse(auth);

  try {
    const body = await readJsonBody(request);
    const repo = getRepository();

    if (body.mode === 'csv_import' || body.csvText || Array.isArray(body.rows)) {
      const parsed = Array.isArray(body.rows)
        ? body.rows
        : parseRosterCsv(String(body.csvText || '')).rows || [];
      const rows = body.classId
        ? parsed.map((row) => ({ ...row, classId: row.classId || body.classId }))
        : parsed;
      const result = await repo.importStudentsCsv(auth.user, rows, {
        dryRun: Boolean(body.dryRun),
      });
      return apiJson({ ok: true, importResult: result }, body.dryRun ? 200 : 201);
    }

    const fullName = String(body.fullName || body.full_name || '').trim();
    const classId = String(body.classId || body.class_id || '').trim();
    if (!fullName || !classId) {
      return apiJson(
        { error: 'VALIDATION_ERROR', message: 'Student full name and class are required.' },
        400
      );
    }

    const enrolled = await repo.enrolStudent(auth.user, {
      fullName,
      classId,
      birthYear: body.birthYear ? Number(body.birthYear) : undefined,
      rollNumber: body.rollNumber || body.roll_number || '',
      localAlias: body.localAlias || body.local_alias || '',
      iemisStudentId: body.iemisStudentId || body.iemis_student_id || null,
      academicYear: body.academicYear || '2083 BS',
    });

    return apiJson({ ok: true, student: enrolled }, 201);
  } catch (err) {
    return apiError(err, 400, 'STUDENT_ENROL_FAILED');
  }
}

export async function PATCH(request) {
  const auth = await requireSessionUser(request, ['school']);
  if (auth.error) return authErrorResponse(auth);

  try {
    const body = await readJsonBody(request);
    const repo = getRepository();

    if (body.action === 'archive') {
      const enrolmentId = String(body.enrolmentId || body.id || '').trim();
      if (!enrolmentId) {
        return apiJson(
          { error: 'VALIDATION_ERROR', message: 'enrolmentId is required to archive enrolment.' },
          400
        );
      }
      const archived = await repo.archiveEnrolment(auth.user, enrolmentId);
      return apiJson({ ok: true, archived });
    }

    const learnerId = String(body.learnerId || body.id || '').trim();
    if (!learnerId) {
      return apiJson(
        { error: 'VALIDATION_ERROR', message: 'learnerId is required.' },
        400
      );
    }

    const updated = await repo.updateStudent(auth.user, learnerId, {
      fullName: body.fullName,
      birthYear: body.birthYear !== undefined ? Number(body.birthYear) : undefined,
      classId: body.classId,
      rollNumber: body.rollNumber,
      localAlias: body.localAlias,
      iemisStudentId: body.iemisStudentId,
    });
    return apiJson({ ok: true, student: updated });
  } catch (err) {
    return apiError(err, 400, 'STUDENT_UPDATE_FAILED');
  }
}

export async function PUT(request) {
  const auth = await requireSessionUser(request, ['school']);
  if (auth.error) return authErrorResponse(auth);

  try {
    const body = await readJsonBody(request);
    const learnerId = String(body.learnerId || '').trim();
    if (!learnerId) {
      return apiJson(
        { error: 'VALIDATION_ERROR', message: 'learnerId is required to issue an activation invite.' },
        400
      );
    }

    const repo = getRepository();
    const invitation = await repo.issueStudentInvitation(auth.user, learnerId);
    return apiJson({ ok: true, invitation }, 201);
  } catch (err) {
    return apiError(err, 400, 'INVITATION_ISSUE_FAILED');
  }
}
