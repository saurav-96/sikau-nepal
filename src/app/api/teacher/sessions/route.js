import { requireSessionUser } from '@/lib/auth/session';
import { getRepository } from '@/lib/data';
import {
  apiError,
  apiJson,
  authErrorResponse,
  readJsonBody,
} from '@/app/api/_helpers';

export async function GET(request) {
  const auth = await requireSessionUser(request, ['teacher']);
  if (auth.error) return authErrorResponse(auth);

  try {
    const { searchParams } = new URL(request.url);
    const classId = searchParams.get('classId');
    if (!classId) {
      return apiJson(
        { error: 'VALIDATION_ERROR', message: 'classId query parameter is required.' },
        400
      );
    }

    const repo = getRepository();
    const sessions = await repo.listSessions(auth.user, classId);
    return apiJson({ ok: true, sessions });
  } catch (err) {
    return apiError(err, 403, 'TEACHER_SESSIONS_LIST_FAILED');
  }
}

export async function POST(request) {
  const auth = await requireSessionUser(request, ['teacher']);
  if (auth.error) return authErrorResponse(auth);

  try {
    const body = await readJsonBody(request);
    const repo = getRepository();

    if (body.kind === 'question' || (body.sessionId && (body.promptEn || body.prompt_en))) {
      const sessionId = String(body.sessionId || body.session_id || '').trim();
      const promptEn = String(body.promptEn || body.prompt_en || '').trim();
      const promptNe = String(body.promptNe || body.prompt_ne || promptEn).trim();
      const questionType = String(body.questionType || body.question_type || 'knowledge_check').trim();
      if (!sessionId || !promptEn) {
        return apiJson(
          { error: 'VALIDATION_ERROR', message: 'sessionId and promptEn are required.' },
          400
        );
      }

      const question = await repo.createQuestion(auth.user, sessionId, {
        skillId: body.skillId || body.skill_id || null,
        questionType,
        promptEn,
        promptNe,
        optionsJson: body.optionsJson || body.options || null,
        answerKey: body.answerKey || body.answer_key || null,
        orderIndex: body.orderIndex,
      });
      return apiJson({ ok: true, question }, 201);
    }

    const classId = String(body.classId || body.class_id || '').trim();
    const title = String(body.title || '').trim();
    if (!classId || !title) {
      return apiJson(
        { error: 'VALIDATION_ERROR', message: 'classId and session title are required.' },
        400
      );
    }

    const session = await repo.createSession(auth.user, {
      classId,
      subjectId: body.subjectId || body.subject_id || null,
      skillId: body.skillId || body.skill_id || null,
      title,
      mode: body.mode === 'paper_tally' ? 'paper_tally' : 'live',
      initialQuestion: body.initialQuestion || null,
    });

    return apiJson({ ok: true, session }, 201);
  } catch (err) {
    return apiError(err, 400, 'TEACHER_SESSION_CREATE_FAILED');
  }
}

export async function PUT(request) {
  const auth = await requireSessionUser(request, ['teacher']);
  if (auth.error) return authErrorResponse(auth);

  try {
    const body = await readJsonBody(request);
    const sessionId = String(body.sessionId || body.session_id || '').trim();
    const questionId = String(body.questionId || body.question_id || '').trim();
    if (!sessionId || !questionId) {
      return apiJson(
        { error: 'VALIDATION_ERROR', message: 'sessionId and questionId are required.' },
        400
      );
    }

    const repo = getRepository();
    const payload = body.paperTally
      ? { mode: 'paper_tally', paperTally: body.paperTally }
      : Array.isArray(body.entries)
        ? body.entries
        : body.entry
          ? [body.entry]
          : [];

    const result = await repo.recordResponses(auth.user, sessionId, questionId, payload);
    return apiJson({ ok: true, ...result });
  } catch (err) {
    return apiError(err, 400, 'RECORD_RESPONSES_FAILED');
  }
}
