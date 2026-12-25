import {
  createInitialDemoStore,
  generateOpaqueToken,
  hashPassword,
  makeTokenPreview,
  maskPan,
  sha256Hex,
  verifyPassword,
} from './fixtures.js';
import {
  buildScopedTransferSnapshot,
  computeParetoFromRecords,
  computeSathiRecommendations,
  RepositoryError,
} from './repository.js';
import {
  summarizeUnderstandingCheck,
  UNDERSTANDING_LEGEND_V1,
} from '../domain/understanding.js';

function makeId(prefix) {
  return `${prefix}-${globalThis.crypto.randomUUID().slice(0, 12)}`;
}

function timingSafeHexEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function appendAudit(store, { schoolId = null, actorUserId = null, actorRole = 'system', action, resourceType, resourceId = null, metadataJson = {} }) {
  store.auditEvents.unshift({
    id: makeId('audit'),
    schoolId,
    actorUserId,
    actorRole,
    action,
    resourceType,
    resourceId: resourceId ? String(resourceId) : null,
    metadataJson,
    createdAt: new Date().toISOString(),
  });
}

function buildAuthContextFromStore(store, userId) {
  const user = store.users.find((u) => u.id === userId);
  if (!user) return null;

  const memberships = store.memberships.filter((m) => m.userId === user.id);
  // Prefer approved membership, otherwise latest membership (e.g. pending/revoked/rejected)
  const membership =
    memberships.find((m) => m.status === 'approved') ||
    memberships[0] ||
    null;

  if (!membership) return null;

  const school = store.schools.find((s) => s.id === membership.schoolId) || null;
  const assignedClassIds =
    membership.role === 'teacher' && membership.status === 'approved'
      ? [
          ...new Set(
            store.teacherAssignments
              .filter((ta) => ta.membershipId === membership.id && ta.schoolId === membership.schoolId && ta.active)
              .map((ta) => ta.classId)
          ),
        ]
      : [];

  const learner =
    membership.role === 'student'
      ? store.learners.find((l) => l.studentUserId === user.id) || null
      : null;

  return {
    id: user.id,
    userId: user.id,
    email: user.email,
    fullName: user.fullName,
    preferredLang: user.preferredLang || 'en',
    role: membership.role,
    status: membership.status,
    membershipStatus: membership.status,
    membershipId: membership.id,
    schoolId: membership.schoolId,
    schoolName: school?.name || null,
    assignedClassIds,
    learnerId: learner?.id || null,
    learnerRef: learner?.learnerRef || null,
    expiresAt: membership.expiresAt || null,
  };
}

function resolveLiveActor(store, actor) {
  const actorUserId = actor?.userId || actor?.id;
  if (!actorUserId) {
    throw new RepositoryError('UNAUTHENTICATED', 401, 'Authentication required.');
  }
  const live = buildAuthContextFromStore(store, actorUserId);
  if (!live) {
    throw new RepositoryError('UNAUTHENTICATED', 401, 'Session user no longer exists.');
  }
  if (live.expiresAt && new Date(live.expiresAt).getTime() <= Date.now()) {
    throw new RepositoryError('SESSION_EXPIRED', 403, 'Membership has expired.');
  }
  return live;
}

function assertSchoolAdmin(store, actor) {
  const live = resolveLiveActor(store, actor);
  if (live.role !== 'school') {
    throw new RepositoryError('FORBIDDEN_PORTAL', 403, 'School administrator access required.');
  }
  if (live.status !== 'approved') {
    throw new RepositoryError('MEMBERSHIP_NOT_APPROVED', 403, 'School administrator membership is not active.');
  }
  const school = store.schools.find((s) => s.id === live.schoolId);
  if (!school || school.verifiedStatus !== 'verified') {
    throw new RepositoryError('SCHOOL_NOT_VERIFIED', 403, 'School is not verified.');
  }
  return { live, school };
}

function assertApprovedTeacher(store, actor) {
  const live = resolveLiveActor(store, actor);
  if (live.role !== 'teacher') {
    throw new RepositoryError('FORBIDDEN_PORTAL', 403, 'Teacher access required.');
  }
  if (live.status !== 'approved') {
    throw new RepositoryError(
      'TEACHER_NOT_APPROVED',
      403,
      live.status === 'pending'
        ? 'Teacher account is awaiting school administrator approval.'
        : 'Teacher access has been revoked or rejected.'
    );
  }
  return live;
}

function assertTeacherAssignedClass(store, liveTeacher, classId) {
  const cls = store.classes.find((c) => c.id === classId && !c.archivedAt);
  if (!cls) {
    throw new RepositoryError('NOT_FOUND', 404, 'Class not found.');
  }
  if (cls.schoolId !== liveTeacher.schoolId) {
    throw new RepositoryError('SCHOOL_MISMATCH', 403, 'Class belongs to another school.');
  }
  if (!liveTeacher.assignedClassIds.includes(classId)) {
    throw new RepositoryError('CLASS_NOT_ASSIGNED', 403, 'You are not assigned to this class.');
  }
  return cls;
}

function assertStudentSelf(store, actor) {
  const live = resolveLiveActor(store, actor);
  if (live.role !== 'student' || live.status !== 'approved' || !live.learnerId) {
    throw new RepositoryError('FORBIDDEN_PORTAL', 403, 'Active student account required.');
  }
  return live;
}

function hydrateEnrolment(store, enrolment) {
  const learner = store.learners.find((l) => l.id === enrolment.learnerId);
  const cls = store.classes.find((c) => c.id === enrolment.classId);
  const activeCred = store.idCredentials.find(
    (c) => c.learnerId === enrolment.learnerId && c.schoolId === enrolment.schoolId && c.status === 'active'
  );
  return {
    ...enrolment,
    learnerRef: learner?.learnerRef || null,
    fullName: learner?.fullName || 'Unknown',
    birthYear: learner?.birthYear ?? null,
    iemisStudentId: learner?.iemisStudentId ?? null,
    hasStudentAccount: Boolean(learner?.studentUserId),
    className: cls?.name || null,
    grade: cls?.grade || null,
    section: cls?.section || null,
    activeCredentialPreview: activeCred?.tokenPreview || null,
    activeCredentialId: activeCred?.id || null,
  };
}

