import { createInitialDemoStore } from '../data/fixtures.js';
import { createDemoCore } from '../data/demo-core.js';
import { parseRosterCsv } from '../domain/csv.js';

const STORE_KEY = 'sikau_static_demo_store_v3';
const SESSION_KEY = 'sikau_static_demo_session_v1';
const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || '';

let cachedStaticRepo = null;
let memoryFallbackStore = null;
let memoryFallbackSession = null;

function readStorage(key) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key, value) {
  try {
    if (value === null || value === undefined) {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, value);
    }
  } catch {
    // Ignore quota or private-mode restrictions; fallback stays in memory
  }
}

function readStaticStore() {
  writeStorage('sikau_static_demo_store_v1', null);
  writeStorage('sikau_static_demo_store_v2', null);
  const raw = readStorage(STORE_KEY);
  if (raw) {
    try {
      return JSON.parse(raw);
    } catch {
      // Re-seed if corrupted
    }
  }
  if (!memoryFallbackStore) {
    memoryFallbackStore = createInitialDemoStore();
    writeStorage(STORE_KEY, JSON.stringify(memoryFallbackStore));
  }
  return memoryFallbackStore;
}

function writeStaticStore(data) {
  memoryFallbackStore = data;
  writeStorage(STORE_KEY, JSON.stringify(data));
}

function resetStaticStore() {
  const initial = createInitialDemoStore();
  memoryFallbackStore = initial;
  writeStorage(STORE_KEY, JSON.stringify(initial));
  setStaticSessionUserId(null);
  return initial;
}

function getStaticSessionUserId() {
  const stored = readStorage(SESSION_KEY);
  return stored || memoryFallbackSession || null;
}

function setStaticSessionUserId(userId) {
  memoryFallbackSession = userId || null;
  writeStorage(SESSION_KEY, userId || null);
}

function getStaticRepo() {
  if (!cachedStaticRepo) {
    cachedStaticRepo = createDemoCore({
      storeLabel: 'browser-localStorage',
      readStore: readStaticStore,
      writeStore: writeStaticStore,
      resetStore: resetStaticStore,
    });
  }
  return cachedStaticRepo;
}

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store, max-age=0',
    },
  });
}

function errorResponse(err, fallbackStatus = 500, fallbackCode = 'INTERNAL_ERROR') {
  if (!err) {
    return jsonResponse({ error: fallbackCode, message: 'Unexpected error.' }, fallbackStatus);
  }
  const status = Number.isInteger(err.status) ? err.status : fallbackStatus;
  const code = err.code || err.error || fallbackCode;
  const message = status >= 500 ? 'An internal error occurred.' : err.message || 'Request failed.';
  const body = { error: code, message };
  if (err.details && status < 500) body.details = err.details;
  return jsonResponse(body, status);
}

async function readRequestJson(init, input) {
  let raw = init?.body;
  if (!raw && typeof Request !== 'undefined' && input instanceof Request) {
    try {
      raw = await input.clone().text();
    } catch {
      raw = '';
    }
  }
  if (!raw || typeof raw !== 'string' || !raw.trim()) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    const err = new Error('Invalid JSON request body.');
    err.status = 400;
    err.code = 'INVALID_JSON';
    throw err;
  }
}

async function getLiveSessionUser(repo) {
  const userId = getStaticSessionUserId();
  if (!userId) return null;
  const ctx = await repo.getUserAuthContext(userId);
  if (!ctx || ctx.status !== 'approved') {
    setStaticSessionUserId(null);
    return null;
  }
  if (ctx.expiresAt && new Date(ctx.expiresAt).getTime() <= Date.now()) {
    setStaticSessionUserId(null);
    return null;
  }
  return ctx;
}

async function requireStaticUser(repo, allowedRoles = []) {
  const user = await getLiveSessionUser(repo);
  if (!user) {
    return { error: jsonResponse({ error: 'UNAUTHENTICATED', message: 'Authentication is required.' }, 401) };
  }
  if (allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
    return {
      error: jsonResponse(
        { error: 'FORBIDDEN_PORTAL', message: 'You do not have permission to access this portal or resource.' },
        403
      ),
    };
  }
  return { user };
}

function normalizeApiPath(urlString) {
  const url = new URL(urlString, window.location.origin);
  if (url.origin !== window.location.origin) return null;
  let pathname = url.pathname;
  if (BASE_PATH && pathname.startsWith(BASE_PATH)) {
    pathname = pathname.slice(BASE_PATH.length) || '/';
  }
  if (pathname.length > 1 && pathname.endsWith('/')) {
    pathname = pathname.slice(0, -1);
  }
  if (!pathname.startsWith('/api/')) return null;
  return { pathname, searchParams: url.searchParams };
}

