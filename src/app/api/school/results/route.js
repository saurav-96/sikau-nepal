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
    const { searchParams } = new URL(request.url);
    const learnerId = searchParams.get('learnerId') || undefined;
    const repo = getRepository();
    const results = await repo.listTermResults(auth.user, learnerId);
    return apiJson({ ok: true, results });
  } catch (err) {
    return apiError(err, 500, 'TERM_RESULTS_LIST_FAILED');
  }
}

async function handleUpsert(request) {
  const auth = await requireSessionUser(request, ['school']);
  if (auth.error) return authErrorResponse(auth);

  try {
    const body = await readJsonBody(request);
    const learnerId = String(body.learnerId || '').trim();
    const subjectName = String(body.subjectName || body.subject_name || '').trim();
    const termName = String(body.termName || body.term_name || '').trim();
    const marks = Number(body.marksObtained ?? body.marks_obtained ?? body.marks);
    const maxMarks = Number(body.maxMarks ?? body.max_marks ?? 100);

    if (!learnerId || !subjectName || !termName) {
      return apiJson(
        {
          error: 'VALIDATION_ERROR',
          message: 'learnerId, subjectName, and termName are required.',
        },
        400
      );
    }

    if (!Number.isFinite(marks) || !Number.isFinite(maxMarks) || maxMarks <= 0 || marks < 0 || marks > maxMarks) {
      return apiJson(
        {
          error: 'INVALID_MARKS',
          message: 'Marks must be a valid number between 0 and maximum marks.',
        },
        400
      );
    }

    const repo = getRepository();
    const saved = await repo.upsertTermResult(auth.user, {
      id: body.id || undefined,
      learnerId,
      enrolmentId: body.enrolmentId || undefined,
      academicYear: String(body.academicYear || body.academic_year || '2082').trim(),
      termName,
      subjectName,
      marksObtained: marks,
      maxMarks,
      sourceType: body.sourceType || body.source_type || 'school_term',
      examSymbolNo: body.examSymbolNo || body.exam_symbol_no || null,
      verificationStatus:
        body.verificationStatus ||
        body.verification_status ||
        (body.verified === false ? 'draft' : 'verified'),
    });
    return apiJson({ ok: true, result: saved }, 201);
  } catch (err) {
    return apiError(err, 400, 'TERM_RESULT_SAVE_FAILED');
  }
}

export async function POST(request) {
  return handleUpsert(request);
}

export async function PATCH(request) {
  return handleUpsert(request);
}
