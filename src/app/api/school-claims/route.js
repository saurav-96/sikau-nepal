import { getRepository } from '@/lib/data';
import { checkRateLimit } from '@/lib/auth/rate-limit';
import {
  apiError,
  apiJson,
  applyRateLimit,
  readJsonBody,
} from '@/app/api/_helpers';

export async function GET(request) {
  const limited = applyRateLimit(checkRateLimit, request, 'school-lookup', {
    maxAttempts: 20,
    windowMs: 60 * 1000,
  });
  if (limited) return limited;

  try {
    const { searchParams } = new URL(request.url);
    const code = String(searchParams.get('code') || searchParams.get('q') || '').trim();
    if (!code || code.length < 3) {
      return apiJson(
        {
          error: 'VALIDATION_ERROR',
          message: 'Enter an IEMIS code, PAN, or school name (at least 3 characters).',
        },
        400
      );
    }

    const repo = getRepository();
    const matches = await repo.lookupSchoolDirectory(code);
    const list = Array.isArray(matches) ? matches : [];

    return apiJson({
      ok: true,
      query: code,
      matches: list,
      needsCampusDisambiguation: list.length > 1,
    });
  } catch (err) {
    return apiError(err, 400, 'SCHOOL_LOOKUP_FAILED');
  }
}

export async function POST(request) {
  const limited = applyRateLimit(checkRateLimit, request, 'school-claim-create', {
    maxAttempts: 6,
    windowMs: 60 * 1000,
  });
  if (limited) return limited;

  try {
    const body = await readJsonBody(request);
    const directoryId = String(body.directoryId || '').trim();
    const submittedCode = String(body.submittedCode || body.code || '').trim();
    const representativeName = String(body.representativeName || '').trim();
    const representativeRole = String(body.representativeRole || 'Principal').trim();
    const verifiedContact = String(body.verifiedContact || body.contact || '').trim();

    if (!directoryId || !representativeName || !verifiedContact) {
      return apiJson(
        {
          error: 'VALIDATION_ERROR',
          message: 'Selected school campus, representative name, and contact details are required.',
        },
        400
      );
    }

    const repo = getRepository();
    const claim = await repo.submitSchoolClaim({
      directoryId,
      submittedCode: submittedCode || directoryId,
      representativeName,
      representativeRole,
      verifiedContact,
    });

    return apiJson(
      {
        ok: true,
        status: 'pending',
        message:
          'School claim submitted for operator verification. Self-approval is disabled; an administrator must verify and approve this claim before school activation.',
        claim,
      },
      201
    );
  } catch (err) {
    return apiError(err, 400, 'SCHOOL_CLAIM_FAILED');
  }
}