export function createDemoCore({ readStore: readStoreFn, writeStore: writeStoreFn, resetStore: resetStoreFn, storeLabel = 'memory' }) {
  const readStore = () => readStoreFn();
  const writeStore = (data) => writeStoreFn(data);

  return {
    // =========================================================================
    // Auth & Directory
    // =========================================================================

    async authenticateDemoUser(email, password, requestedPortalRole = null) {
      const store = readStore();
      const normalized = String(email || '').trim().toLowerCase();
      const user = store.users.find((u) => u.email.toLowerCase() === normalized);
      if (!user || !verifyPassword(password, user.passwordHash)) {
        throw new RepositoryError('INVALID_CREDENTIALS', 401, 'Invalid email or password.');
      }

      const context = buildAuthContextFromStore(store, user.id);
      if (!context) {
        throw new RepositoryError('NO_MEMBERSHIP', 403, 'Account has no school membership.');
      }

      if (context.status === 'revoked') {
        throw new RepositoryError('ACCOUNT_REVOKED', 403, 'Access has been revoked by the school administrator.');
      }
      if (context.status === 'rejected') {
        throw new RepositoryError('ACCOUNT_REJECTED', 403, 'Account request was rejected by the school administrator.');
      }

      if (requestedPortalRole && context.role !== requestedPortalRole) {
        throw new RepositoryError(
          'FORBIDDEN_PORTAL',
          403,
          `This account belongs to the ${context.role} portal, not the ${requestedPortalRole} portal.`
        );
      }

      return context;
    },

    async getUserAuthContext(userId) {
      const store = readStore();
      return buildAuthContextFromStore(store, userId);
    },

    async lookupSchoolDirectory(query) {
      const store = readStore();
      const q = String(query || '').trim().toLowerCase();
      if (!q || q.length < 2) {
        return [];
      }

      const matches = store.schoolDirectory.filter((entry) => {
        if (entry.status !== 'active') return false;
        return (
          entry.iemisCode.toLowerCase() === q ||
          entry.pan.toLowerCase() === q ||
          entry.iemisCode.toLowerCase().includes(q) ||
          entry.pan.toLowerCase().includes(q) ||
          entry.name.toLowerCase().includes(q) ||
          entry.campusName.toLowerCase().includes(q) ||
          entry.municipality.toLowerCase().includes(q)
        );
      });

      return matches.map((entry) => {
        const verifiedSchool = store.schools.find(
          (s) => s.directoryId === entry.id && s.verifiedStatus === 'verified'
        );
        return {
          directoryId: entry.id,
          schoolId: verifiedSchool?.id || null,
          name: entry.name,
          campusName: entry.campusName,
          ward: entry.ward,
          municipality: entry.municipality,
          district: entry.district,
          iemisCode: entry.iemisCode,
          panMasked: maskPan(entry.pan),
          alreadyVerified: Boolean(verifiedSchool),
        };
      });
    },

    async submitSchoolClaim(payload) {
      const store = readStore();
      const { directoryId, submittedCode, representativeName, representativeRole, verifiedContact } = payload || {};
      if (!directoryId || !submittedCode || !representativeName || !representativeRole || !verifiedContact) {
        throw new RepositoryError('VALIDATION_ERROR', 400, 'All school claim fields are required.');
      }
      const dir = store.schoolDirectory.find((d) => d.id === directoryId && d.status === 'active');
      if (!dir) {
        throw new RepositoryError('NOT_FOUND', 404, 'Selected school directory record was not found.');
      }

      const claim = {
        id: makeId('claim'),
        directoryId: dir.id,
        schoolId: null,
        submittedCode: String(submittedCode).trim(),
        representativeName: String(representativeName).trim(),
        representativeRole: String(representativeRole).trim(),
        verifiedContact: String(verifiedContact).trim(),
        status: 'pending',
        invitationTokenHash: null,
        invitationExpiresAt: null,
        approvedBy: null,
        createdAt: new Date().toISOString(),
      };

      store.schoolClaims.push(claim);
      appendAudit(store, {
        schoolId: null,
        actorUserId: null,
        actorRole: 'public',
        action: 'school_claim.submitted',
        resourceType: 'school_claim',
        resourceId: claim.id,
        metadataJson: { directoryId: dir.id, iemisCode: dir.iemisCode },
      });
      writeStore(store);

      return {
        claimId: claim.id,
        status: 'pending',
        schoolName: dir.name,
        campusName: dir.campusName,
        operatorInstructions:
          'Claim submitted for out-of-band verification. An operator must approve it using `npm.cmd run approve:school` before any roster access is enabled.',
      };
    },

    async approveSchoolClaimByOperator({ claimId, adminEmail, adminName, adminPassword }) {
      const store = readStore();
      const claim = store.schoolClaims.find((c) => c.id === claimId);
      if (!claim) {
        throw new RepositoryError('NOT_FOUND', 404, `School claim ${claimId} not found.`);
      }
      if (claim.status !== 'pending') {
        throw new RepositoryError('CONFLICT', 409, `School claim is already ${claim.status}.`);
      }

      const dir = store.schoolDirectory.find((d) => d.id === claim.directoryId);
      if (!dir) {
        throw new RepositoryError('NOT_FOUND', 404, 'Directory entry missing.');
      }

      const email = String(adminEmail || '').trim().toLowerCase();
      if (!email || !adminPassword || String(adminPassword).length < 8) {
        throw new RepositoryError('VALIDATION_ERROR', 400, 'Valid adminEmail and adminPassword (>= 8 chars) required.');
      }
      if (store.users.some((u) => u.email.toLowerCase() === email)) {
        throw new RepositoryError('DUPLICATE_EMAIL', 409, 'An account with this email already exists.');
      }

      const nowIso = new Date().toISOString();
      let school = store.schools.find((s) => s.directoryId === dir.id);
      if (!school) {
        school = {
          id: makeId('school'),
          directoryId: dir.id,
          iemisCode: dir.iemisCode,
          pan: dir.pan,
          name: dir.name,
          campusName: dir.campusName,
          ward: dir.ward,
          municipality: dir.municipality,
          district: dir.district,
          verifiedStatus: 'verified',
          allowedEmbedOrigins: ['http://localhost:3000'],
          createdAt: nowIso,
        };
        store.schools.push(school);
        store.subjects.push(
          { id: makeId('subj'), schoolId: school.id, code: 'MATH', nameEn: 'Mathematics', nameNe: 'गणित' },
          { id: makeId('subj'), schoolId: school.id, code: 'SCI', nameEn: 'Science', nameNe: 'विज्ञान' }
        );
      } else {
        school.verifiedStatus = 'verified';
      }

      const adminUser = {
        id: makeId('user'),
        email,
        fullName: String(adminName || claim.representativeName).trim(),
        preferredLang: 'en',
        passwordHash: hashPassword(adminPassword),
        createdAt: nowIso,
      };
      store.users.push(adminUser);

      const membership = {
        id: makeId('mem'),
        userId: adminUser.id,
        schoolId: school.id,
        role: 'school',
        status: 'approved',
        requestedSubjects: [],
        requestedClasses: [],
        approvedBy: 'operator-cli',
        expiresAt: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      store.memberships.push(membership);

      claim.status = 'approved';
      claim.schoolId = school.id;
      claim.approvedBy = 'operator-cli';

      appendAudit(store, {
        schoolId: school.id,
        actorUserId: null,
        actorRole: 'operator',
        action: 'school_claim.approved',
        resourceType: 'school',
        resourceId: school.id,
        metadataJson: { claimId: claim.id, adminEmail: email },
      });

      writeStore(store);
      return {
        claimId: claim.id,
        schoolId: school.id,
        schoolName: school.name,
        adminUserId: adminUser.id,
        adminEmail: adminUser.email,
        status: 'approved',
      };
    },

    async registerTeacher({ directoryId, schoolId, fullName, email, password, requestedSubjects = [], requestedClasses = [] }) {
      const store = readStore();
      const normalizedEmail = String(email || '').trim().toLowerCase();
      if (!normalizedEmail || !fullName || !password || String(password).length < 8) {
        throw new RepositoryError('VALIDATION_ERROR', 400, 'Full name, email, and password (8+ chars) are required.');
      }
      if (store.users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
        throw new RepositoryError('DUPLICATE_EMAIL', 409, 'An account with this email already exists.');
      }

      const school = store.schools.find(
        (s) => (schoolId && s.id === schoolId) || (directoryId && s.directoryId === directoryId)
      );
      if (!school || school.verifiedStatus !== 'verified') {
        throw new RepositoryError('NOT_FOUND', 404, 'Verified school not found.');
      }

      const nowIso = new Date().toISOString();
      const user = {
        id: makeId('user'),
        email: normalizedEmail,
        fullName: String(fullName).trim(),
        preferredLang: 'en',
        passwordHash: hashPassword(password),
        createdAt: nowIso,
      };
      store.users.push(user);

      const membership = {
        id: makeId('mem'),
        userId: user.id,
        schoolId: school.id,
        role: 'teacher',
        status: 'pending',
        requestedSubjects: Array.isArray(requestedSubjects) ? requestedSubjects.map(String) : [],
        requestedClasses: Array.isArray(requestedClasses) ? requestedClasses.map(String) : [],
        approvedBy: null,
        expiresAt: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      store.memberships.push(membership);

      appendAudit(store, {
        schoolId: school.id,
        actorUserId: user.id,
        actorRole: 'teacher',
        action: 'teacher.registered_pending',
        resourceType: 'membership',
        resourceId: membership.id,
        metadataJson: { requestedSubjects: membership.requestedSubjects, requestedClasses: membership.requestedClasses },
      });

      writeStore(store);
      return buildAuthContextFromStore(store, user.id);
    },

    async activateStudent({ invitationCode, email, password, fullName }) {
      const store = readStore();
      const code = String(invitationCode || '').trim();
      const normalizedEmail = String(email || '').trim().toLowerCase();
      if (!code || !normalizedEmail || !password || String(password).length < 8) {
        throw new RepositoryError('VALIDATION_ERROR', 400, 'Invitation code, email, and password (8+ chars) are required.');
      }

      const tokenHash = sha256Hex(code);
      const inv = store.studentInvitations.find((i) => timingSafeHexEqual(i.tokenHash, tokenHash));
      if (!inv) {
        throw new RepositoryError('NOT_FOUND', 404, 'Invalid student invitation code.');
      }
      if (inv.redeemedAt) {
        throw new RepositoryError('INVITATION_ALREADY_REDEEMED', 409, 'This invitation code has already been used.');
      }
      if (new Date(inv.expiresAt).getTime() <= Date.now()) {
        throw new RepositoryError('INVITATION_EXPIRED', 410, 'This invitation code has expired. Ask your school for a new code.');
      }
      if (store.users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
        throw new RepositoryError('DUPLICATE_EMAIL', 409, 'An account with this email already exists.');
      }

      const learner = store.learners.find((l) => l.id === inv.learnerId);
      if (!learner) {
        throw new RepositoryError('NOT_FOUND', 404, 'Learner record not found.');
      }
      if (learner.studentUserId) {
        throw new RepositoryError('CONFLICT', 409, 'This learner already has an active student account.');
      }

      const nowIso = new Date().toISOString();
      const user = {
        id: makeId('user'),
        email: normalizedEmail,
        fullName: String(fullName || learner.fullName).trim(),
        preferredLang: 'en',
        passwordHash: hashPassword(password),
        createdAt: nowIso,
      };
      store.users.push(user);

      learner.studentUserId = user.id;
      inv.redeemedAt = nowIso;
      inv.redeemedBy = user.id;

      store.memberships.push({
        id: makeId('mem'),
        userId: user.id,
        schoolId: inv.schoolId,
        role: 'student',
        status: 'approved',
        requestedSubjects: [],
        requestedClasses: [],
        approvedBy: inv.createdBy,
        expiresAt: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      });

      appendAudit(store, {
        schoolId: inv.schoolId,
        actorUserId: user.id,
        actorRole: 'student',
        action: 'student_invitation.redeemed',
        resourceType: 'learner',
        resourceId: learner.id,
        metadataJson: { invitationId: inv.id },
      });

      writeStore(store);
      return buildAuthContextFromStore(store, user.id);
    },

    // =========================================================================
    // School Admin
    // =========================================================================

    async getSchoolOverview(actor) {
      const store = readStore();
      const { school } = assertSchoolAdmin(store, actor);

      const schoolClasses = store.classes.filter((c) => c.schoolId === school.id && !c.archivedAt);
      const schoolEnrolments = store.enrolments.filter((e) => e.schoolId === school.id && e.status === 'active');
      const teacherMemberships = store.memberships.filter((m) => m.schoolId === school.id && m.role === 'teacher');
      const pendingTeachers = teacherMemberships.filter((m) => m.status === 'pending').length;
      const activeTeachers = teacherMemberships.filter((m) => m.status === 'approved').length;
      const openCorrections = store.correctionRequests.filter(
        (c) => c.schoolId === school.id && c.status === 'open'
      ).length;
      const pendingTransfers = store.transferRequests.filter(
        (t) => (t.sourceSchoolId === school.id || t.destinationSchoolId === school.id) && t.status === 'pending'
      ).length;
      const subjects = store.subjects.filter((s) => s.schoolId === school.id);

      return {
        school,
        subjects,
        counts: {
          classes: schoolClasses.length,
          students: schoolEnrolments.length,
          activeTeachers,
          pendingTeachers,
          openCorrections,
          pendingTransfers,
        },
        recentAudit: store.auditEvents.filter((a) => a.schoolId === school.id).slice(0, 10),
      };
    },

    async listSchoolClasses(actor) {
      const store = readStore();
      const { school } = assertSchoolAdmin(store, actor);
      return store.classes
        .filter((c) => c.schoolId === school.id)
        .map((c) => ({
          ...c,
          studentCount: store.enrolments.filter((e) => e.classId === c.id && e.status === 'active').length,
          assignedTeacherCount: store.teacherAssignments.filter((ta) => ta.classId === c.id && ta.active).length,
        }));
    },

    async createClass(actor, data) {
      const store = readStore();
      const { live, school } = assertSchoolAdmin(store, actor);
      const name = String(data?.name || '').trim();
      const grade = String(data?.grade || '').trim();
      const section = String(data?.section || 'A').trim();
      const academicYear = String(data?.academicYear || '2082').trim();
      if (!name || !grade) {
        throw new RepositoryError('VALIDATION_ERROR', 400, 'Class name and grade are required.');
      }

      const cls = {
        id: makeId('class'),
        schoolId: school.id,
        name,
        grade,
        section,
        academicYear,
        archivedAt: null,
        createdAt: new Date().toISOString(),
      };
      store.classes.push(cls);
      appendAudit(store, {
        schoolId: school.id,
        actorUserId: live.id,
        actorRole: 'school',
        action: 'class.created',
        resourceType: 'class',
        resourceId: cls.id,
        metadataJson: { name, grade, section },
      });
      writeStore(store);
      return cls;
    },

    async updateClass(actor, classId, data) {
      const store = readStore();
      const { live, school } = assertSchoolAdmin(store, actor);
      const cls = store.classes.find((c) => c.id === classId && c.schoolId === school.id);
      if (!cls) {
        throw new RepositoryError('NOT_FOUND', 404, 'Class not found in your school.');
      }
      if (data?.name !== undefined) cls.name = String(data.name).trim();
      if (data?.grade !== undefined) cls.grade = String(data.grade).trim();
      if (data?.section !== undefined) cls.section = String(data.section).trim();
      if (data?.academicYear !== undefined) cls.academicYear = String(data.academicYear).trim();

      appendAudit(store, {
        schoolId: school.id,
        actorUserId: live.id,
        actorRole: 'school',
        action: 'class.updated',
        resourceType: 'class',
        resourceId: cls.id,
        metadataJson: { name: cls.name },
      });
      writeStore(store);
      return cls;
    },

    async archiveClass(actor, classId) {
      const store = readStore();
      const { live, school } = assertSchoolAdmin(store, actor);
      const cls = store.classes.find((c) => c.id === classId && c.schoolId === school.id);
      if (!cls) {
        throw new RepositoryError('NOT_FOUND', 404, 'Class not found in your school.');
      }
      cls.archivedAt = new Date().toISOString();
      store.teacherAssignments.forEach((ta) => {
        if (ta.classId === cls.id && ta.schoolId === school.id) ta.active = false;
      });
      appendAudit(store, {
        schoolId: school.id,
        actorUserId: live.id,
        actorRole: 'school',
        action: 'class.archived',
        resourceType: 'class',
        resourceId: cls.id,
      });
      writeStore(store);
      return cls;
    },

    async listSchoolTeachers(actor) {
      const store = readStore();
      const { school } = assertSchoolAdmin(store, actor);
      return store.memberships
        .filter((m) => m.schoolId === school.id && m.role === 'teacher')
        .map((m) => {
          const user = store.users.find((u) => u.id === m.userId);
          const assignments = store.teacherAssignments
            .filter((ta) => ta.membershipId === m.id && ta.schoolId === school.id && ta.active)
            .map((ta) => {
              const cls = store.classes.find((c) => c.id === ta.classId);
              const subj = store.subjects.find((s) => s.id === ta.subjectId);
              return {
                id: ta.id,
                classId: ta.classId,
                className: cls?.name || null,
                subjectId: ta.subjectId,
                subjectName: subj?.nameEn || null,
              };
            });
          return {
            membershipId: m.id,
            userId: m.userId,
            fullName: user?.fullName || 'Unknown',
            email: user?.email || '',
            status: m.status,
            requestedSubjects: m.requestedSubjects || [],
            requestedClasses: m.requestedClasses || [],
            assignments,
            createdAt: m.createdAt,
            updatedAt: m.updatedAt,
          };
        });
    },

    async reviewTeacherRequest(actor, membershipId, { action, classIds = [], subjectIds = [] }) {
      const store = readStore();
      const { live, school } = assertSchoolAdmin(store, actor);
      const membership = store.memberships.find((m) => m.id === membershipId && m.role === 'teacher');
      if (!membership) {
        throw new RepositoryError('NOT_FOUND', 404, 'Teacher membership not found.');
      }
      if (membership.schoolId !== school.id) {
        throw new RepositoryError('SCHOOL_MISMATCH', 403, 'Cannot manage teachers from another school.');
      }
      if (!['approve', 'reject', 'revoke', 'update_assignments'].includes(action)) {
        throw new RepositoryError('VALIDATION_ERROR', 400, 'Invalid teacher review action.');
      }

      const nowIso = new Date().toISOString();
      if (action === 'approve') membership.status = 'approved';
      if (action === 'reject') membership.status = 'rejected';
      if (action === 'revoke') membership.status = 'revoked';
      membership.approvedBy = live.id;
      membership.updatedAt = nowIso;

      if (action === 'reject' || action === 'revoke') {
        store.teacherAssignments.forEach((ta) => {
          if (ta.membershipId === membership.id) ta.active = false;
        });
      } else if (action === 'approve' || action === 'update_assignments') {
        // Validate every class & subject belongs to THIS school
        for (const cid of classIds) {
          const cls = store.classes.find((c) => c.id === cid && c.schoolId === school.id && !c.archivedAt);
          if (!cls) {
            throw new RepositoryError('SCHOOL_MISMATCH', 403, `Class ${cid} does not belong to your school.`);
          }
        }
        const effectiveSubjects =
          subjectIds.length > 0
            ? subjectIds
            : [store.subjects.find((s) => s.schoolId === school.id)?.id].filter(Boolean);
        for (const sid of effectiveSubjects) {
          const subj = store.subjects.find((s) => s.id === sid && s.schoolId === school.id);
          if (!subj) {
            throw new RepositoryError('SCHOOL_MISMATCH', 403, `Subject ${sid} does not belong to your school.`);
          }
        }

        store.teacherAssignments.forEach((ta) => {
          if (ta.membershipId === membership.id) ta.active = false;
        });

        for (const cid of classIds) {
          for (const sid of effectiveSubjects) {
            const existing = store.teacherAssignments.find(
              (ta) => ta.membershipId === membership.id && ta.classId === cid && ta.subjectId === sid
            );
            if (existing) {
              existing.active = true;
              existing.assignedBy = live.id;
            } else {
              store.teacherAssignments.push({
                id: makeId('ta'),
                schoolId: school.id,
                membershipId: membership.id,
                classId: cid,
                subjectId: sid,
                active: true,
                assignedBy: live.id,
                createdAt: nowIso,
              });
            }
          }
        }
      }

      appendAudit(store, {
        schoolId: school.id,
        actorUserId: live.id,
        actorRole: 'school',
        action: `teacher.${action}`,
        resourceType: 'membership',
        resourceId: membership.id,
        metadataJson: { status: membership.status, classIds },
      });

      writeStore(store);
      return {
        membershipId: membership.id,
        status: membership.status,
        assignedClassIds: store.teacherAssignments
          .filter((ta) => ta.membershipId === membership.id && ta.active)
          .map((ta) => ta.classId),
      };
    },

    async listSchoolStudents(actor) {
      const store = readStore();
      const { school } = assertSchoolAdmin(store, actor);
      return store.enrolments
        .filter((e) => e.schoolId === school.id)
        .map((e) => hydrateEnrolment(store, e));
    },

    async enrolStudent(actor, data) {
      const store = readStore();
      const { live, school } = assertSchoolAdmin(store, actor);
      const fullName = String(data?.fullName || '').trim();
      const classId = data?.classId;
      if (!fullName || !classId) {
        throw new RepositoryError('VALIDATION_ERROR', 400, 'Student full name and classId are required.');
      }
      const cls = store.classes.find((c) => c.id === classId && c.schoolId === school.id && !c.archivedAt);
      if (!cls) {
        throw new RepositoryError('SCHOOL_MISMATCH', 403, 'Target class not found in your school.');
      }

      const nowIso = new Date().toISOString();
      const nextNum = store.learners.length + 1;
      const learnerRef = `SKN-LRN-${String(nextNum).padStart(4, '0')}`;
      const learner = {
        id: makeId('learner'),
        learnerRef,
        fullName,
        birthYear: data?.birthYear ? Number(data.birthYear) : null,
        iemisStudentId: data?.iemisStudentId ? String(data.iemisStudentId).trim() : null,
        studentUserId: null,
        createdAt: nowIso,
      };
      store.learners.push(learner);

      const classCount = store.enrolments.filter((e) => e.classId === cls.id).length + 1;
      const roll = String(data?.rollNumber || String(classCount).padStart(2, '0'));
      const enrolment = {
        id: makeId('enrol'),
        schoolId: school.id,
        classId: cls.id,
        learnerId: learner.id,
        academicYear: String(data?.academicYear || cls.academicYear || '2082'),
        localAlias: String(data?.localAlias || `S${String(classCount).padStart(2, '0')}`),
        rollNumber: roll,
        status: 'active',
        createdAt: nowIso,
      };
      store.enrolments.push(enrolment);

      const rawToken = generateOpaqueToken('SKN-QR');
      const cred = {
        id: makeId('cred'),
        schoolId: school.id,
        learnerId: learner.id,
        tokenHash: sha256Hex(rawToken),
        demoRawToken: rawToken,
        tokenPreview: makeTokenPreview(rawToken),
        status: 'active',
        issuedAt: nowIso,
        revokedAt: null,
        reissuedFromId: null,
      };
      store.idCredentials.push(cred);

      appendAudit(store, {
        schoolId: school.id,
        actorUserId: live.id,
        actorRole: 'school',
        action: 'student.enrolled',
        resourceType: 'enrolment',
        resourceId: enrolment.id,
        metadataJson: { learnerRef, classId: cls.id },
      });

      writeStore(store);
      return {
        ...hydrateEnrolment(store, enrolment),
        initialQrToken: rawToken,
      };
    },

    async updateStudent(actor, learnerId, data) {
      const store = readStore();
      const { live, school } = assertSchoolAdmin(store, actor);
      const enrolment = store.enrolments.find((e) => e.learnerId === learnerId && e.schoolId === school.id);
      if (!enrolment) {
        throw new RepositoryError('NOT_FOUND', 404, 'Learner is not enrolled in your school.');
      }
      const learner = store.learners.find((l) => l.id === learnerId);
      if (!learner) {
        throw new RepositoryError('NOT_FOUND', 404, 'Learner not found.');
      }

      if (data?.fullName !== undefined) learner.fullName = String(data.fullName).trim();
      if (data?.birthYear !== undefined) learner.birthYear = data.birthYear ? Number(data.birthYear) : null;
      if (data?.iemisStudentId !== undefined) learner.iemisStudentId = data.iemisStudentId ? String(data.iemisStudentId).trim() : null;
      if (data?.rollNumber !== undefined) enrolment.rollNumber = String(data.rollNumber).trim();
      if (data?.localAlias !== undefined) enrolment.localAlias = String(data.localAlias).trim();
      if (data?.classId !== undefined) {
        const cls = store.classes.find((c) => c.id === data.classId && c.schoolId === school.id && !c.archivedAt);
        if (!cls) throw new RepositoryError('SCHOOL_MISMATCH', 403, 'Target class not found in your school.');
        enrolment.classId = cls.id;
      }

      appendAudit(store, {
        schoolId: school.id,
        actorUserId: live.id,
        actorRole: 'school',
        action: 'student.updated',
        resourceType: 'learner',
        resourceId: learner.id,
      });

      writeStore(store);
      return hydrateEnrolment(store, enrolment);
    },

    async archiveEnrolment(actor, enrolmentId) {
      const store = readStore();
      const { live, school } = assertSchoolAdmin(store, actor);
      const enrolment = store.enrolments.find((e) => e.id === enrolmentId && e.schoolId === school.id);
      if (!enrolment) {
        throw new RepositoryError('NOT_FOUND', 404, 'Enrolment not found in your school.');
      }
      enrolment.status = 'archived';
      appendAudit(store, {
        schoolId: school.id,
        actorUserId: live.id,
        actorRole: 'school',
        action: 'enrolment.archived',
        resourceType: 'enrolment',
        resourceId: enrolment.id,
      });
      writeStore(store);
      return hydrateEnrolment(store, enrolment);
    },

    async importStudentsCsv(actor, rows, { dryRun = true } = {}) {
      const store = readStore();
      const { live, school } = assertSchoolAdmin(store, actor);
      const schoolClasses = store.classes.filter((c) => c.schoolId === school.id && !c.archivedAt);
      const existingEnrolments = store.enrolments
        .filter((e) => e.schoolId === school.id && e.status === 'active')
        .map((e) => hydrateEnrolment(store, e));

      const validRows = [];
      const errors = [];
      const duplicates = [];

      (rows || []).forEach((row, index) => {
        const rowNum = index + 1;
        const fullName = String(row.fullName || row.full_name || '').trim();
        const grade = String(row.grade || '').trim();
        const section = String(row.section || 'A').trim();
        const rollNumber = String(row.rollNumber || row.roll_number || '').trim();
        const birthYear = row.birthYear || row.birth_year ? Number(row.birthYear || row.birth_year) : null;

        if (!fullName) {
          errors.push({ row: rowNum, field: 'full_name', message: 'Full name is required.' });
          return;
        }
        const matchedClass =
          schoolClasses.find((c) => c.id === row.classId) ||
          schoolClasses.find((c) => c.grade === grade && c.section.toLowerCase() === section.toLowerCase()) ||
          schoolClasses[0];

        if (!matchedClass) {
          errors.push({ row: rowNum, field: 'class', message: `No matching active class for Grade ${grade}-${section}.` });
          return;
        }
        if (birthYear !== null && (Number.isNaN(birthYear) || birthYear < 1995 || birthYear > 2030)) {
          errors.push({ row: rowNum, field: 'birth_year', message: 'Birth year must be between 1995 and 2030.' });
          return;
        }

        const isDuplicate = existingEnrolments.some(
          (e) =>
            e.classId === matchedClass.id &&
            (e.fullName.toLowerCase() === fullName.toLowerCase() || (rollNumber && e.rollNumber === rollNumber))
        );
        if (isDuplicate) {
          duplicates.push({
            row: rowNum,
            fullName,
            className: matchedClass.name,
            rollNumber,
            reason: 'Matches an existing active pupil in this class.',
          });
          return;
        }

        validRows.push({
          row: rowNum,
          fullName,
          classId: matchedClass.id,
          className: matchedClass.name,
          rollNumber: rollNumber || null,
          birthYear,
          localAlias: row.localAlias || row.local_alias || null,
        });
      });

      if (dryRun) {
        return { dryRun: true, validRows, errors, duplicates, importedCount: 0 };
      }

      const imported = [];
      for (const item of validRows) {
        const nowIso = new Date().toISOString();
        const nextNum = store.learners.length + 1;
        const learner = {
          id: makeId('learner'),
          learnerRef: `SKN-LRN-${String(nextNum).padStart(4, '0')}`,
          fullName: item.fullName,
          birthYear: item.birthYear,
          iemisStudentId: null,
          studentUserId: null,
          createdAt: nowIso,
        };
        store.learners.push(learner);
        const classCount = store.enrolments.filter((e) => e.classId === item.classId).length + 1;
        const enrolment = {
          id: makeId('enrol'),
          schoolId: school.id,
          classId: item.classId,
          learnerId: learner.id,
          academicYear: '2082',
          localAlias: item.localAlias || `S${String(classCount).padStart(2, '0')}`,
          rollNumber: item.rollNumber || String(classCount).padStart(2, '0'),
          status: 'active',
          createdAt: nowIso,
        };
        store.enrolments.push(enrolment);
        const rawToken = generateOpaqueToken('SKN-QR');
        store.idCredentials.push({
          id: makeId('cred'),
          schoolId: school.id,
          learnerId: learner.id,
          tokenHash: sha256Hex(rawToken),
          demoRawToken: rawToken,
          tokenPreview: makeTokenPreview(rawToken),
          status: 'active',
          issuedAt: nowIso,
          revokedAt: null,
          reissuedFromId: null,
        });
        imported.push(hydrateEnrolment(store, enrolment));
      }

      appendAudit(store, {
        schoolId: school.id,
        actorUserId: live.id,
        actorRole: 'school',
        action: 'students.csv_imported',
        resourceType: 'enrolment',
        metadataJson: { importedCount: imported.length, errorCount: errors.length, duplicateCount: duplicates.length },
      });

      writeStore(store);
      return { dryRun: false, validRows, errors, duplicates, importedCount: imported.length, imported };
    },

    async issueStudentInvitation(actor, learnerId) {
      const store = readStore();
      const { live, school } = assertSchoolAdmin(store, actor);
      const enrolment = store.enrolments.find(
        (e) => e.learnerId === learnerId && e.schoolId === school.id && e.status === 'active'
      );
      if (!enrolment) {
        throw new RepositoryError('NOT_FOUND', 404, 'Active learner enrolment not found in your school.');
      }

      const rawCode = generateOpaqueToken('SKN-INV');
      const now = new Date();
      const expiresAt = new Date(now.getTime() + 7 * 86400000).toISOString();
      const inv = {
        id: makeId('inv'),
        schoolId: school.id,
        learnerId,
        enrolmentId: enrolment.id,
        tokenHash: sha256Hex(rawCode),
        codePreview: makeTokenPreview(rawCode),
        expiresAt,
        redeemedAt: null,
        redeemedBy: null,
        createdBy: live.id,
        createdAt: now.toISOString(),
      };
      store.studentInvitations.push(inv);

      appendAudit(store, {
        schoolId: school.id,
        actorUserId: live.id,
        actorRole: 'school',
        action: 'student_invitation.issued',
        resourceType: 'student_invitation',
        resourceId: inv.id,
        metadataJson: { learnerId, expiresAt },
      });

      writeStore(store);
      return {
        invitationId: inv.id,
        invitationCode: rawCode,
        expiresAt,
        learnerId,
      };
    },

    async listTermResults(actor, learnerId = null) {
      const store = readStore();
      const { school } = assertSchoolAdmin(store, actor);
      return store.termResults
        .filter((tr) => tr.schoolId === school.id && (!learnerId || tr.learnerId === learnerId))
        .map((tr) => {
          const learner = store.learners.find((l) => l.id === tr.learnerId);
          return { ...tr, learnerName: learner?.fullName || null, learnerRef: learner?.learnerRef || null };
        });
    },

    async upsertTermResult(actor, data) {
      const store = readStore();
      const { live, school } = assertSchoolAdmin(store, actor);
      const { id, learnerId, academicYear, termName, subjectName, marksObtained, maxMarks, sourceType, verificationStatus, examSymbolNo } =
        data || {};

      const marks = Number(marksObtained);
      const max = Number(maxMarks);
      if (!learnerId || !academicYear || !termName || !subjectName || Number.isNaN(marks) || Number.isNaN(max) || max <= 0 || marks < 0 || marks > max) {
        throw new RepositoryError('VALIDATION_ERROR', 400, 'Valid learner, term, subject, and marks (0 <= marks <= maxMarks) are required.');
      }

      const enrolment = store.enrolments.find((e) => e.learnerId === learnerId && e.schoolId === school.id);
      if (!enrolment) {
        throw new RepositoryError('SCHOOL_MISMATCH', 403, 'Learner is not enrolled in your school.');
      }

      const nowIso = new Date().toISOString();
      let record = id ? store.termResults.find((tr) => tr.id === id && tr.schoolId === school.id) : null;
      if (record) {
        record.academicYear = String(academicYear);
        record.termName = String(termName);
        record.subjectName = String(subjectName);
        record.marksObtained = marks;
        record.maxMarks = max;
        record.sourceType = sourceType || record.sourceType || 'school_term';
        record.examSymbolNo = examSymbolNo ?? record.examSymbolNo ?? null;
        record.verificationStatus = verificationStatus || record.verificationStatus;
        if (record.verificationStatus === 'verified') record.verifiedBy = live.id;
      } else {
        record = {
          id: makeId('tr'),
          schoolId: school.id,
          learnerId,
          enrolmentId: enrolment.id,
          academicYear: String(academicYear),
          termName: String(termName),
          subjectName: String(subjectName),
          marksObtained: marks,
          maxMarks: max,
          sourceType: sourceType || 'school_term',
          examSymbolNo: examSymbolNo || null,
          verificationStatus: verificationStatus || 'verified',
          verifiedBy: (verificationStatus || 'verified') === 'verified' ? live.id : null,
          createdAt: nowIso,
        };
        store.termResults.push(record);
      }

      appendAudit(store, {
        schoolId: school.id,
        actorUserId: live.id,
        actorRole: 'school',
        action: 'term_result.upserted',
        resourceType: 'term_result',
        resourceId: record.id,
        metadataJson: { learnerId, termName: record.termName, subjectName: record.subjectName, verificationStatus: record.verificationStatus },
      });

      writeStore(store);
      return record;
    },

    async listCredentials(actor, learnerId = null) {
      const store = readStore();
      const { school } = assertSchoolAdmin(store, actor);
      return store.idCredentials
        .filter((c) => c.schoolId === school.id && (!learnerId || c.learnerId === learnerId))
        .map((c) => {
          const learner = store.learners.find((l) => l.id === c.learnerId);
          return {
            id: c.id,
            schoolId: c.schoolId,
            learnerId: c.learnerId,
            learnerRef: learner?.learnerRef || null,
            learnerName: learner?.fullName || null,
            tokenPreview: c.tokenPreview,
            demoRawToken: c.status === 'active' ? c.demoRawToken || null : null,
            status: c.status,
            issuedAt: c.issuedAt,
            revokedAt: c.revokedAt,
            reissuedFromId: c.reissuedFromId,
          };
        });
    },

    async reissueCredential(actor, learnerId) {
      const store = readStore();
      const { live, school } = assertSchoolAdmin(store, actor);
      const enrolment = store.enrolments.find(
        (e) => e.learnerId === learnerId && e.schoolId === school.id && e.status === 'active'
      );
      if (!enrolment) {
        throw new RepositoryError('NOT_FOUND', 404, 'Learner is not actively enrolled in your school.');
      }
      const learner = store.learners.find((l) => l.id === learnerId);

      const nowIso = new Date().toISOString();
      let prevId = null;
      for (const cred of store.idCredentials) {
        if (cred.learnerId === learnerId && cred.schoolId === school.id && cred.status === 'active') {
          prevId = cred.id;
          cred.status = 'revoked';
          cred.revokedAt = nowIso;
          cred.demoRawToken = null;
        }
      }

      const rawToken = generateOpaqueToken('SKN-QR');
      const nextCred = {
        id: makeId('cred'),
        schoolId: school.id,
        learnerId,
        tokenHash: sha256Hex(rawToken),
        demoRawToken: rawToken,
        tokenPreview: makeTokenPreview(rawToken),
        status: 'active',
        issuedAt: nowIso,
        revokedAt: null,
        reissuedFromId: prevId,
      };
      store.idCredentials.push(nextCred);

      appendAudit(store, {
        schoolId: school.id,
        actorUserId: live.id,
        actorRole: 'school',
        action: 'credential.reissued',
        resourceType: 'id_credential',
        resourceId: nextCred.id,
        metadataJson: { learnerId, learnerRef: learner?.learnerRef, revokedId: prevId },
      });

      writeStore(store);
      return {
        credential: {
          id: nextCred.id,
          schoolId: nextCred.schoolId,
          learnerId: nextCred.learnerId,
          learnerRef: learner?.learnerRef || null,
          tokenPreview: nextCred.tokenPreview,
          status: nextCred.status,
          issuedAt: nextCred.issuedAt,
          reissuedFromId: prevId,
        },
        rawToken,
        revokedCredentialId: prevId,
      };
    },

    async getIntegrationSettings(actor) {
      const store = readStore();
      const { school } = assertSchoolAdmin(store, actor);
      return {
        schoolId: school.id,
        schoolName: school.name,
        allowedEmbedOrigins: school.allowedEmbedOrigins || [],
        ssoStatus: 'pending_configuration',
        provisioningStatus: 'pending_configuration',
      };
    },

    async updateIntegrationSettings(actor, { allowedEmbedOrigins }) {
      const store = readStore();
      const { live, school } = assertSchoolAdmin(store, actor);
      if (!Array.isArray(allowedEmbedOrigins)) {
        throw new RepositoryError('VALIDATION_ERROR', 400, 'allowedEmbedOrigins must be an array of origins.');
      }

      const cleaned = [];
      for (const raw of allowedEmbedOrigins) {
        const trimmed = String(raw || '').trim();
        if (!trimmed) continue;
        let parsed;
        try {
          parsed = new URL(trimmed);
        } catch {
          throw new RepositoryError('VALIDATION_ERROR', 400, `Invalid embed origin URL: ${trimmed}`);
        }
        if (!['http:', 'https:'].includes(parsed.protocol)) {
          throw new RepositoryError('VALIDATION_ERROR', 400, `Embed origin must use http or https: ${trimmed}`);
        }
        cleaned.push(parsed.origin);
      }

      school.allowedEmbedOrigins = [...new Set(cleaned)];
      appendAudit(store, {
        schoolId: school.id,
        actorUserId: live.id,
        actorRole: 'school',
        action: 'school.embed_origins_updated',
        resourceType: 'school',
        resourceId: school.id,
        metadataJson: { allowedEmbedOrigins: school.allowedEmbedOrigins },
      });
      writeStore(store);

      return {
        schoolId: school.id,
        allowedEmbedOrigins: school.allowedEmbedOrigins,
      };
    },

    async listAuditEvents(actor, { limit = 50 } = {}) {
      const store = readStore();
      const { school } = assertSchoolAdmin(store, actor);
      const safeLimit = Math.max(1, Math.min(Number(limit) || 50, 200));
      return store.auditEvents.filter((a) => a.schoolId === school.id).slice(0, safeLimit);
    },

    // =========================================================================
    // Teacher Workspace (assigned classes ONLY!)
    // =========================================================================

    async listTeacherClasses(actor) {
      const store = readStore();
      const live = assertApprovedTeacher(store, actor);
      return store.classes
        .filter((c) => c.schoolId === live.schoolId && !c.archivedAt && live.assignedClassIds.includes(c.id))
        .map((c) => {
          const assignment = store.teacherAssignments.find(
            (ta) => ta.membershipId === live.membershipId && ta.classId === c.id && ta.active
          );
          const subject = store.subjects.find((s) => s.id === assignment?.subjectId);
          return {
            ...c,
            subjectId: subject?.id || null,
            subjectCode: subject?.code || null,
            subjectNameEn: subject?.nameEn || null,
            subjectNameNe: subject?.nameNe || null,
            studentCount: store.enrolments.filter((e) => e.classId === c.id && e.status === 'active').length,
          };
        });
    },

    async getClassWorkspace(actor, classId) {
      const store = readStore();
      const live = assertApprovedTeacher(store, actor);
      const cls = assertTeacherAssignedClass(store, live, classId);

      const assignment = store.teacherAssignments.find(
        (ta) => ta.membershipId === live.membershipId && ta.classId === cls.id && ta.active
      );
      const subject = store.subjects.find((s) => s.id === assignment?.subjectId) || null;
      const school = store.schools.find((s) => s.id === live.schoolId);

      const roster = store.enrolments
        .filter((e) => e.classId === cls.id && e.schoolId === live.schoolId && e.status === 'active')
        .map((e) => hydrateEnrolment(store, e));

      const rosterEnrolmentIds = new Set(roster.map((r) => r.id));
      const rosterLearnerIds = new Set(roster.map((r) => r.learnerId));

      const sessions = store.sessions
        .filter((s) => s.classId === cls.id && s.schoolId === live.schoolId)
        .map((ses) => {
          const sessionType = ses.sessionType || 'quiz';
          const sesQuestions = store.questions
            .filter((q) => q.sessionId === ses.id)
            .sort((a, b) => a.orderIndex - b.orderIndex);
          const sesMappings = store.cardMappings.filter((cm) => cm.sessionId === ses.id && cm.active);
          const sesResponses = store.responses.filter((r) => r.sessionId === ses.id);
          const sesCauses = store.confirmedCauses.filter((c) => c.sessionId === ses.id);
          const sesPeerActivities = store.peerActivities.filter((pa) => pa.sessionId === ses.id);

          let pareto = null;
          let understandingSummary = null;

          if (sessionType === 'understanding_check') {
            const primaryQ = sesQuestions[0] || null;
            const qResponses = primaryQ
              ? sesResponses.filter((r) => r.questionId === primaryQ.id)
              : sesResponses;
            understandingSummary = summarizeUnderstandingCheck({
              totalRoster: roster.length,
              responses: qResponses,
              paperTally: primaryQ?.paperTallyJson || null,
              legend: ses.responseLegend || primaryQ?.responseLegend || UNDERSTANDING_LEGEND_V1,
            });
          } else {
            const primaryQuestion =
              sesQuestions.find((q) => q.questionType === 'knowledge_check') || sesQuestions[0] || null;
            pareto = primaryQuestion
              ? computeParetoFromRecords({
                  totalRoster: roster.length,
                  responses: sesResponses.filter((r) => r.questionId === primaryQuestion.id),
                  confirmedCauses: sesCauses.filter((c) => c.questionId === primaryQuestion.id),
                  answerKey: primaryQuestion.answerKey,
                })
              : null;
          }

          return {
            ...ses,
            sessionType,
            roundNumber: ses.roundNumber || 1,
            questions: sesQuestions,
            cardMappings: sesMappings,
            responses: sesResponses,
            confirmedCauses: sesCauses,
            peerActivities: sesPeerActivities,
            pareto,
            understandingSummary,
          };
        });

      const skillReviews = store.skillReviews.filter(
        (sr) => sr.schoolId === live.schoolId && rosterEnrolmentIds.has(sr.enrolmentId)
      );
      const termResults = store.termResults.filter(
        (tr) => tr.schoolId === live.schoolId && rosterLearnerIds.has(tr.learnerId)
      );
      const correctionRequests = store.correctionRequests.filter(
        (cr) => cr.schoolId === live.schoolId && rosterLearnerIds.has(cr.learnerId)
      );

      return {
        school: { id: school.id, name: school.name, municipality: school.municipality },
        class: cls,
        subject,
        roster,
        skills: store.skills,
        sessions,
        skillReviews,
        termResults,
        correctionRequests,
      };
    },

    async listSessions(actor, classId) {
      const store = readStore();
      const live = assertApprovedTeacher(store, actor);
      assertTeacherAssignedClass(store, live, classId);
      return store.sessions.filter((s) => s.classId === classId && s.schoolId === live.schoolId);
    },

    async createSession(actor, data) {
      const store = readStore();
      const live = assertApprovedTeacher(store, actor);
      const classId = data?.classId;
      const cls = assertTeacherAssignedClass(store, live, classId);

      const assignment = store.teacherAssignments.find(
        (ta) => ta.membershipId === live.membershipId && ta.classId === cls.id && ta.active
      );
      const subjectId = data?.subjectId || assignment?.subjectId || store.subjects.find((s) => s.schoolId === live.schoolId)?.id;
      const mode = ['live', 'fixture', 'paper_tally'].includes(data?.mode) ? data.mode : 'live';
      const sessionType = data?.sessionType === 'understanding_check' ? 'understanding_check' : 'quiz';
      const nowIso = new Date().toISOString();

      let roundNumber = Number(data?.roundNumber || 1);
      const parentSessionId = data?.parentSessionId || null;
      if (parentSessionId) {
        const parentSes = store.sessions.find(
          (s) => s.id === parentSessionId && s.classId === cls.id && s.schoolId === live.schoolId
        );
        if (!parentSes) {
          throw new RepositoryError('NOT_FOUND', 404, 'Parent session not found in this class.');
        }
        roundNumber = Math.max(roundNumber, (parentSes.roundNumber || 1) + 1);
      }

      const responseLegend =
        sessionType === 'understanding_check'
          ? data?.responseLegend || UNDERSTANDING_LEGEND_V1
          : data?.responseLegend || null;

      const session = {
        id: makeId('session'),
        schoolId: live.schoolId,
        classId: cls.id,
        subjectId,
        teacherUserId: live.id,
        title: String(
          data?.title ||
            (sessionType === 'understanding_check'
              ? 'Understanding Check'
              : 'Live ClassPulse Quiz')
        ).trim(),
        skillId: data?.skillId || null,
        mode,
        sessionType,
        responseLegend,
        parentSessionId,
        roundNumber,
        teacherAction: null,
        status: 'active',
        createdAt: nowIso,
        completedAt: null,
      };
      store.sessions.push(session);

      // Auto-map active class roster to cards 0..N-1
      const activeEnrolments = store.enrolments.filter(
        (e) => e.classId === cls.id && e.schoolId === live.schoolId && e.status === 'active'
      );
      activeEnrolments.slice(0, 40).forEach((e, idx) => {
        store.cardMappings.push({
          id: makeId('cm'),
          schoolId: live.schoolId,
          sessionId: session.id,
          markerId: idx,
          enrolmentId: e.id,
          localAlias: e.localAlias,
          active: true,
        });
      });

      let initialCreatedQuestion = null;
      if (data?.initialQuestion) {
        const q = data.initialQuestion;
        const qType =
          sessionType === 'understanding_check'
            ? 'understanding_check'
            : q.questionType || 'knowledge_check';
        initialCreatedQuestion = {
          id: makeId('q'),
          schoolId: live.schoolId,
          sessionId: session.id,
          skillId: q.skillId || session.skillId,
          questionType: qType,
          promptEn: String(q.promptEn || '').trim(),
          promptNe: String(q.promptNe || '').trim(),
          optionsJson: q.optionsJson || { A: 'A', B: 'B', C: 'C', D: 'D' },
          responseLegend: qType === 'understanding_check' ? responseLegend : q.responseLegend || null,
          answerKey:
            qType === 'confidence_poll' || qType === 'understanding_check'
              ? null
              : q.answerKey || null,
          orderIndex: 1,
          paperTallyJson: null,
          createdAt: nowIso,
        };
        store.questions.push(initialCreatedQuestion);
      } else if (sessionType === 'understanding_check') {
        initialCreatedQuestion = {
          id: makeId('q'),
          schoolId: live.schoolId,
          sessionId: session.id,
          skillId: session.skillId,
          questionType: 'understanding_check',
          promptEn: data?.topic
            ? `How is this lesson going? (${String(data.topic).trim()})`
            : 'How is this lesson going?',
          promptNe: data?.topic
            ? `यो पाठ कस्तो लागिरहेको छ? (${String(data.topic).trim()})`
            : 'यो पाठ कस्तो लागिरहेको छ?',
          optionsJson: {
            A: 'I understand',
            B: 'Please slow down',
            C: 'Show another example',
            D: 'I need help',
          },
          responseLegend,
          answerKey: null,
          orderIndex: 1,
          paperTallyJson: null,
          createdAt: nowIso,
        };
        store.questions.push(initialCreatedQuestion);
      }

      appendAudit(store, {
        schoolId: live.schoolId,
        actorUserId: live.id,
        actorRole: 'teacher',
        action: 'session.created',
        resourceType: 'session',
        resourceId: session.id,
        metadataJson: { classId: cls.id, mode, sessionType, parentSessionId },
      });

      writeStore(store);
      return {
        ...session,
        questions: initialCreatedQuestion ? [initialCreatedQuestion] : [],
      };
    },

    async updateSession(actor, sessionId, data) {
      const store = readStore();
      const live = assertApprovedTeacher(store, actor);
      const session = store.sessions.find((s) => s.id === sessionId);
      if (!session) throw new RepositoryError('NOT_FOUND', 404, 'Session not found.');
      assertTeacherAssignedClass(store, live, session.classId);

      if (data?.title !== undefined) {
        session.title = String(data.title).trim() || session.title;
      }
      if (data?.status && ['draft', 'active', 'completed'].includes(data.status)) {
        session.status = data.status;
        if (data.status === 'completed' && !session.completedAt) {
          session.completedAt = new Date().toISOString();
        }
      }
      if (data?.teacherAction !== undefined) {
        session.teacherAction = data.teacherAction
          ? {
              ...data.teacherAction,
              by: live.id,
              at: new Date().toISOString(),
            }
          : null;
      }

      writeStore(store);
      return session;
    },

    async createQuestion(actor, sessionId, data) {
      const store = readStore();
      const live = assertApprovedTeacher(store, actor);
      const session = store.sessions.find((s) => s.id === sessionId);
      if (!session) throw new RepositoryError('NOT_FOUND', 404, 'Session not found.');
      assertTeacherAssignedClass(store, live, session.classId);

      const questionType = ['knowledge_check', 'confidence_poll', 'followup', 'retest'].includes(data?.questionType)
        ? data.questionType
        : 'knowledge_check';
      const promptEn = String(data?.promptEn || '').trim();
      if (!promptEn) {
        throw new RepositoryError('VALIDATION_ERROR', 400, 'Question prompt is required.');
      }

      const existingCount = store.questions.filter((q) => q.sessionId === session.id).length;
      const question = {
        id: makeId('q'),
        schoolId: live.schoolId,
        sessionId: session.id,
        skillId: data?.skillId || session.skillId,
        questionType,
        promptEn,
        promptNe: String(data?.promptNe || '').trim(),
        optionsJson: data?.optionsJson || { A: 'Option A', B: 'Option B', C: 'Option C', D: 'Option D' },
        answerKey: questionType === 'confidence_poll' ? null : data?.answerKey || null,
        orderIndex: existingCount + 1,
        paperTallyJson: null,
        createdAt: new Date().toISOString(),
      };
      store.questions.push(question);
      writeStore(store);
      return question;
    },

    async recordResponses(actor, sessionId, questionId, entries) {
      const store = readStore();
      const live = assertApprovedTeacher(store, actor);
      const session = store.sessions.find((s) => s.id === sessionId);
      if (!session) throw new RepositoryError('NOT_FOUND', 404, 'Session not found.');
      assertTeacherAssignedClass(store, live, session.classId);

      const question = store.questions.find((q) => q.id === questionId && q.sessionId === session.id);
      if (!question) throw new RepositoryError('NOT_FOUND', 404, 'Question not found in session.');

      // Summary-only paper tally mode (never attributes individual student answers)
      if (entries && !Array.isArray(entries) && entries.paperTally) {
        const pt = entries.paperTally;
        question.paperTallyJson = {
          A: Math.max(0, Number(pt.A || 0)),
          B: Math.max(0, Number(pt.B || 0)),
          C: Math.max(0, Number(pt.C || 0)),
          D: Math.max(0, Number(pt.D || 0)),
          missing: Math.max(0, Number(pt.missing || 0)),
          updatedAt: new Date().toISOString(),
          updatedBy: live.id,
        };
        writeStore(store);
        return { mode: 'paper_tally', questionId: question.id, paperTally: question.paperTallyJson };
      }

      const list = Array.isArray(entries) ? entries : [entries];
      const nowIso = new Date().toISOString();
      const saved = [];

      for (const item of list) {
        let enrolmentId = item.enrolmentId;
        if (!enrolmentId && item.markerId !== undefined && item.markerId !== null) {
          const mapping = store.cardMappings.find(
            (cm) => cm.sessionId === session.id && cm.markerId === Number(item.markerId) && cm.active
          );
          if (!mapping) continue;
          enrolmentId = mapping.enrolmentId;
        }
        const enrolment = store.enrolments.find(
          (e) => e.id === enrolmentId && e.classId === session.classId && e.schoolId === live.schoolId
        );
        if (!enrolment) {
          throw new RepositoryError('SCHOOL_MISMATCH', 403, 'Enrolment does not belong to this assigned class.');
        }

        const choice = item.isMissing ? null : item.choice ? String(item.choice).toUpperCase() : null;
        if (choice !== null && !['A', 'B', 'C', 'D'].includes(choice)) {
          throw new RepositoryError('VALIDATION_ERROR', 400, `Invalid choice: ${choice}`);
        }
        const evidenceType = ['scan', 'manual', 'private', 'simulation'].includes(item.evidenceType)
          ? item.evidenceType
          : 'manual';
        const isMissing = Boolean(item.isMissing || choice === null);
        const eventId = item.eventId || makeId('ev');

        // Idempotent check by eventId
        const byEvent = store.responses.find((r) => r.eventId === eventId);
        if (byEvent) {
          saved.push(byEvent);
          continue;
        }

        const existing = store.responses.find(
          (r) => r.questionId === question.id && r.enrolmentId === enrolment.id
        );

        if (existing) {
          existing.choice = choice;
          existing.evidenceType = evidenceType;
          existing.confidenceFlag = item.confidenceFlag || (isMissing ? 'missing' : 'confirmed');
          existing.isMissing = isMissing;
          existing.revision += 1;
          existing.revisionsJson = [
            ...(existing.revisionsJson || []),
            {
              revision: existing.revision,
              choice,
              isMissing,
              evidenceType,
              by: live.id,
              at: nowIso,
            },
          ];
          existing.recordedBy = live.id;
          existing.updatedAt = nowIso;
          saved.push(existing);
        } else {
          const rec = {
            id: makeId('resp'),
            eventId,
            schoolId: live.schoolId,
            sessionId: session.id,
            questionId: question.id,
            enrolmentId: enrolment.id,
            choice,
            evidenceType,
            confidenceFlag: item.confidenceFlag || (isMissing ? 'missing' : 'confirmed'),
            isMissing,
            revision: 1,
            revisionsJson: [
              {
                revision: 1,
                choice,
                isMissing,
                evidenceType,
                by: live.id,
                at: nowIso,
              },
            ],
            recordedBy: live.id,
            updatedAt: nowIso,
          };
          store.responses.push(rec);
          saved.push(rec);
        }
      }

      writeStore(store);
      const rosterCount = store.enrolments.filter((e) => e.classId === session.classId && e.status === 'active').length;
      const questionResponses = store.responses.filter((r) => r.questionId === question.id);
      const questionCauses = store.confirmedCauses.filter((c) => c.questionId === question.id);
      const isUnderstanding =
        session.sessionType === 'understanding_check' ||
        question.questionType === 'understanding_check';

      return {
        saved,
        responses: questionResponses,
        pareto: isUnderstanding
          ? null
          : computeParetoFromRecords({
              totalRoster: rosterCount,
              responses: questionResponses,
              confirmedCauses: questionCauses,
              answerKey: question.answerKey,
            }),
        understandingSummary: isUnderstanding
          ? summarizeUnderstandingCheck({
              totalRoster: rosterCount,
              responses: questionResponses,
              paperTally: question.paperTallyJson || null,
              legend: session.responseLegend || question.responseLegend || UNDERSTANDING_LEGEND_V1,
            })
          : null,
      };
    },

    async confirmCauses(actor, sessionId, questionId, causes) {
      const store = readStore();
      const live = assertApprovedTeacher(store, actor);
      const session = store.sessions.find((s) => s.id === sessionId);
      if (!session) throw new RepositoryError('NOT_FOUND', 404, 'Session not found.');
      assertTeacherAssignedClass(store, live, session.classId);

      if (session.sessionType === 'understanding_check') {
        throw new RepositoryError(
          'INVALID_SESSION_MODE',
          400,
          'Error diagnosis (Pareto) is only available for Quiz sessions, not Understanding Checks.'
        );
      }

      const question = store.questions.find((q) => q.id === questionId && q.sessionId === session.id);
      if (!question) throw new RepositoryError('NOT_FOUND', 404, 'Question not found in session.');
      if (question.questionType === 'understanding_check' || question.questionType === 'confidence_poll') {
        throw new RepositoryError(
          'INVALID_QUESTION_MODE',
          400,
          'Error diagnosis (Pareto) cannot be run on ungraded understanding checks or confidence polls.'
        );
      }

      const list = Array.isArray(causes) ? causes : [causes];
      const nowIso = new Date().toISOString();

      for (const item of list) {
        const enrolment = store.enrolments.find(
          (e) => e.id === item.enrolmentId && e.classId === session.classId && e.schoolId === live.schoolId
        );
        if (!enrolment) {
          throw new RepositoryError('SCHOOL_MISMATCH', 403, 'Enrolment does not belong to this assigned class.');
        }

        const existing = store.confirmedCauses.find(
          (c) => c.questionId === question.id && c.enrolmentId === enrolment.id
        );
        if (existing) {
          existing.causeCode = String(item.causeCode || 'other');
          existing.causeLabelEn = String(item.causeLabelEn || existing.causeCode);
          existing.causeLabelNe = String(item.causeLabelNe || existing.causeLabelEn);
          existing.notes = String(item.notes || '');
          existing.confirmedBy = live.id;
          existing.confirmedAt = nowIso;
        } else {
          store.confirmedCauses.push({
            id: makeId('cause'),
            schoolId: live.schoolId,
            sessionId: session.id,
            questionId: question.id,
            enrolmentId: enrolment.id,
            causeCode: String(item.causeCode || 'other'),
            causeLabelEn: String(item.causeLabelEn || item.causeCode || 'Other'),
            causeLabelNe: String(item.causeLabelNe || item.causeLabelEn || item.causeCode || 'अन्य'),
            notes: String(item.notes || ''),
            confirmedBy: live.id,
            confirmedAt: nowIso,
          });
        }
      }

      writeStore(store);
      const rosterCount = store.enrolments.filter((e) => e.classId === session.classId && e.status === 'active').length;
      const questionResponses = store.responses.filter((r) => r.questionId === question.id);
      const questionCauses = store.confirmedCauses.filter((c) => c.questionId === question.id);

      return {
        confirmedCauses: questionCauses,
        pareto: computeParetoFromRecords({
          totalRoster: rosterCount,
          responses: questionResponses,
          confirmedCauses: questionCauses,
          answerKey: question.answerKey,
        }),
      };
    },

    async getSathiRecommendations(actor, sessionId, skillId, options = {}) {
      const store = readStore();
      const live = assertApprovedTeacher(store, actor);
      const session = store.sessions.find((s) => s.id === sessionId);
      if (!session) throw new RepositoryError('NOT_FOUND', 404, 'Session not found.');
      assertTeacherAssignedClass(store, live, session.classId);

      const enrolments = store.enrolments
        .filter((e) => e.classId === session.classId && e.schoolId === live.schoolId && e.status === 'active')
        .map((e) => hydrateEnrolment(store, e));

      const sesQuestions = store.questions.filter((q) => q.sessionId === session.id);
      const targetQuestion =
        sesQuestions.find((q) => q.id === options.questionId) ||
        sesQuestions.find((q) => q.questionType === 'knowledge_check') ||
        sesQuestions[0];

      const responses = targetQuestion
        ? store.responses.filter((r) => r.questionId === targetQuestion.id)
        : [];
      const confirmedCauses = targetQuestion
        ? store.confirmedCauses.filter((c) => c.questionId === targetQuestion.id)
        : [];
      const existingActivities = store.peerActivities.filter((pa) => pa.schoolId === live.schoolId);

      const isUnderstanding =
        session.sessionType === 'understanding_check' ||
        targetQuestion?.questionType === 'understanding_check';

      let effectiveOptions = { ...options };
      if (isUnderstanding) {
        // Paper tallies NEVER produce individual help assignments.
        const isAnonymousTally = Boolean(targetQuestion?.paperTallyJson);
        const derivedHelpIds = isAnonymousTally
          ? []
          : responses
              .filter((r) => !r.isMissing && String(r.choice || '').toUpperCase() === 'D')
              .map((r) => r.enrolmentId);
        const mergedHelpIds = Array.from(
          new Set([...(options.helpRequestIds || []), ...derivedHelpIds])
        );

        // Verified tutors for an understanding check MUST come from verified skill evidence
        // (demonstrated SkillReviews or mastered quiz questions on the skill) — NEVER from A ("I understand")!
        const targetSkillId = skillId || session.skillId;
        const verifiedTutorIds = new Set();
        for (const sr of store.skillReviews) {
          if (
            sr.schoolId === live.schoolId &&
            sr.status === 'demonstrated' &&
            (!targetSkillId || sr.skillId === targetSkillId)
          ) {
            verifiedTutorIds.add(sr.enrolmentId);
          }
        }
        for (const q of store.questions) {
          if (
            q.schoolId === live.schoolId &&
            q.answerKey &&
            (!targetSkillId || q.skillId === targetSkillId)
          ) {
            const qSes = store.sessions.find((s) => s.id === q.sessionId);
            if (!qSes || qSes.classId !== session.classId) continue;
            for (const qr of store.responses) {
              if (qr.questionId === q.id && !qr.isMissing && qr.choice === q.answerKey) {
                verifiedTutorIds.add(qr.enrolmentId);
              }
            }
          }
        }

        effectiveOptions = {
          ...options,
          helpRequestIds: mergedHelpIds,
          verifiedTutorEnrolmentIds: Array.from(verifiedTutorIds),
        };
      }

      const plan = computeSathiRecommendations({
        enrolments,
        responses,
        confirmedCauses,
        existingActivities,
        answerKey: isUnderstanding ? null : targetQuestion?.answerKey || null,
        options: effectiveOptions,
      });

      const skill = store.skills.find((s) => s.id === (skillId || session.skillId)) || null;
      return {
        sessionId: session.id,
        skill,
        ...plan,
        savedActivities: store.peerActivities.filter((pa) => pa.sessionId === session.id),
      };
    },

    async savePeerActivity(actor, data) {
      const store = readStore();
      const live = assertApprovedTeacher(store, actor);
      const session = store.sessions.find((s) => s.id === data?.sessionId);
      if (!session) throw new RepositoryError('NOT_FOUND', 404, 'Session not found.');
      assertTeacherAssignedClass(store, live, session.classId);

      const learnerEnrol = store.enrolments.find(
        (e) => e.id === data?.learnerEnrolmentId && e.classId === session.classId && e.schoolId === live.schoolId
      );
      if (!learnerEnrol) {
        throw new RepositoryError('SCHOOL_MISMATCH', 403, 'Learner enrolment does not belong to this assigned class.');
      }

      let tutorEnrolId = data?.tutorEnrolmentId || null;
      if (tutorEnrolId) {
        const tutorEnrol = store.enrolments.find(
          (e) => e.id === tutorEnrolId && e.classId === session.classId && e.schoolId === live.schoolId
        );
        if (!tutorEnrol) {
          throw new RepositoryError('SCHOOL_MISMATCH', 403, 'Tutor enrolment does not belong to this assigned class.');
        }
        if (tutorEnrol.id === learnerEnrol.id) {
          throw new RepositoryError('VALIDATION_ERROR', 400, 'Tutor and learner cannot be the same student.');
        }
      }

      const nowIso = new Date().toISOString();
      const activity = {
        id: makeId('peer'),
        schoolId: live.schoolId,
        sessionId: session.id,
        skillId: data?.skillId || session.skillId || 'skill-frac-unlike',
        activityType: ['pair', 'trio', 'teacher_group'].includes(data?.activityType) ? data.activityType : 'pair',
        tutorEnrolmentId: tutorEnrolId,
        learnerEnrolmentId: learnerEnrol.id,
        explanationReason: String(data?.explanationReason || 'Teacher-selected support activity.'),
        status: ['suggested', 'started', 'completed', 'opted_out'].includes(data?.status) ? data.status : 'suggested',
        teacherEdited: Boolean(data?.teacherEdited),
        retestBeforeChoice: data?.retestBeforeChoice || null,
        retestAfterChoice: data?.retestAfterChoice || null,
        retestPassed: data?.retestPassed ?? null,
        nextReviewDate: data?.nextReviewDate || null,
        createdAt: nowIso,
        completedAt: data?.status === 'completed' ? nowIso : null,
      };
      store.peerActivities.push(activity);
      writeStore(store);
      return activity;
    },

    async updatePeerActivity(actor, activityId, data) {
      const store = readStore();
      const live = assertApprovedTeacher(store, actor);
      const activity = store.peerActivities.find((pa) => pa.id === activityId);
      if (!activity) throw new RepositoryError('NOT_FOUND', 404, 'Peer activity not found.');
      const session = store.sessions.find((s) => s.id === activity.sessionId);
      assertTeacherAssignedClass(store, live, session.classId);

      if (data?.tutorEnrolmentId !== undefined) {
        if (data.tutorEnrolmentId !== null) {
          const tutorEnrol = store.enrolments.find(
            (e) => e.id === data.tutorEnrolmentId && e.classId === session.classId && e.schoolId === live.schoolId
          );
          if (!tutorEnrol) throw new RepositoryError('SCHOOL_MISMATCH', 403, 'Tutor enrolment invalid for this class.');
        }
        activity.tutorEnrolmentId = data.tutorEnrolmentId;
        activity.teacherEdited = true;
      }
      if (data?.activityType !== undefined) activity.activityType = data.activityType;
      if (data?.explanationReason !== undefined) activity.explanationReason = String(data.explanationReason);
      if (data?.status !== undefined) {
        activity.status = data.status;
        if (data.status === 'completed') activity.completedAt = new Date().toISOString();
      }
      if (data?.retestBeforeChoice !== undefined) activity.retestBeforeChoice = data.retestBeforeChoice;
      if (data?.retestAfterChoice !== undefined) activity.retestAfterChoice = data.retestAfterChoice;
      if (data?.retestPassed !== undefined) activity.retestPassed = data.retestPassed;
      if (data?.nextReviewDate !== undefined) activity.nextReviewDate = data.nextReviewDate;

      writeStore(store);
      return activity;
    },

    async saveSkillReview(actor, data) {
      const store = readStore();
      const live = assertApprovedTeacher(store, actor);

      const enrolment = store.enrolments.find(
        (e) =>
          (data?.enrolmentId ? e.id === data.enrolmentId : e.learnerId === data?.learnerId) &&
          e.schoolId === live.schoolId &&
          e.status === 'active'
      );
      if (!enrolment) {
        throw new RepositoryError('NOT_FOUND', 404, 'Active enrolment not found in your school.');
      }
      assertTeacherAssignedClass(store, live, enrolment.classId);

      // Prevent learner ID swapping!
      if (data?.learnerId && data.learnerId !== enrolment.learnerId) {
        throw new RepositoryError('FORBIDDEN', 403, 'Cannot swap learner ID on an enrolment review.');
      }

      const status = ['not_checked', 'practising', 'demonstrated'].includes(data?.status)
        ? data.status
        : 'practising';
      const skillId = data?.skillId || 'skill-frac-unlike';
      const nowIso = new Date().toISOString();

      let review = data?.id
        ? store.skillReviews.find((sr) => sr.id === data.id && sr.schoolId === live.schoolId)
        : store.skillReviews.find(
            (sr) => sr.enrolmentId === enrolment.id && sr.skillId === skillId && sr.schoolId === live.schoolId
          );

      if (review) {
        review.status = status;
        review.strengthEn = String(data?.strengthEn ?? review.strengthEn ?? '');
        review.strengthNe = String(data?.strengthNe ?? review.strengthNe ?? '');
        review.evidenceEn = String(data?.evidenceEn ?? review.evidenceEn ?? '');
        review.evidenceNe = String(data?.evidenceNe ?? review.evidenceNe ?? '');
        review.nextStepEn = String(data?.nextStepEn ?? review.nextStepEn ?? '');
        review.nextStepNe = String(data?.nextStepNe ?? review.nextStepNe ?? '');
        review.nextCheckDate = data?.nextCheckDate ?? review.nextCheckDate ?? null;
        review.sessionId = data?.sessionId ?? review.sessionId ?? null;
        review.verifiedBy = live.id;
        review.verifiedByName = live.fullName;
        review.revision += 1;
        review.revisionsJson = [
          ...(review.revisionsJson || []),
          {
            revision: review.revision,
            status: review.status,
            nextStepEn: review.nextStepEn,
            verifiedBy: live.id,
            at: nowIso,
          },
        ];
        review.updatedAt = nowIso;
      } else {
        review = {
          id: makeId('review'),
          schoolId: live.schoolId,
          learnerId: enrolment.learnerId,
          enrolmentId: enrolment.id,
          skillId,
          sessionId: data?.sessionId || null,
          status,
          strengthEn: String(data?.strengthEn || ''),
          strengthNe: String(data?.strengthNe || ''),
          evidenceEn: String(data?.evidenceEn || ''),
          evidenceNe: String(data?.evidenceNe || ''),
          nextStepEn: String(data?.nextStepEn || ''),
          nextStepNe: String(data?.nextStepNe || ''),
          nextCheckDate: data?.nextCheckDate || null,
          verifiedBy: live.id,
          verifiedByName: live.fullName,
          revision: 1,
          revisionsJson: [
            {
              revision: 1,
              status,
              nextStepEn: String(data?.nextStepEn || ''),
              verifiedBy: live.id,
              at: nowIso,
            },
          ],
          updatedAt: nowIso,
        };
        store.skillReviews.push(review);
      }

      appendAudit(store, {
        schoolId: live.schoolId,
        actorUserId: live.id,
        actorRole: 'teacher',
        action: 'skill_review.saved',
        resourceType: 'skill_review',
        resourceId: review.id,
        metadataJson: { learnerId: review.learnerId, skillId: review.skillId, status: review.status, revision: review.revision },
      });

      writeStore(store);
      return review;
    },

    async getOfflinePack(actor, classId) {
      const store = readStore();
      const live = assertApprovedTeacher(store, actor);
      const cls = assertTeacherAssignedClass(store, live, classId);

      const now = new Date();
      const expiresAt = new Date(now.getTime() + 48 * 60 * 60 * 1000).toISOString();

      // Minimal offline pack: aliases + roll numbers + card mappings + sessions/questions + skills (no unnecessary sensitive data)
      const enrolments = store.enrolments
        .filter((e) => e.classId === cls.id && e.schoolId === live.schoolId && e.status === 'active')
        .map((e) => {
          const learner = store.learners.find((l) => l.id === e.learnerId);
          return {
            enrolmentId: e.id,
            learnerId: e.learnerId,
            localAlias: e.localAlias,
            rollNumber: e.rollNumber,
            displayName: learner?.fullName || e.localAlias,
          };
        });

      const sessions = store.sessions
        .filter((s) => s.classId === cls.id && s.schoolId === live.schoolId)
        .map((ses) => ({
          id: ses.id,
          title: ses.title,
          mode: ses.mode,
          skillId: ses.skillId,
          questions: store.questions.filter((q) => q.sessionId === ses.id),
          cardMappings: store.cardMappings.filter((cm) => cm.sessionId === ses.id && cm.active),
        }));

      return {
        packVersion: 1,
        generatedAt: now.toISOString(),
        expiresAt,
        teacherUserId: live.id,
        schoolId: live.schoolId,
        class: { id: cls.id, name: cls.name, grade: cls.grade, section: cls.section },
        enrolments,
        sessions,
        skills: store.skills,
      };
    },

    async processSyncBatch(actor, { deviceId = 'unknown-device', events = [] }) {
      const store = readStore();
      const live = assertApprovedTeacher(store, actor);
      const nowIso = new Date().toISOString();
      const acks = [];

      for (const ev of events || []) {
        const eventId = String(ev.eventId || '');
        if (!eventId) {
          acks.push({ eventId: null, status: 'rejected', reason: 'MISSING_EVENT_ID' });
          continue;
        }

        const alreadyProcessed = store.syncEvents.find((se) => se.eventId === eventId);
        if (alreadyProcessed) {
          acks.push({ eventId, status: 'duplicate', originalStatus: alreadyProcessed.status });
          continue;
        }

        const entityType = ev.entityType;
        const payload = ev.payload || {};
        const baseRevision = ev.baseRevision !== undefined && ev.baseRevision !== null ? Number(ev.baseRevision) : null;

        if (entityType === 'response') {
          const session = store.sessions.find((s) => s.id === payload.sessionId);
          const enrolment = store.enrolments.find((e) => e.id === payload.enrolmentId);
          if (
            !session ||
            !enrolment ||
            session.schoolId !== live.schoolId ||
            enrolment.classId !== session.classId ||
            !live.assignedClassIds.includes(session.classId)
          ) {
            store.syncEvents.push({
              id: makeId('sync'),
              eventId,
              schoolId: live.schoolId,
              actorUserId: live.id,
              deviceId,
              entityType,
              entityId: payload.questionId || null,
              baseRevision,
              payloadJson: payload,
              status: 'rejected',
              conflictJson: { reason: 'CLASS_NOT_ASSIGNED' },
              processedAt: nowIso,
            });
            acks.push({ eventId, status: 'rejected', reason: 'CLASS_NOT_ASSIGNED' });
            continue;
          }

          const existing = store.responses.find(
            (r) => r.questionId === payload.questionId && r.enrolmentId === payload.enrolmentId
          );

          if (existing && baseRevision !== null && baseRevision < existing.revision) {
            const conflictInfo = {
              serverRevision: existing.revision,
              clientBaseRevision: baseRevision,
              serverChoice: existing.choice,
              clientChoice: payload.choice,
            };
            store.syncEvents.push({
              id: makeId('sync'),
              eventId,
              schoolId: live.schoolId,
              actorUserId: live.id,
              deviceId,
              entityType,
              entityId: existing.id,
              baseRevision,
              payloadJson: payload,
              status: 'conflict',
              conflictJson: conflictInfo,
              processedAt: nowIso,
            });
            acks.push({ eventId, status: 'conflict', ...conflictInfo });
            continue;
          }

          const choice = payload.isMissing ? null : payload.choice ? String(payload.choice).toUpperCase() : null;
          const isMissing = Boolean(payload.isMissing || choice === null);
          const evidenceType = ['scan', 'manual', 'private', 'simulation'].includes(payload.evidenceType)
            ? payload.evidenceType
            : 'manual';

          let newRevision = 1;
          let targetId;
          if (existing) {
            existing.choice = choice;
            existing.isMissing = isMissing;
            existing.evidenceType = evidenceType;
            existing.revision += 1;
            existing.revisionsJson = [
              ...(existing.revisionsJson || []),
              { revision: existing.revision, choice, isMissing, evidenceType, by: live.id, at: nowIso, viaSync: true },
            ];
            existing.recordedBy = live.id;
            existing.updatedAt = nowIso;
            newRevision = existing.revision;
            targetId = existing.id;
          } else {
            const created = {
              id: makeId('resp'),
              eventId,
              schoolId: live.schoolId,
              sessionId: session.id,
              questionId: payload.questionId,
              enrolmentId: enrolment.id,
              choice,
              evidenceType,
              confidenceFlag: isMissing ? 'missing' : 'confirmed',
              isMissing,
              revision: 1,
              revisionsJson: [{ revision: 1, choice, isMissing, evidenceType, by: live.id, at: nowIso, viaSync: true }],
              recordedBy: live.id,
              updatedAt: nowIso,
            };
            store.responses.push(created);
            targetId = created.id;
          }

          store.syncEvents.push({
            id: makeId('sync'),
            eventId,
            schoolId: live.schoolId,
            actorUserId: live.id,
            deviceId,
            entityType,
            entityId: targetId,
            baseRevision,
            payloadJson: payload,
            status: 'applied',
            conflictJson: null,
            processedAt: nowIso,
          });
          acks.push({ eventId, status: 'applied', entityId: targetId, revision: newRevision });
        } else if (entityType === 'skill_review') {
          const enrolment = store.enrolments.find(
            (e) => e.id === payload.enrolmentId && e.schoolId === live.schoolId
          );
          if (!enrolment || !live.assignedClassIds.includes(enrolment.classId)) {
            store.syncEvents.push({
              id: makeId('sync'),
              eventId,
              schoolId: live.schoolId,
              actorUserId: live.id,
              deviceId,
              entityType,
              entityId: payload.enrolmentId || null,
              baseRevision,
              payloadJson: payload,
              status: 'rejected',
              conflictJson: { reason: 'CLASS_NOT_ASSIGNED' },
              processedAt: nowIso,
            });
            acks.push({ eventId, status: 'rejected', reason: 'CLASS_NOT_ASSIGNED' });
            continue;
          }

          const existing = store.skillReviews.find(
            (sr) => sr.enrolmentId === enrolment.id && sr.skillId === (payload.skillId || 'skill-frac-unlike')
          );
          if (existing && baseRevision !== null && baseRevision < existing.revision) {
            const conflictInfo = {
              serverRevision: existing.revision,
              clientBaseRevision: baseRevision,
              serverStatus: existing.status,
              clientStatus: payload.status,
            };
            store.syncEvents.push({
              id: makeId('sync'),
              eventId,
              schoolId: live.schoolId,
              actorUserId: live.id,
              deviceId,
              entityType,
              entityId: existing.id,
              baseRevision,
              payloadJson: payload,
              status: 'conflict',
              conflictJson: conflictInfo,
              processedAt: nowIso,
            });
            acks.push({ eventId, status: 'conflict', ...conflictInfo });
            continue;
          }

          let targetId;
          let rev = 1;
          if (existing) {
            existing.status = payload.status || existing.status;
            existing.evidenceEn = payload.evidenceEn ?? existing.evidenceEn;
            existing.nextStepEn = payload.nextStepEn ?? existing.nextStepEn;
            existing.nextCheckDate = payload.nextCheckDate ?? existing.nextCheckDate;
            existing.revision += 1;
            existing.verifiedBy = live.id;
            existing.updatedAt = nowIso;
            existing.revisionsJson.push({ revision: existing.revision, status: existing.status, at: nowIso, viaSync: true });
            targetId = existing.id;
            rev = existing.revision;
          } else {
            const created = {
              id: makeId('review'),
              schoolId: live.schoolId,
              learnerId: enrolment.learnerId,
              enrolmentId: enrolment.id,
              skillId: payload.skillId || 'skill-frac-unlike',
              sessionId: payload.sessionId || null,
              status: payload.status || 'practising',
              strengthEn: payload.strengthEn || '',
              strengthNe: payload.strengthNe || '',
              evidenceEn: payload.evidenceEn || '',
              evidenceNe: payload.evidenceNe || '',
              nextStepEn: payload.nextStepEn || '',
              nextStepNe: payload.nextStepNe || '',
              nextCheckDate: payload.nextCheckDate || null,
              verifiedBy: live.id,
              verifiedByName: live.fullName,
              revision: 1,
              revisionsJson: [{ revision: 1, status: payload.status || 'practising', at: nowIso, viaSync: true }],
              updatedAt: nowIso,
            };
            store.skillReviews.push(created);
            targetId = created.id;
          }

          store.syncEvents.push({
            id: makeId('sync'),
            eventId,
            schoolId: live.schoolId,
            actorUserId: live.id,
            deviceId,
            entityType,
            entityId: targetId,
            baseRevision,
            payloadJson: payload,
            status: 'applied',
            conflictJson: null,
            processedAt: nowIso,
          });
          acks.push({ eventId, status: 'applied', entityId: targetId, revision: rev });
        } else {
          acks.push({ eventId, status: 'rejected', reason: 'UNSUPPORTED_ENTITY' });
        }
      }

      writeStore(store);
      return { acks, syncedAt: nowIso };
    },

    async pullChanges(actor, { cursor = null, classId = null } = {}) {
      const store = readStore();
      const live = assertApprovedTeacher(store, actor);
      const targetClassIds = classId ? [assertTeacherAssignedClass(store, live, classId).id] : live.assignedClassIds;
      const sinceMs = cursor ? new Date(cursor).getTime() : 0;

      const sessionIds = new Set(
        store.sessions
          .filter((s) => s.schoolId === live.schoolId && targetClassIds.includes(s.classId))
          .map((s) => s.id)
      );
      const enrolmentIds = new Set(
        store.enrolments
          .filter((e) => e.schoolId === live.schoolId && targetClassIds.includes(e.classId))
          .map((e) => e.id)
      );

      const responses = store.responses.filter(
        (r) => sessionIds.has(r.sessionId) && new Date(r.updatedAt).getTime() > sinceMs
      );
      const skillReviews = store.skillReviews.filter(
        (sr) => enrolmentIds.has(sr.enrolmentId) && new Date(sr.updatedAt).getTime() > sinceMs
      );

      return {
        cursor: new Date().toISOString(),
        responses,
        skillReviews,
      };
    },

    // =========================================================================
    // Student Workspace (strictly own learnerId ONLY!)
    // =========================================================================

    async getStudentOverview(actor) {
      const store = readStore();
      const live = assertStudentSelf(store, actor);
      const learner = store.learners.find((l) => l.id === live.learnerId);
      if (!learner) {
        throw new RepositoryError('NOT_FOUND', 404, 'Student learner record not found.');
      }

      const enrolments = store.enrolments
        .filter((e) => e.learnerId === learner.id)
        .map((e) => {
          const school = store.schools.find((s) => s.id === e.schoolId);
          const cls = store.classes.find((c) => c.id === e.classId);
          return {
            id: e.id,
            schoolId: e.schoolId,
            schoolName: school?.name || null,
            classId: e.classId,
            className: cls?.name || null,
            academicYear: e.academicYear,
            rollNumber: e.rollNumber,
            status: e.status,
          };
        });

      const skillReviews = store.skillReviews
        .filter((sr) => sr.learnerId === learner.id)
        .map((sr) => {
          const skill = store.skills.find((sk) => sk.id === sr.skillId);
          return {
            ...sr,
            skillTitleEn: skill?.titleEn || sr.skillId,
            skillTitleNe: skill?.titleNe || skill?.titleEn || sr.skillId,
          };
        })
        .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());

      // Students ONLY see verified term results!
      const termResults = store.termResults
        .filter((tr) => tr.learnerId === learner.id && tr.verificationStatus === 'verified')
        .sort((a, b) => b.academicYear.localeCompare(a.academicYear));

      const correctionRequests = store.correctionRequests
        .filter((cr) => cr.learnerId === learner.id)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

      const activeCred = store.idCredentials.find(
        (c) => c.learnerId === learner.id && c.status === 'active'
      );

      return {
        learner: {
          id: learner.id,
          learnerRef: learner.learnerRef,
          fullName: learner.fullName,
          birthYear: learner.birthYear,
        },
        enrolments,
        activeCredential: activeCred
          ? {
              id: activeCred.id,
              tokenPreview: activeCred.tokenPreview,
              demoRawToken: activeCred.demoRawToken || null,
              issuedAt: activeCred.issuedAt,
            }
          : null,
        skillReviews,
        termResults,
        correctionRequests,
      };
    },

    async createCorrectionRequest(actor, data) {
      const store = readStore();
      const live = assertStudentSelf(store, actor);
      const description = String(data?.description || '').trim();
      const targetType = ['skill_review', 'term_result', 'profile', 'enrolment', 'other'].includes(data?.targetType)
        ? data.targetType
        : 'other';
      if (!description || description.length < 5) {
        throw new RepositoryError('VALIDATION_ERROR', 400, 'Please describe the correction needed (at least 5 characters).');
      }

      const nowIso = new Date().toISOString();
      const req = {
        id: makeId('corr'),
        schoolId: live.schoolId,
        learnerId: live.learnerId,
        requestedBy: live.id,
        targetType,
        targetId: data?.targetId ? String(data.targetId) : null,
        description,
        status: 'open',
        resolutionNote: null,
        resolvedBy: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      store.correctionRequests.push(req);

      appendAudit(store, {
        schoolId: live.schoolId,
        actorUserId: live.id,
        actorRole: 'student',
        action: 'correction_request.created',
        resourceType: 'correction_request',
        resourceId: req.id,
        metadataJson: { targetType },
      });

      writeStore(store);
      return req;
    },

    async listCorrectionRequests(actor) {
      const store = readStore();
      const live = resolveLiveActor(store, actor);
      if (live.status !== 'approved') {
        throw new RepositoryError('MEMBERSHIP_NOT_APPROVED', 403, 'Approved account required.');
      }

      if (live.role === 'student') {
        return store.correctionRequests.filter((cr) => cr.learnerId === live.learnerId);
      }
      if (live.role === 'school') {
        return store.correctionRequests
          .filter((cr) => cr.schoolId === live.schoolId)
          .map((cr) => {
            const learner = store.learners.find((l) => l.id === cr.learnerId);
            return { ...cr, learnerName: learner?.fullName || null, learnerRef: learner?.learnerRef || null };
          });
      }
      if (live.role === 'teacher') {
        const assignedLearnerIds = new Set(
          store.enrolments
            .filter((e) => e.schoolId === live.schoolId && live.assignedClassIds.includes(e.classId))
            .map((e) => e.learnerId)
        );
        return store.correctionRequests
          .filter((cr) => cr.schoolId === live.schoolId && assignedLearnerIds.has(cr.learnerId))
          .map((cr) => {
            const learner = store.learners.find((l) => l.id === cr.learnerId);
            return { ...cr, learnerName: learner?.fullName || null, learnerRef: learner?.learnerRef || null };
          });
      }
      return [];
    },

    async resolveCorrectionRequest(actor, requestId, data) {
      const store = readStore();
      const live = resolveLiveActor(store, actor);
      if (!['school', 'teacher'].includes(live.role) || live.status !== 'approved') {
        throw new RepositoryError('FORBIDDEN', 403, 'Only approved school staff or assigned teachers can resolve corrections.');
      }
      const req = store.correctionRequests.find((cr) => cr.id === requestId && cr.schoolId === live.schoolId);
      if (!req) {
        throw new RepositoryError('NOT_FOUND', 404, 'Correction request not found in your school.');
      }
      if (live.role === 'teacher') {
        const isAssigned = store.enrolments.some(
          (e) => e.learnerId === req.learnerId && e.schoolId === live.schoolId && live.assignedClassIds.includes(e.classId)
        );
        if (!isAssigned) {
          throw new RepositoryError('CLASS_NOT_ASSIGNED', 403, 'Learner is not in your assigned classes.');
        }
      }

      req.status = data?.status === 'rejected' ? 'rejected' : 'resolved';
      req.resolutionNote = String(data?.resolutionNote || '').trim();
      req.resolvedBy = live.id;
      req.updatedAt = new Date().toISOString();

      appendAudit(store, {
        schoolId: live.schoolId,
        actorUserId: live.id,
        actorRole: live.role,
        action: `correction_request.${req.status}`,
        resourceType: 'correction_request',
        resourceId: req.id,
      });

      writeStore(store);
      return req;
    },

    // =========================================================================
    // Passport QR Resolution & Scoped Cross-School Transfers
    // =========================================================================

    async resolvePassportToken(actorOrNull, rawToken) {
      const store = readStore();
      const tokenStr = String(rawToken || '').trim();
      if (!tokenStr) {
        return {
          resolution: 'public_lost_card',
          valid: false,
          revoked: false,
          message: 'No card reference provided. Return lost student cards to the school office.',
        };
      }

      const tokenHash = sha256Hex(tokenStr);
      const cred = store.idCredentials.find((c) => timingSafeHexEqual(c.tokenHash, tokenHash));
      if (!cred) {
        return {
          resolution: 'public_lost_card',
          valid: false,
          revoked: false,
          message:
            'If you found this learning card, please return it to the school office. No personal information is displayed publicly.',
        };
      }

      if (cred.status !== 'active') {
        return {
          resolution: 'revoked',
          valid: false,
          revoked: true,
          message: 'This QR card has been revoked and cannot be used. Please return the card to the school office.',
        };
      }

      // Public / anonymous scan => ZERO child PII!
      if (!actorOrNull || !(actorOrNull.id || actorOrNull.userId)) {
        return {
          resolution: 'public_lost_card',
          valid: true,
          revoked: false,
          message:
            'Protected Sikau Nepal Learning Card. No personal information is displayed publicly. Return lost cards to the school office, or sign in as an authorized user.',
        };
      }

      const live = buildAuthContextFromStore(store, actorOrNull.id || actorOrNull.userId);
      if (!live || live.status !== 'approved') {
        return {
          resolution: 'public_lost_card',
          valid: true,
          revoked: false,
          message: 'Sign in with an approved school, teacher, or student account to access authorized details.',
        };
      }

      const learner = store.learners.find((l) => l.id === cred.learnerId);
      const school = store.schools.find((s) => s.id === cred.schoolId);

      // 1. Authenticated student scanning own card ONLY
      if (live.role === 'student') {
        if (live.learnerId !== cred.learnerId) {
          return {
            resolution: 'public_lost_card',
            valid: true,
            revoked: false,
            message: 'You can only view your own learning passport.',
          };
        }
        return {
          resolution: 'student_self',
          valid: true,
          revoked: false,
          learner: { id: learner.id, learnerRef: learner.learnerRef, fullName: learner.fullName },
          schoolName: school?.name || null,
          skillReviews: store.skillReviews.filter((sr) => sr.learnerId === learner.id),
          termResults: store.termResults.filter((tr) => tr.learnerId === learner.id && tr.verificationStatus === 'verified'),
        };
      }

      // 2. Own school admin OR assigned teacher
      const isOwnSchoolAdmin = live.role === 'school' && live.schoolId === cred.schoolId;
      const isAssignedTeacher =
        live.role === 'teacher' &&
        live.schoolId === cred.schoolId &&
        store.enrolments.some(
          (e) =>
            e.learnerId === cred.learnerId &&
            e.schoolId === live.schoolId &&
            e.status === 'active' &&
            live.assignedClassIds.includes(e.classId)
        );

      if (isOwnSchoolAdmin || isAssignedTeacher) {
        const enrol = store.enrolments.find((e) => e.learnerId === learner.id && e.schoolId === cred.schoolId);
        const cls = store.classes.find((c) => c.id === enrol?.classId);
        return {
          resolution: 'authorized_staff',
          valid: true,
          revoked: false,
          learner: {
            id: learner.id,
            learnerRef: learner.learnerRef,
            fullName: learner.fullName,
            birthYear: learner.birthYear,
          },
          schoolId: school.id,
          schoolName: school.name,
          className: cls?.name || null,
          skillReviews: store.skillReviews.filter((sr) => sr.learnerId === learner.id && sr.schoolId === cred.schoolId),
          termResults: store.termResults.filter((tr) => tr.learnerId === learner.id && tr.schoolId === cred.schoolId),
        };
      }

      // 3. Another verified school admin => opaque transfer-requestable reference ONLY (ZERO private details!)
      if (live.role === 'school' && live.schoolId !== cred.schoolId) {
        return {
          resolution: 'transfer_requestable',
          valid: true,
          revoked: false,
          credentialId: cred.id,
          sourceSchoolName: school?.name || 'Source School',
          opaqueReference: cred.tokenPreview,
          message:
            'This card belongs to a learner at another verified school. Submit a scoped transfer request; no private details are shown prior to source school approval.',
        };
      }

      // Fail-closed default
      return {
        resolution: 'public_lost_card',
        valid: true,
        revoked: false,
        message: 'You do not have permission to view this learner card.',
      };
    },

    async createTransferRequest(actor, { rawToken, purpose, authorityNote, selectedFields }) {
      const store = readStore();
      const { live, school } = assertSchoolAdmin(store, actor);

      const tokenStr = String(rawToken || '').trim();
      if (!tokenStr || !purpose || !authorityNote) {
        throw new RepositoryError('VALIDATION_ERROR', 400, 'QR token, transfer purpose, and authority note are required.');
      }

      const tokenHash = sha256Hex(tokenStr);
      const cred = store.idCredentials.find((c) => timingSafeHexEqual(c.tokenHash, tokenHash));
      if (!cred) {
        throw new RepositoryError('NOT_FOUND', 404, 'Credential token not recognized.');
      }
      if (cred.status !== 'active') {
        throw new RepositoryError('CREDENTIAL_REVOKED', 410, 'This QR credential has been revoked.');
      }
      if (cred.schoolId === school.id) {
        throw new RepositoryError('VALIDATION_ERROR', 400, 'Learner is already enrolled at your school.');
      }

      const fields =
        Array.isArray(selectedFields) && selectedFields.length > 0
          ? selectedFields.filter((f) => ['learner_ref', 'full_name', 'birth_year', 'skill_reviews', 'term_results'].includes(f))
          : ['learner_ref', 'full_name', 'skill_reviews', 'term_results'];

      const transfer = {
        id: makeId('trf'),
        sourceSchoolId: cred.schoolId,
        destinationSchoolId: school.id,
        learnerId: cred.learnerId,
        credentialId: cred.id,
        requestedBy: live.id,
        purpose: String(purpose).trim(),
        authorityNote: String(authorityNote).trim(),
        selectedFields: fields,
        status: 'pending',
        grantTokenHash: null,
        grantExpiresAt: null,
        snapshotJson: null,
        approvedBy: null,
        approvedAt: null,
        redeemedBy: null,
        redeemedAt: null,
        createdAt: new Date().toISOString(),
      };
      store.transferRequests.push(transfer);

      appendAudit(store, {
        schoolId: school.id,
        actorUserId: live.id,
        actorRole: 'school',
        action: 'transfer.requested',
        resourceType: 'transfer_request',
        resourceId: transfer.id,
        metadataJson: { sourceSchoolId: cred.schoolId, purpose: transfer.purpose },
      });

      writeStore(store);

      const sourceSchool = store.schools.find((s) => s.id === cred.schoolId);
      // NEVER return private learner details to receiving school before approval!
      return {
        id: transfer.id,
        status: transfer.status,
        sourceSchoolId: transfer.sourceSchoolId,
        sourceSchoolName: sourceSchool?.name || null,
        destinationSchoolId: transfer.destinationSchoolId,
        selectedFields: transfer.selectedFields,
        createdAt: transfer.createdAt,
      };
    },

    async listTransfers(actor) {
      const store = readStore();
      const { school } = assertSchoolAdmin(store, actor);

      const outgoing = store.transferRequests
        .filter((t) => t.sourceSchoolId === school.id)
        .map((t) => {
          const dest = store.schools.find((s) => s.id === t.destinationSchoolId);
          const learner = store.learners.find((l) => l.id === t.learnerId);
          return {
            id: t.id,
            direction: 'outgoing',
            status: t.status,
            sourceSchoolId: t.sourceSchoolId,
            destinationSchoolId: t.destinationSchoolId,
            destinationSchoolName: dest?.name || null,
            learnerId: t.learnerId,
            learnerRef: learner?.learnerRef || null,
            learnerName: learner?.fullName || null,
            purpose: t.purpose,
            authorityNote: t.authorityNote,
            selectedFields: t.selectedFields,
            grantExpiresAt: t.grantExpiresAt,
            approvedAt: t.approvedAt,
            redeemedAt: t.redeemedAt,
            createdAt: t.createdAt,
          };
        })
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

      // Incoming requests NEVER expose learner name/PII while pending/denied/revoked/expired!
      const incoming = store.transferRequests
        .filter((t) => t.destinationSchoolId === school.id)
        .map((t) => {
          const src = store.schools.find((s) => s.id === t.sourceSchoolId);
          const cred = store.idCredentials.find((c) => c.id === t.credentialId);
          const isRedeemed = t.status === 'redeemed';
          const learner = isRedeemed ? store.learners.find((l) => l.id === t.learnerId) : null;
          return {
            id: t.id,
            direction: 'incoming',
            status: t.status,
            sourceSchoolId: t.sourceSchoolId,
            sourceSchoolName: src?.name || null,
            destinationSchoolId: t.destinationSchoolId,
            opaqueReference: cred?.tokenPreview || 'SKN-QR-...',
            learnerRef: isRedeemed ? learner?.learnerRef || null : null,
            learnerName: isRedeemed ? learner?.fullName || null : null,
            purpose: t.purpose,
            authorityNote: t.authorityNote,
            selectedFields: t.selectedFields,
            grantExpiresAt: t.grantExpiresAt,
            approvedAt: t.approvedAt,
            redeemedAt: t.redeemedAt,
            createdAt: t.createdAt,
          };
        })
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

      return { incoming, outgoing };
    },

    async reviewTransferRequest(actor, transferId, { action, selectedFields, expiryHours = 72, expiresAt = null }) {
      const store = readStore();
      const { live, school } = assertSchoolAdmin(store, actor);
      const tr = store.transferRequests.find((t) => t.id === transferId);
      if (!tr) {
        throw new RepositoryError('NOT_FOUND', 404, 'Transfer request not found.');
      }
      if (tr.sourceSchoolId !== school.id) {
        throw new RepositoryError('FORBIDDEN', 403, 'Only the source school can review this transfer request.');
      }

      const now = new Date();
      const nowIso = now.toISOString();

      if (action === 'deny') {
        if (tr.status !== 'pending') {
          throw new RepositoryError('CONFLICT', 409, `Cannot deny transfer in status ${tr.status}.`);
        }
        tr.status = 'denied';
        tr.approvedBy = live.id;
        tr.approvedAt = nowIso;
        tr.grantTokenHash = null;
        appendAudit(store, {
          schoolId: school.id,
          actorUserId: live.id,
          actorRole: 'school',
          action: 'transfer.denied',
          resourceType: 'transfer_request',
          resourceId: tr.id,
        });
        writeStore(store);
        return { transfer: tr, grantToken: null };
      }

      if (action === 'revoke') {
        if (!['pending', 'approved'].includes(tr.status)) {
          throw new RepositoryError('CONFLICT', 409, `Cannot revoke transfer in status ${tr.status}.`);
        }
        tr.status = 'revoked';
        tr.grantTokenHash = null;
        appendAudit(store, {
          schoolId: school.id,
          actorUserId: live.id,
          actorRole: 'school',
          action: 'transfer.revoked',
          resourceType: 'transfer_request',
          resourceId: tr.id,
        });
        writeStore(store);
        return { transfer: tr, grantToken: null };
      }

      if (action !== 'approve') {
        throw new RepositoryError('VALIDATION_ERROR', 400, 'Action must be approve, deny, or revoke.');
      }
      if (tr.status !== 'pending') {
        throw new RepositoryError('CONFLICT', 409, `Transfer is not pending (current status: ${tr.status}).`);
      }

      const learner = store.learners.find((l) => l.id === tr.learnerId);
      const reviews = store.skillReviews.filter((sr) => sr.learnerId === tr.learnerId && sr.schoolId === school.id);
      const results = store.termResults.filter((r) => r.learnerId === tr.learnerId && r.schoolId === school.id);

      const finalFields =
        Array.isArray(selectedFields) && selectedFields.length > 0 ? selectedFields : tr.selectedFields;

      const snapshot = buildScopedTransferSnapshot({
        learner,
        sourceSchool: school,
        skillReviews: reviews,
        termResults: results,
        selectedFields: finalFields,
      });

      const grantToken = generateOpaqueToken('SKN-GRANT');
      const grantExpiresAt = expiresAt
        ? new Date(expiresAt).toISOString()
        : new Date(now.getTime() + Number(expiryHours) * 3600 * 1000).toISOString();

      tr.status = 'approved';
      tr.selectedFields = finalFields;
      tr.grantTokenHash = sha256Hex(grantToken);
      tr.grantExpiresAt = grantExpiresAt;
      tr.snapshotJson = snapshot;
      tr.approvedBy = live.id;
      tr.approvedAt = nowIso;

      appendAudit(store, {
        schoolId: school.id,
        actorUserId: live.id,
        actorRole: 'school',
        action: 'transfer.approved',
        resourceType: 'transfer_request',
        resourceId: tr.id,
        metadataJson: { destinationSchoolId: tr.destinationSchoolId, selectedFields: finalFields, grantExpiresAt },
      });

      writeStore(store);
      return {
        transfer: {
          id: tr.id,
          status: tr.status,
          selectedFields: tr.selectedFields,
          grantExpiresAt: tr.grantExpiresAt,
          snapshotPreview: snapshot,
        },
        grantToken,
      };
    },

    async redeemTransferGrant(actor, { transferId, grantToken, targetClassId }) {
      const store = readStore();
      const { live, school } = assertSchoolAdmin(store, actor);
      const tr = store.transferRequests.find((t) => t.id === transferId);
      if (!tr) {
        throw new RepositoryError('NOT_FOUND', 404, 'Transfer request not found.');
      }
      if (tr.destinationSchoolId !== school.id) {
        throw new RepositoryError('TRANSFER_RECIPIENT_MISMATCH', 403, 'This transfer grant is bound to a different receiving school.');
      }
      if (tr.status === 'redeemed') {
        throw new RepositoryError('TRANSFER_ALREADY_REDEEMED', 409, 'This one-time transfer grant has already been redeemed.');
      }
      if (tr.status === 'revoked') {
        throw new RepositoryError('TRANSFER_REVOKED', 410, 'This transfer grant was revoked by the source school.');
      }
      if (tr.status === 'denied') {
        throw new RepositoryError('TRANSFER_DENIED', 403, 'This transfer request was denied by the source school.');
      }
      if (tr.status !== 'approved') {
        throw new RepositoryError('TRANSFER_NOT_APPROVED', 400, `Transfer is not approved (status: ${tr.status}).`);
      }

      if (!tr.grantExpiresAt || new Date(tr.grantExpiresAt).getTime() <= Date.now()) {
        tr.status = 'expired';
        tr.grantTokenHash = null;
        writeStore(store);
        throw new RepositoryError('TRANSFER_EXPIRED', 410, 'This transfer grant has expired.');
      }

      if (!grantToken || !timingSafeHexEqual(sha256Hex(String(grantToken).trim()), tr.grantTokenHash)) {
        throw new RepositoryError('INVALID_GRANT_TOKEN', 403, 'Invalid transfer grant token.');
      }

      const targetClass =
        (targetClassId && store.classes.find((c) => c.id === targetClassId && c.schoolId === school.id && !c.archivedAt)) ||
        store.classes.find((c) => c.schoolId === school.id && !c.archivedAt);
      if (!targetClass) {
        throw new RepositoryError('NOT_FOUND', 404, 'Target class not found in destination school.');
      }

      const nowIso = new Date().toISOString();
      const classCount = store.enrolments.filter((e) => e.classId === targetClass.id).length + 1;

      // Link to EXISTING persistent learner_id (no duplicate learner created!)
      const enrolment = {
        id: makeId('enrol'),
        schoolId: school.id,
        classId: targetClass.id,
        learnerId: tr.learnerId,
        academicYear: targetClass.academicYear || '2082',
        localAlias: `H${String(classCount).padStart(2, '0')}`,
        rollNumber: String(classCount).padStart(2, '0'),
        status: 'active',
        createdAt: nowIso,
      };
      store.enrolments.push(enrolment);

      const snapshot = tr.snapshotJson || {};
      const copiedReviews = [];
      for (const rev of snapshot.skillReviews || []) {
        const nextReview = {
          id: makeId('review'),
          schoolId: school.id,
          learnerId: tr.learnerId,
          enrolmentId: enrolment.id,
          skillId: rev.skillId,
          sessionId: null,
          status: rev.status || 'practising',
          strengthEn: rev.strengthEn || '',
          strengthNe: rev.strengthNe || '',
          evidenceEn: `[Transferred from ${rev.provenanceSchoolName || snapshot.sourceSchoolName}] ${rev.evidenceEn || ''}`.trim(),
          evidenceNe: rev.evidenceNe || '',
          nextStepEn: rev.nextStepEn || '',
          nextStepNe: rev.nextStepNe || '',
          nextCheckDate: rev.nextCheckDate || null,
          verifiedBy: live.id,
          verifiedByName: `${live.fullName} (via transfer from ${snapshot.sourceSchoolName})`,
          revision: 1,
          revisionsJson: [
            {
              revision: 1,
              source: 'transfer_redemption',
              transferId: tr.id,
              provenanceSchool: snapshot.sourceSchoolName,
              at: nowIso,
            },
          ],
          updatedAt: nowIso,
        };
        store.skillReviews.push(nextReview);
        copiedReviews.push(nextReview);
      }

      const copiedResults = [];
      for (const res of snapshot.termResults || []) {
        const nextRes = {
          id: makeId('tr'),
          schoolId: school.id,
          learnerId: tr.learnerId,
          enrolmentId: enrolment.id,
          academicYear: res.academicYear,
          termName: `${res.termName} (${snapshot.sourceSchoolName})`,
          subjectName: res.subjectName,
          marksObtained: res.marksObtained,
          maxMarks: res.maxMarks,
          sourceType: res.sourceType || 'school_term',
          examSymbolNo: null,
          verificationStatus: 'verified',
          verifiedBy: live.id,
          createdAt: nowIso,
        };
        store.termResults.push(nextRes);
        copiedResults.push(nextRes);
      }

      // Issue a local active credential for the destination school while keeping learner_ref intact
      const newLocalToken = generateOpaqueToken('SKN-QR');
      store.idCredentials.push({
        id: makeId('cred'),
        schoolId: school.id,
        learnerId: tr.learnerId,
        tokenHash: sha256Hex(newLocalToken),
        demoRawToken: newLocalToken,
        tokenPreview: makeTokenPreview(newLocalToken),
        status: 'active',
        issuedAt: nowIso,
        revokedAt: null,
        reissuedFromId: tr.credentialId,
      });

      tr.status = 'redeemed';
      tr.redeemedBy = live.id;
      tr.redeemedAt = nowIso;
      tr.grantTokenHash = null; // One-time grant invalidated immediately

      appendAudit(store, {
        schoolId: school.id,
        actorUserId: live.id,
        actorRole: 'school',
        action: 'transfer.redeemed',
        resourceType: 'transfer_request',
        resourceId: tr.id,
        metadataJson: {
          learnerId: tr.learnerId,
          enrolmentId: enrolment.id,
          copiedReviews: copiedReviews.length,
          copiedResults: copiedResults.length,
        },
      });

      writeStore(store);
      return {
        transferId: tr.id,
        status: 'redeemed',
        enrolment: hydrateEnrolment(store, enrolment),
        copiedReviews,
        copiedResults,
      };
    },

    // =========================================================================
    // Demo Reset (STRICTLY Demo Mode Only)
    // =========================================================================

    async resetDemoData(resetOptions = {}) {
      if (!resetOptions.allowOutsideEnv && typeof process !== 'undefined' && process.env?.SIKAU_DEMO_MODE !== 'true' && process.env?.NEXT_PUBLIC_SIKAU_DEMO_MODE !== 'true') {
        throw new RepositoryError('DEMO_MODE_DISABLED', 403, 'Demo reset is only allowed when SIKAU_DEMO_MODE=true.');
      }
      const initial = resetStoreFn ? resetStoreFn() : createInitialDemoStore();
      if (!resetStoreFn) writeStore(initial);
      return {
        ok: true,
        seededAt: initial.meta.seededAt,
        storePath: storeLabel,
      };
    },
  };
}