async function handleStaticApiRequest(input, init = {}) {
  const rawUrl = typeof input === 'string' ? input : input?.url || '';
  const parsed = normalizeApiPath(rawUrl);
  if (!parsed) return null;

  const method = String(init?.method || (typeof Request !== 'undefined' && input instanceof Request ? input.method : 'GET')).toUpperCase();
  const { pathname, searchParams } = parsed;
  const repo = getStaticRepo();

  try {
    // Health
    if (pathname === '/api/health' && method === 'GET') {
      return jsonResponse({
        ok: true,
        service: 'sikau-nepal',
        mode: 'demo',
        demoMode: true,
        staticPagesDemo: true,
        supabaseConfigured: false,
        timestamp: new Date().toISOString(),
      });
    }

    // Auth endpoints
    if (pathname === '/api/auth/me' && method === 'GET') {
      const user = await getLiveSessionUser(repo);
      return jsonResponse({
        authenticated: Boolean(user),
        user: user || null,
        mode: 'demo',
        demoMode: true,
        staticPagesDemo: true,
      });
    }

    if (pathname === '/api/auth/login' && method === 'POST') {
      const body = await readRequestJson(init, input);
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');
      const expectedRole = body.role ? String(body.role).trim().toLowerCase() : null;
      if (!email || !password) {
        return jsonResponse({ error: 'MISSING_CREDENTIALS', message: 'Email and password are required.' }, 400);
      }
      const user = await repo.authenticateDemoUser(email, password, expectedRole);
      if (user.status && user.status !== 'approved') {
        return jsonResponse(
          {
            error: user.status === 'pending' ? 'ACCOUNT_PENDING' : 'ACCOUNT_REVOKED',
            message:
              user.status === 'pending'
                ? 'Your account is pending school administrator approval.'
                : 'Your school access is currently inactive or revoked.',
          },
          403
        );
      }
      setStaticSessionUserId(user.userId || user.id);
      return jsonResponse({ ok: true, demoMode: true, user });
    }

    if (pathname === '/api/auth/logout' && method === 'POST') {
      setStaticSessionUserId(null);
      return jsonResponse({ ok: true, signedOut: true });
    }

    if (pathname === '/api/auth/register-teacher' && method === 'POST') {
      const body = await readRequestJson(init, input);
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
        return jsonResponse(
          { error: 'VALIDATION_ERROR', message: 'Full name, valid email, and a password of at least 8 characters are required.' },
          400
        );
      }
      if (!schoolId && !directoryId) {
        return jsonResponse({ error: 'SCHOOL_REQUIRED', message: 'Please select a verified school or campus first.' }, 400);
      }
      const registration = await repo.registerTeacher({
        directoryId,
        schoolId,
        fullName,
        email,
        password,
        requestedSubjects,
        requestedClasses,
      });
      return jsonResponse(
        {
          ok: true,
          status: 'pending',
          message: 'Teacher registration submitted. A verified school administrator must approve your access.',
          registration,
        },
        201
      );
    }

    if (pathname === '/api/auth/activate-student' && method === 'POST') {
      const body = await readRequestJson(init, input);
      const invitationCode = String(body.invitationCode || body.code || '').trim();
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');
      const fullName = body.fullName ? String(body.fullName).trim() : undefined;
      if (!invitationCode || !email || password.length < 8) {
        return jsonResponse(
          {
            error: 'VALIDATION_ERROR',
            message: 'Invitation code, email, and a password of at least 8 characters are required.',
          },
          400
        );
      }
      const activation = await repo.activateStudent({ invitationCode, email, password, fullName });
      return jsonResponse(
        {
          ok: true,
          message: 'Student account activated. You can now sign in to the Student Portal.',
          activation,
        },
        201
      );
    }

    if (pathname === '/api/auth/reset-password' && method === 'POST') {
      const body = await readRequestJson(init, input);
      const email = String(body.email || '').trim().toLowerCase();
      if (!email || !email.includes('@')) {
        return jsonResponse({ error: 'VALIDATION_ERROR', message: 'Please enter a valid email address.' }, 400);
      }
      return jsonResponse({
        ok: true,
        demoMode: true,
        message: 'Sample mode does not send real emails. Use the sample account option to sign in.',
      });
    }

    // Demo Reset
    if (pathname === '/api/demo/reset' && method === 'POST') {
      const result = await repo.resetDemoData({ allowOutsideEnv: true });
      return jsonResponse({
        ok: true,
        reset: true,
        mode: 'demo',
        summary: result,
        timestamp: new Date().toISOString(),
      });
    }

    // School Claims & Directory Lookup
    if (pathname === '/api/school-claims') {
      if (method === 'GET') {
        const code = String(searchParams.get('code') || searchParams.get('q') || '').trim();
        if (!code || code.length < 3) {
          return jsonResponse(
            { error: 'VALIDATION_ERROR', message: 'Enter an IEMIS code, PAN, or school name (at least 3 characters).' },
            400
          );
        }
        const matches = await repo.lookupSchoolDirectory(code);
        const list = Array.isArray(matches) ? matches : [];
        return jsonResponse({ ok: true, query: code, matches: list, needsCampusDisambiguation: list.length > 1 });
      }
      if (method === 'POST') {
        const body = await readRequestJson(init, input);
        const directoryId = String(body.directoryId || '').trim();
        const submittedCode = String(body.submittedCode || body.code || '').trim();
        const representativeName = String(body.representativeName || '').trim();
        const representativeRole = String(body.representativeRole || 'Principal').trim();
        const verifiedContact = String(body.verifiedContact || body.contact || '').trim();
        if (!directoryId || !representativeName || !verifiedContact) {
          return jsonResponse(
            {
              error: 'VALIDATION_ERROR',
              message: 'Selected school campus, representative name, and contact details are required.',
            },
            400
          );
        }
        const claim = await repo.submitSchoolClaim({
          directoryId,
          submittedCode: submittedCode || directoryId,
          representativeName,
          representativeRole,
          verifiedContact,
        });
        return jsonResponse(
          {
            ok: true,
            status: 'pending',
            message:
              'School claim submitted for operator verification. Self-approval is disabled; an administrator must verify and approve this claim before school activation.',
            claim,
          },
          201
        );
      }
    }

    // Passport QR Resolver
    if (pathname === '/api/passport/resolve') {
      if (method === 'GET') {
        return jsonResponse(
          {
            error: 'METHOD_NOT_ALLOWED',
            message: 'Passport tokens must be submitted via POST JSON body, never in URL query strings.',
          },
          405
        );
      }
      if (method === 'POST') {
        const body = await readRequestJson(init, input);
        const rawToken = String(body.token || '').trim();
        if (!rawToken) {
          return jsonResponse({ error: 'MISSING_TOKEN', message: 'A passport reference token is required.' }, 400);
        }
        const actor = await getLiveSessionUser(repo);
        const resolved = await repo.resolvePassportToken(actor || null, rawToken);
        return jsonResponse({ ok: true, ...resolved });
      }
    }

    // School Admin routes
    if (pathname === '/api/school/overview' && method === 'GET') {
      const auth = await requireStaticUser(repo, ['school']);
      if (auth.error) return auth.error;
      const overview = await repo.getSchoolOverview(auth.user);
      return jsonResponse({ ok: true, ...overview });
    }

    if (pathname === '/api/school/classes') {
      const auth = await requireStaticUser(repo, ['school']);
      if (auth.error) return auth.error;
      if (method === 'GET') {
        return jsonResponse({ ok: true, classes: await repo.listSchoolClasses(auth.user) });
      }
      if (method === 'POST') {
        const body = await readRequestJson(init, input);
        const name = String(body.name || '').trim();
        const grade = String(body.grade || '').trim();
        if (!name || !grade) {
          return jsonResponse({ error: 'VALIDATION_ERROR', message: 'Class name and grade are required.' }, 400);
        }
        const created = await repo.createClass(auth.user, {
          name,
          grade,
          section: String(body.section || 'A').trim(),
          academicYear: String(body.academicYear || body.academic_year || '2083 BS').trim(),
        });
        return jsonResponse({ ok: true, class: created }, 201);
      }
      if (method === 'PATCH') {
        const body = await readRequestJson(init, input);
        const classId = String(body.classId || body.id || '').trim();
        if (!classId) return jsonResponse({ error: 'VALIDATION_ERROR', message: 'classId is required.' }, 400);
        const updated = await repo.updateClass(auth.user, classId, {
          name: body.name,
          grade: body.grade,
          section: body.section,
          academicYear: body.academicYear || body.academic_year,
        });
        return jsonResponse({ ok: true, class: updated });
      }
      if (method === 'DELETE') {
        let classId = searchParams.get('classId') || searchParams.get('id');
        if (!classId) {
          const body = await readRequestJson(init, input);
          classId = body.classId || body.id;
        }
        if (!classId) {
          return jsonResponse({ error: 'VALIDATION_ERROR', message: 'classId is required to archive a class.' }, 400);
        }
        return jsonResponse({ ok: true, archived: await repo.archiveClass(auth.user, String(classId)) });
      }
    }

    if (pathname === '/api/school/teachers') {
      const auth = await requireStaticUser(repo, ['school']);
      if (auth.error) return auth.error;
      if (method === 'GET') {
        return jsonResponse({ ok: true, teachers: await repo.listSchoolTeachers(auth.user) });
      }
      if (method === 'PATCH') {
        const body = await readRequestJson(init, input);
        const membershipId = String(body.membershipId || body.id || '').trim();
        const action = String(body.action || '').trim().toLowerCase();
        if (!membershipId || !['approve', 'reject', 'revoke', 'assign', 'update_assignments'].includes(action)) {
          return jsonResponse(
            { error: 'VALIDATION_ERROR', message: 'membershipId and a valid action (approve, reject, revoke, assign) are required.' },
            400
          );
        }
        const teacher = await repo.reviewTeacherRequest(auth.user, membershipId, {
          action: action === 'assign' ? 'update_assignments' : action,
          classIds: Array.isArray(body.classIds) ? body.classIds : [],
          subjectIds: Array.isArray(body.subjectIds) ? body.subjectIds : [],
        });
        return jsonResponse({ ok: true, teacher });
      }
    }

    if (pathname === '/api/school/students') {
      const auth = await requireStaticUser(repo, ['school']);
      if (auth.error) return auth.error;
      if (method === 'GET') {
        return jsonResponse({ ok: true, students: await repo.listSchoolStudents(auth.user) });
      }
      if (method === 'POST') {
        const body = await readRequestJson(init, input);
        if (body.mode === 'csv_import' || body.csvText || Array.isArray(body.rows)) {
          const parsedRows = Array.isArray(body.rows) ? body.rows : parseRosterCsv(String(body.csvText || '')).rows || [];
          const rows = body.classId ? parsedRows.map((row) => ({ ...row, classId: row.classId || body.classId })) : parsedRows;
          const importResult = await repo.importStudentsCsv(auth.user, rows, { dryRun: Boolean(body.dryRun) });
          return jsonResponse({ ok: true, importResult }, body.dryRun ? 200 : 201);
        }
        const fullName = String(body.fullName || body.full_name || '').trim();
        const classId = String(body.classId || body.class_id || '').trim();
        if (!fullName || !classId) {
          return jsonResponse({ error: 'VALIDATION_ERROR', message: 'Student full name and class are required.' }, 400);
        }
        const student = await repo.enrolStudent(auth.user, {
          fullName,
          classId,
          birthYear: body.birthYear ? Number(body.birthYear) : undefined,
          rollNumber: body.rollNumber || body.roll_number || '',
          localAlias: body.localAlias || body.local_alias || '',
          iemisStudentId: body.iemisStudentId || body.iemis_student_id || null,
          academicYear: body.academicYear || '2083 BS',
        });
        return jsonResponse({ ok: true, student }, 201);
      }
      if (method === 'PATCH') {
        const body = await readRequestJson(init, input);
        if (body.action === 'archive') {
          const enrolmentId = String(body.enrolmentId || body.id || '').trim();
          if (!enrolmentId) return jsonResponse({ error: 'VALIDATION_ERROR', message: 'enrolmentId is required.' }, 400);
          return jsonResponse({ ok: true, archived: await repo.archiveEnrolment(auth.user, enrolmentId) });
        }
        const learnerId = String(body.learnerId || body.id || '').trim();
        if (!learnerId) return jsonResponse({ error: 'VALIDATION_ERROR', message: 'learnerId is required.' }, 400);
        const student = await repo.updateStudent(auth.user, learnerId, {
          fullName: body.fullName,
          birthYear: body.birthYear !== undefined ? Number(body.birthYear) : undefined,
          classId: body.classId,
          rollNumber: body.rollNumber,
          localAlias: body.localAlias,
          iemisStudentId: body.iemisStudentId,
        });
        return jsonResponse({ ok: true, student });
      }
      if (method === 'PUT') {
        const body = await readRequestJson(init, input);
        const learnerId = String(body.learnerId || '').trim();
        if (!learnerId) return jsonResponse({ error: 'VALIDATION_ERROR', message: 'learnerId is required.' }, 400);
        return jsonResponse({ ok: true, invitation: await repo.issueStudentInvitation(auth.user, learnerId) }, 201);
      }
    }

    if (pathname === '/api/school/results') {
      const auth = await requireStaticUser(repo, ['school']);
      if (auth.error) return auth.error;
      if (method === 'GET') {
        const learnerId = searchParams.get('learnerId') || undefined;
        return jsonResponse({ ok: true, results: await repo.listTermResults(auth.user, learnerId) });
      }
      if (method === 'POST' || method === 'PATCH') {
        const body = await readRequestJson(init, input);
        const learnerId = String(body.learnerId || '').trim();
        const subjectName = String(body.subjectName || body.subject_name || '').trim();
        const termName = String(body.termName || body.term_name || '').trim();
        const marks = Number(body.marksObtained ?? body.marks_obtained ?? body.marks);
        const maxMarks = Number(body.maxMarks ?? body.max_marks ?? 100);
        if (!learnerId || !subjectName || !termName) {
          return jsonResponse({ error: 'VALIDATION_ERROR', message: 'learnerId, subjectName, and termName are required.' }, 400);
        }
        if (!Number.isFinite(marks) || !Number.isFinite(maxMarks) || maxMarks <= 0 || marks < 0 || marks > maxMarks) {
          return jsonResponse({ error: 'INVALID_MARKS', message: 'Marks must be between 0 and maximum marks.' }, 400);
        }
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
            body.verificationStatus || body.verification_status || (body.verified === false ? 'draft' : 'verified'),
        });
        return jsonResponse({ ok: true, result: saved }, 201);
      }
    }

    if (pathname === '/api/school/credentials') {
      const auth = await requireStaticUser(repo, ['school']);
      if (auth.error) return auth.error;
      if (method === 'GET') {
        const learnerId = searchParams.get('learnerId') || undefined;
        return jsonResponse({ ok: true, credentials: await repo.listCredentials(auth.user, learnerId) });
      }
      if (method === 'POST') {
        const body = await readRequestJson(init, input);
        const learnerId = String(body.learnerId || '').trim();
        if (!learnerId) return jsonResponse({ error: 'VALIDATION_ERROR', message: 'learnerId is required.' }, 400);
        return jsonResponse({ ok: true, credential: await repo.reissueCredential(auth.user, learnerId) }, 201);
      }
    }

    if (pathname === '/api/school/integration') {
      const auth = await requireStaticUser(repo, ['school']);
      if (auth.error) return auth.error;
      if (method === 'GET') {
        return jsonResponse({ ok: true, settings: await repo.getIntegrationSettings(auth.user) });
      }
      if (method === 'PATCH') {
        const body = await readRequestJson(init, input);
        const origins = Array.isArray(body.allowedEmbedOrigins)
          ? body.allowedEmbedOrigins
          : typeof body.allowedEmbedOrigins === 'string'
            ? body.allowedEmbedOrigins.split(/[\n,]/).map((s) => s.trim()).filter(Boolean)
            : [];
        return jsonResponse({ ok: true, settings: await repo.updateIntegrationSettings(auth.user, { allowedEmbedOrigins: origins }) });
      }
    }

    if (pathname === '/api/school/audit' && method === 'GET') {
      const auth = await requireStaticUser(repo, ['school']);
      if (auth.error) return auth.error;
      const limit = Math.min(200, Math.max(1, Number(searchParams.get('limit') || 50)));
      return jsonResponse({ ok: true, events: await repo.listAuditEvents(auth.user, { limit }) });
    }

    // Teacher routes
    if (pathname === '/api/teacher/classes' && method === 'GET') {
      const auth = await requireStaticUser(repo, ['teacher']);
      if (auth.error) return auth.error;
      const classId = searchParams.get('classId');
      if (classId) {
        return jsonResponse({ ok: true, workspace: await repo.getClassWorkspace(auth.user, classId) });
      }
      return jsonResponse({ ok: true, classes: await repo.listTeacherClasses(auth.user) });
    }

    if (pathname === '/api/teacher/sessions') {
      const auth = await requireStaticUser(repo, ['teacher']);
      if (auth.error) return auth.error;
      if (method === 'GET') {
        const classId = searchParams.get('classId');
        if (!classId) return jsonResponse({ error: 'VALIDATION_ERROR', message: 'classId is required.' }, 400);
        return jsonResponse({ ok: true, sessions: await repo.listSessions(auth.user, classId) });
      }
      if (method === 'POST') {
        const body = await readRequestJson(init, input);
        if (body.kind === 'question' || (body.sessionId && (body.promptEn || body.prompt_en))) {
          const sessionId = String(body.sessionId || body.session_id || '').trim();
          const promptEn = String(body.promptEn || body.prompt_en || '').trim();
          if (!sessionId || !promptEn) return jsonResponse({ error: 'VALIDATION_ERROR', message: 'sessionId and promptEn are required.' }, 400);
          const question = await repo.createQuestion(auth.user, sessionId, {
            skillId: body.skillId || body.skill_id || null,
            questionType: String(body.questionType || body.question_type || 'knowledge_check').trim(),
            promptEn,
            promptNe: String(body.promptNe || body.prompt_ne || promptEn).trim(),
            optionsJson: body.optionsJson || body.options || null,
            answerKey: body.answerKey || body.answer_key || null,
            orderIndex: body.orderIndex,
          });
          return jsonResponse({ ok: true, question }, 201);
        }
        const classId = String(body.classId || body.class_id || '').trim();
        const sessionType =
          body.sessionType === 'understanding_check' || body.session_type === 'understanding_check'
            ? 'understanding_check'
            : 'quiz';
        const title = String(
          body.title || (sessionType === 'understanding_check' ? 'Understanding Check' : '')
        ).trim();
        if (!classId || !title) return jsonResponse({ error: 'VALIDATION_ERROR', message: 'classId and title are required.' }, 400);
        const session = await repo.createSession(auth.user, {
          classId,
          subjectId: body.subjectId || body.subject_id || null,
          skillId: body.skillId || body.skill_id || null,
          title,
          topic: body.topic ? String(body.topic).trim() : undefined,
          mode: body.mode === 'paper_tally' ? 'paper_tally' : 'live',
          sessionType,
          responseLegend: body.responseLegend || body.response_legend_json || undefined,
          parentSessionId: body.parentSessionId || body.parent_session_id || null,
          roundNumber: body.roundNumber ?? body.round_number ?? 1,
          initialQuestion: body.initialQuestion || null,
        });
        return jsonResponse({ ok: true, session }, 201);
      }
      if (method === 'PATCH') {
        const body = await readRequestJson(init, input);
        const sessionId = String(body.sessionId || body.session_id || body.id || '').trim();
        if (!sessionId) return jsonResponse({ error: 'VALIDATION_ERROR', message: 'sessionId is required.' }, 400);
        const session = await repo.updateSession(auth.user, sessionId, {
          title: body.title,
          status: body.status,
          teacherAction: body.teacherAction || body.teacher_action_json,
        });
        return jsonResponse({ ok: true, session });
      }
      if (method === 'PUT') {
        const body = await readRequestJson(init, input);
        const sessionId = String(body.sessionId || body.session_id || '').trim();
        const questionId = String(body.questionId || body.question_id || '').trim();
        if (!sessionId || !questionId) {
          return jsonResponse({ error: 'VALIDATION_ERROR', message: 'sessionId and questionId are required.' }, 400);
        }
        const payload = body.paperTally
          ? { mode: 'paper_tally', paperTally: body.paperTally }
          : Array.isArray(body.entries)
            ? body.entries
            : body.entry
              ? [body.entry]
              : [];
        const result = await repo.recordResponses(auth.user, sessionId, questionId, payload);
        return jsonResponse({ ok: true, ...result });
      }
    }

    if (pathname === '/api/teacher/causes' && method === 'POST') {
      const auth = await requireStaticUser(repo, ['teacher']);
      if (auth.error) return auth.error;
      const body = await readRequestJson(init, input);
      const sessionId = String(body.sessionId || body.session_id || '').trim();
      const questionId = String(body.questionId || body.question_id || '').trim();
      if (!sessionId || !questionId) {
        return jsonResponse({ error: 'VALIDATION_ERROR', message: 'sessionId and questionId are required.' }, 400);
      }
      const result = await repo.confirmCauses(auth.user, sessionId, questionId, Array.isArray(body.causes) ? body.causes : []);
      return jsonResponse({ ok: true, ...result });
    }

    if (pathname === '/api/teacher/sathi') {
      const auth = await requireStaticUser(repo, ['teacher']);
      if (auth.error) return auth.error;
      if (method === 'GET') {
        const sessionId = String(searchParams.get('sessionId') || '').trim();
        if (!sessionId) return jsonResponse({ error: 'VALIDATION_ERROR', message: 'sessionId is required.' }, 400);
        const plan = await repo.getSathiRecommendations(auth.user, sessionId, searchParams.get('skillId') || undefined, {
          questionId: searchParams.get('questionId') || undefined,
        });
        return jsonResponse({ ok: true, plan });
      }
      if (method === 'POST') {
        const body = await readRequestJson(init, input);
        const action = String(body.action || 'compute').trim().toLowerCase();
        if (action === 'compute') {
          const sessionId = String(body.sessionId || '').trim();
          if (!sessionId) return jsonResponse({ error: 'VALIDATION_ERROR', message: 'sessionId is required.' }, 400);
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
          return jsonResponse({ ok: true, plan });
        }
        const normalizeStatus = (status, act) => {
          if (act === 'start') return 'started';
          if (act === 'finish' || act === 'retest') return 'completed';
          if (status === 'planned') return 'suggested';
          if (status === 'in_progress') return 'started';
          if (['suggested', 'started', 'completed', 'opted_out'].includes(status)) return status;
          return undefined;
        };
        if (action === 'update' || action === 'start' || action === 'finish' || action === 'retest' || body.activityId) {
          const activityId = String(body.activityId || body.id || '').trim();
          if (!activityId) return jsonResponse({ error: 'VALIDATION_ERROR', message: 'activityId is required.' }, 400);
          const activity = await repo.updatePeerActivity(auth.user, activityId, {
            status: normalizeStatus(body.status, action),
            tutorEnrolmentId: body.tutorEnrolmentId,
            activityType: body.activityType,
            explanationReason: body.explanationReason || body.reason,
            retestBeforeChoice: body.retestBeforeChoice,
            retestAfterChoice: body.retestAfterChoice ?? body.retestChoice,
            retestPassed: body.retestPassed ?? body.retestCorrect,
            nextReviewDate: body.nextReviewDate,
          });
          return jsonResponse({ ok: true, activity });
        }
        const saved = await repo.savePeerActivity(auth.user, {
          sessionId: body.sessionId,
          skillId: body.skillId,
          activityType: body.activityType || 'pair',
          tutorEnrolmentId: body.tutorEnrolmentId || null,
          learnerEnrolmentId: body.learnerEnrolmentId,
          explanationReason: body.explanationReason || body.reason || 'Teacher-selected support activity.',
          status: normalizeStatus(body.status, 'save') || 'suggested',
          teacherEdited: Boolean(body.teacherEdited),
          retestBeforeChoice: body.retestBeforeChoice || null,
          retestAfterChoice: body.retestAfterChoice ?? body.retestChoice ?? null,
          retestPassed: body.retestPassed ?? body.retestCorrect ?? null,
          nextReviewDate: body.nextReviewDate || null,
        });
        return jsonResponse({ ok: true, activity: saved }, 201);
      }
    }

    if (pathname === '/api/teacher/reviews' && (method === 'POST' || method === 'PATCH')) {
      const auth = await requireStaticUser(repo, ['teacher']);
      if (auth.error) return auth.error;
      const body = await readRequestJson(init, input);
      const learnerId = String(body.learnerId || body.learner_id || '').trim();
      const enrolmentId = String(body.enrolmentId || body.enrolment_id || '').trim();
      const skillId = String(body.skillId || body.skill_id || '').trim();
      const status = String(body.status || '').trim();
      if ((!learnerId && !enrolmentId) || !skillId || !['not_checked', 'practising', 'demonstrated'].includes(status)) {
        return jsonResponse(
          { error: 'VALIDATION_ERROR', message: 'learnerId (or enrolmentId), skillId, and valid status are required.' },
          400
        );
      }
      const strengthEn = String(body.strengthEn ?? body.strengthNote ?? body.strength_note ?? '').trim();
      const evidenceEn = String(body.evidenceEn ?? body.evidenceSummary ?? body.evidence_summary ?? '').trim();
      const nextStepEn = String(body.nextStepEn ?? body.nextActivity ?? body.next_activity ?? '').trim();
      const review = await repo.saveSkillReview(auth.user, {
        id: body.id || undefined,
        learnerId: learnerId || undefined,
        enrolmentId: enrolmentId || undefined,
        sessionId: body.sessionId || body.session_id || null,
        skillId,
        status,
        strengthEn,
        strengthNe: String(body.strengthNe ?? strengthEn).trim(),
        evidenceEn,
        evidenceNe: String(body.evidenceNe ?? evidenceEn).trim(),
        nextStepEn,
        nextStepNe: String(body.nextStepNe ?? nextStepEn).trim(),
        nextCheckDate: body.nextCheckDate ?? body.nextReviewDate ?? body.next_review_date ?? null,
      });
      return jsonResponse({ ok: true, review }, 201);
    }

    // Offline Pack, Sync & Changes
    const packMatch = pathname.match(/^\/api\/classes\/([^/]+)\/pack$/);
    if (packMatch && method === 'GET') {
      const auth = await requireStaticUser(repo, ['teacher']);
      if (auth.error) return auth.error;
      const classId = decodeURIComponent(packMatch[1]);
      return jsonResponse({ ok: true, pack: await repo.getOfflinePack(auth.user, classId) });
    }

    if (pathname === '/api/sync' && method === 'POST') {
      const auth = await requireStaticUser(repo, ['teacher']);
      if (auth.error) return auth.error;
      const body = await readRequestJson(init, input);
      const deviceId = String(body.deviceId || body.device_id || 'unknown-device').trim();
      const rawEvents = Array.isArray(body.events) ? body.events : [];
      const events = rawEvents.map((ev) => ({
        eventId: ev.eventId || ev.event_id || null,
        entityType: ev.entityType || ev.entity_type || ev.type || null,
        baseRevision: ev.baseRevision ?? ev.base_revision ?? null,
        payload: ev.payload || ev,
      }));
      const result = await repo.processSyncBatch(auth.user, { deviceId, events });
      const acks = Array.isArray(result?.acks)
        ? result.acks.map((ack) => ({
            ...ack,
            eventId: ack.eventId ?? ack.event_id ?? null,
            event_id: ack.event_id ?? ack.eventId ?? null,
          }))
        : [];
      return jsonResponse({ ok: true, syncedAt: result?.syncedAt || new Date().toISOString(), acks });
    }

    if (pathname === '/api/changes' && method === 'GET') {
      const auth = await requireStaticUser(repo, ['teacher']);
      if (auth.error) return auth.error;
      const cursor = searchParams.get('cursor') || null;
      const classId = searchParams.get('classId') || null;
      const changes = await repo.pullChanges(auth.user, { cursor, classId });
      return jsonResponse({ ok: true, nextCursor: changes?.cursor || new Date().toISOString(), ...changes });
    }

    // Transfers
    if (pathname === '/api/transfers') {
      const auth = await requireStaticUser(repo, ['school']);
      if (auth.error) return auth.error;
      if (method === 'GET') {
        return jsonResponse({ ok: true, ...(await repo.listTransfers(auth.user)) });
      }
      if (method === 'POST') {
        const body = await readRequestJson(init, input);
        const rawToken = String(body.rawToken || body.token || '').trim();
        const purpose = String(body.purpose || '').trim();
        const authorityNote = String(body.authorityNote || body.authority_note || '').trim();
        if (!rawToken || !purpose || !authorityNote) {
          return jsonResponse(
            { error: 'VALIDATION_ERROR', message: 'Passport reference token, transfer purpose, and authority note are required.' },
            400
          );
        }
        const selectedFields = Array.isArray(body.selectedFields)
          ? body.selectedFields.map((f) => String(f).trim()).filter(Boolean)
          : ['learner_ref', 'full_name', 'skill_reviews', 'term_results'];
        const transfer = await repo.createTransferRequest(auth.user, { rawToken, purpose, authorityNote, selectedFields });
        return jsonResponse({ ok: true, transfer }, 201);
      }
    }

    const approveMatch = pathname.match(/^\/api\/transfers\/([^/]+)\/approve$/);
    if (approveMatch && method === 'POST') {
      const auth = await requireStaticUser(repo, ['school']);
      if (auth.error) return auth.error;
      const transferId = decodeURIComponent(approveMatch[1]);
      const body = await readRequestJson(init, input);
      const action = String(body.action || 'approve').trim().toLowerCase();
      if (!['approve', 'deny', 'revoke'].includes(action)) {
        return jsonResponse({ error: 'VALIDATION_ERROR', message: 'Valid action (approve, deny, revoke) required.' }, 400);
      }
      const result = await repo.reviewTransferRequest(auth.user, transferId, {
        action,
        selectedFields: Array.isArray(body.selectedFields) ? body.selectedFields : undefined,
        expiryHours: body.expiryHours !== undefined ? Number(body.expiryHours) : 72,
        decisionNote: String(body.decisionNote || body.note || '').trim(),
      });
      return jsonResponse({ ok: true, ...result });
    }

    const redeemMatch = pathname.match(/^\/api\/transfers\/([^/]+)\/redeem$/);
    if (redeemMatch && method === 'POST') {
      const auth = await requireStaticUser(repo, ['school']);
      if (auth.error) return auth.error;
      const transferId = decodeURIComponent(redeemMatch[1]);
      const body = await readRequestJson(init, input);
      const grantToken = String(body.grantToken || body.grant_token || '').trim();
      const targetClassId = String(body.targetClassId || body.target_class_id || '').trim();
      if (!grantToken || !targetClassId) {
        return jsonResponse({ error: 'VALIDATION_ERROR', message: 'grantToken and targetClassId are required.' }, 400);
      }
      const result = await repo.redeemTransferGrant(auth.user, { transferId, grantToken, targetClassId });
      return jsonResponse({ ok: true, ...result });
    }

    // Student routes
    if (pathname === '/api/student/overview' && method === 'GET') {
      const auth = await requireStaticUser(repo, ['student']);
      if (auth.error) return auth.error;
      return jsonResponse({ ok: true, ...(await repo.getStudentOverview(auth.user)) });
    }

    if (pathname === '/api/student/corrections') {
      if (method === 'GET') {
        const auth = await requireStaticUser(repo, ['student', 'teacher', 'school']);
        if (auth.error) return auth.error;
        return jsonResponse({ ok: true, requests: await repo.listCorrectionRequests(auth.user) });
      }
      if (method === 'POST') {
        const auth = await requireStaticUser(repo, ['student']);
        if (auth.error) return auth.error;
        const body = await readRequestJson(init, input);
        const targetType = String(body.targetType || body.target_type || body.fieldName || body.category || 'other').trim();
        const description = String(body.description || body.details || body.message || '').trim();
        if (!description || description.length < 5) {
          return jsonResponse({ error: 'VALIDATION_ERROR', message: 'Please describe what needs to be corrected.' }, 400);
        }
        const request = await repo.createCorrectionRequest(auth.user, {
          targetType,
          targetId: body.targetId || body.target_id || null,
          description,
        });
        return jsonResponse({ ok: true, request }, 201);
      }
      if (method === 'PATCH') {
        const auth = await requireStaticUser(repo, ['school', 'teacher']);
        if (auth.error) return auth.error;
        const body = await readRequestJson(init, input);
        const requestId = String(body.requestId || body.id || '').trim();
        const status = String(body.status || 'resolved').trim().toLowerCase();
        if (!requestId || !['in_review', 'resolved', 'rejected'].includes(status)) {
          return jsonResponse({ error: 'VALIDATION_ERROR', message: 'requestId and valid status are required.' }, 400);
        }
        const request = await repo.resolveCorrectionRequest(auth.user, requestId, {
          status,
          resolutionNote: String(body.resolutionNote || body.resolution_note || '').trim(),
        });
        return jsonResponse({ ok: true, request });
      }
    }

    return jsonResponse({ error: 'NOT_FOUND', message: `API route not found: ${pathname}` }, 404);
  } catch (err) {
    return errorResponse(err, 400, 'STATIC_DEMO_ERROR');
  }
}

export function installStaticDemoFetchShim() {
  if (typeof window === 'undefined') return;
  if (process.env.NEXT_PUBLIC_STATIC_PAGES !== 'true') return;
  if (window.__sikauStaticFetchShimInstalled) return;

  const originalFetch = window.fetch.bind(window);
  window.__sikauStaticFetchShimInstalled = true;

  window.fetch = async (input, init) => {
    const rawUrl = typeof input === 'string' ? input : input?.url || '';
    const parsed = normalizeApiPath(rawUrl);
    if (parsed) {
      return handleStaticApiRequest(input, init);
    }
    return originalFetch(input, init);
  };
}
