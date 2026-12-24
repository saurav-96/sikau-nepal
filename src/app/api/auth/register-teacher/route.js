import { getRepository } from '@/lib/data';
import { checkRateLimit } from '@/lib/auth/rate-limit';
import {
  apiError,
  apiJson,
  applyRateLimit,
  readJsonBody,
} from '@/app/api/_helpers';

export async function POST(request) {
  const limited = applyRateLimit(checkRateLimit, request, 'register-teacher', {
    maxAttempts: 8,
    windowMs: 60 * 1000,
  });
  if (limited) return limited;

  try {
    const body = await readJsonBody(request);
    const fullName = String(body.fullName || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const schoolId = body.schoolId ? String(body.schoolId).trim() : null;
    const directoryId = body.directoryId ? String(body.directoryId).trim() : null;
    const requestedSubjects = Array.isArray(body.requestedSubjects)
      ? body.requestedSubjects.map((s) => String(s).trim()).filter(Boolean)
      : typeof body.requestedSubjects === 'string'
        ? body.requestedSubjects.split(',').map((s) => s.trim()).filter(Boolean)
        : [];
    const requestedClasses = Array.isArray(body.requestedClasses)
      ? body.requestedClasses.map((s) => String(s).trim()).filter(Boolean)
      : typeof body.requestedClasses === 'string'
        ? body.requestedClasses.split(',').map((s) => s.trim()).filter(Boolean)
        : [];

    if (!fullName || !email || password.length < 8) {
      return apiJson(
        {
          error: 'VALIDATION_ERROR',
          message: 'Full name, valid email, and a password of at least 8 characters are required.',
        },
        400
      );
    }

    if (!schoolId && !directoryId) {
      return apiJson(
        {
          error: 'SCHOOL_REQUIRED',
          message: 'Please select a verified school or campus first.',
        },
        400
      );
    }

    const repo = getRepository();
    const result = await repo.registerTeacher({
      directoryId,
      schoolId,
      fullName,
      email,
      password,
      requestedSubjects,
      requestedClasses,
    });

    return apiJson(
      {
        ok: true,
        status: 'pending',
        message: 'Teacher registration submitted. A verified school administrator must approve your access.',
        registration: result,
      },
      201
    );
  } catch (err) {
    return apiError(err, 400, 'TEACHER_REGISTRATION_FAILED');
  }
}
