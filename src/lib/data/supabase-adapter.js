import { createClient } from '@supabase/supabase-js';
import {
  generateOpaqueToken,
  makeTokenPreview,
  maskPan,
  sha256Hex,
} from './fixtures.js';
import {
  computeParetoFromRecords,
  computeSathiRecommendations,
  RepositoryError,
} from './repository.js';
import { summarizeUnderstandingCheck, UNDERSTANDING_LEGEND_V1 } from '../domain/understanding.js';

function mapDbError(error, fallbackMessage = 'Database operation failed.') {
  if (!error) return null;
  const msg = String(error.message || fallbackMessage);
  if (msg.includes('UNAUTHENTICATED')) return new RepositoryError('UNAUTHENTICATED', 401, msg);
  if (msg.includes('FORBIDDEN') || msg.includes('SCHOOL_MISMATCH') || msg.includes('CLASS_NOT_ASSIGNED')) {
    return new RepositoryError('FORBIDDEN', 403, msg);
  }
  if (msg.includes('TRANSFER_RECIPIENT_MISMATCH')) return new RepositoryError('TRANSFER_RECIPIENT_MISMATCH', 403, msg);
  if (msg.includes('TRANSFER_ALREADY_REDEEMED')) return new RepositoryError('TRANSFER_ALREADY_REDEEMED', 409, msg);
  if (msg.includes('TRANSFER_EXPIRED')) return new RepositoryError('TRANSFER_EXPIRED', 410, msg);
  if (msg.includes('TRANSFER_REVOKED')) return new RepositoryError('TRANSFER_REVOKED', 410, msg);
  if (msg.includes('INVITATION_EXPIRED')) return new RepositoryError('INVITATION_EXPIRED', 410, msg);
  if (msg.includes('INVITATION_ALREADY_REDEEMED')) return new RepositoryError('INVITATION_ALREADY_REDEEMED', 409, msg);
  if (msg.includes('NOT_FOUND')) return new RepositoryError('NOT_FOUND', 404, msg);
  if (error.code === '23505') return new RepositoryError('CONFLICT', 409, msg);
  if (error.code === '42501') return new RepositoryError('FORBIDDEN', 403, msg);
  return new RepositoryError('DATABASE_ERROR', 500, msg);
}

function createServiceClient(options = {}) {
  const url = options.url || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = options.serviceRoleKey || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new RepositoryError(
      'SUPABASE_NOT_CONFIGURED',
      503,
      'NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required for Supabase mode.'
    );
  }
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function assertActorRole(live, allowedRoles) {
  if (!live) throw new RepositoryError('UNAUTHENTICATED', 401, 'Authentication required.');
  if (live.status !== 'approved') {
    throw new RepositoryError('MEMBERSHIP_NOT_APPROVED', 403, 'Approved school membership required.');
  }
  if (!allowedRoles.includes(live.role)) {
    throw new RepositoryError('FORBIDDEN_PORTAL', 403, 'Not authorized for this portal.');
  }
}

export function createSupabaseAdapter(options = {}) {
  let cachedClient = null;
  function db() {
    if (!cachedClient) {
      cachedClient = createServiceClient(options);
    }
    return cachedClient;
  }

  async function loadLiveContext(userId) {
    if (!userId) return null;
    const supabase = db();
    const { data: profile } = await supabase
      .from('profiles')
      .select('user_id, full_name, email, preferred_lang')
      .eq('user_id', userId)
      .maybeSingle();

    const { data: memberships, error: memErr } = await supabase
      .from('memberships')
      .select('id, user_id, school_id, role, status, expires_at, schools(id, name, verified_status)')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (memErr) throw mapDbError(memErr);
    if (!memberships || memberships.length === 0) return null;

    const membership = memberships.find((m) => m.status === 'approved') || memberships[0];
    let assignedClassIds = [];
    if (membership.role === 'teacher' && membership.status === 'approved') {
      const { data: assignments } = await supabase
        .from('teacher_assignments')
        .select('class_id')
        .eq('membership_id', membership.id)
        .eq('school_id', membership.school_id)
        .eq('active', true);
      assignedClassIds = [...new Set((assignments || []).map((a) => a.class_id))];
    }

    let learner = null;
    if (membership.role === 'student') {
      const { data: lrn } = await supabase
        .from('learners')
        .select('id, learner_ref')
        .eq('student_user_id', userId)
        .maybeSingle();
      learner = lrn;
    }

    return {
      id: userId,
      userId,
      email: profile?.email || null,
      fullName: profile?.full_name || 'User',
      preferredLang: profile?.preferred_lang || 'en',
      role: membership.role,
      status: membership.status,
      membershipStatus: membership.status,
      membershipId: membership.id,
      schoolId: membership.school_id,
      schoolName: membership.schools?.name || null,
      schoolVerified: membership.schools?.verified_status === 'verified',
      assignedClassIds,
      learnerId: learner?.id || null,
      learnerRef: learner?.learner_ref || null,
      expiresAt: membership.expires_at || null,
    };
  }

  async function requireAdmin(actor) {
    const live = await loadLiveContext(actor?.userId || actor?.id);
    assertActorRole(live, ['school']);
    if (!live.schoolVerified) {
      throw new RepositoryError('SCHOOL_NOT_VERIFIED', 403, 'School is not verified.');
    }
    return live;
  }

  async function requireTeacher(actor, classId = null) {
    const live = await loadLiveContext(actor?.userId || actor?.id);
    assertActorRole(live, ['teacher']);
    if (classId && !live.assignedClassIds.includes(classId)) {
      throw new RepositoryError('CLASS_NOT_ASSIGNED', 403, 'You are not assigned to this class.');
    }
    return live;
  }

  async function requireStudent(actor) {
    const live = await loadLiveContext(actor?.userId || actor?.id);
    assertActorRole(live, ['student']);
    if (!live.learnerId) {
      throw new RepositoryError('FORBIDDEN', 403, 'Student account is not linked to a learner.');
    }
    return live;
  }

  async function writeAudit({ schoolId = null, actorUserId = null, actorRole = 'system', action, resourceType, resourceId = null, metadataJson = {} }) {
    await db().from('audit_events').insert({
      school_id: schoolId,
      actor_user_id: actorUserId,
      actor_role: actorRole,
      action,
      resource_type: resourceType,
      resource_id: resourceId ? String(resourceId) : null,
      metadata_json: metadataJson,
    });
  }

  return {
    async authenticateDemoUser() {
      throw new RepositoryError('DEMO_MODE_DISABLED', 403, 'Demo password authentication is disabled in Supabase mode.');
    },

    async getUserAuthContext(userId) {
      return loadLiveContext(userId);
    },

    async lookupSchoolDirectory(query) {
      const q = String(query || '').trim();
      if (q.length < 2) return [];
      const supabase = db();
      const { data, error } = await supabase
        .from('school_directory')
        .select('id, iemis_code, pan, name, campus_name, ward, municipality, district, status')
        .eq('status', 'active')
        .or(`iemis_code.ilike.%${q}%,pan.ilike.%${q}%,name.ilike.%${q}%,municipality.ilike.%${q}%`)
        .limit(25);
      if (error) throw mapDbError(error);

      const dirIds = (data || []).map((d) => d.id);
      const { data: verifiedSchools } = dirIds.length
        ? await supabase
            .from('schools')
            .select('id, directory_id, verified_status')
            .in('directory_id', dirIds)
            .eq('verified_status', 'verified')
        : { data: [] };

      const verifiedByDir = new Map((verifiedSchools || []).map((s) => [s.directory_id, s.id]));

      return (data || []).map((d) => ({
        directoryId: d.id,
        schoolId: verifiedByDir.get(d.id) || null,
        name: d.name,
        campusName: d.campus_name,
        ward: d.ward,
        municipality: d.municipality,
        district: d.district,
        iemisCode: d.iemis_code,
        panMasked: maskPan(d.pan),
        alreadyVerified: verifiedByDir.has(d.id),
      }));
    },

    async submitSchoolClaim(payload) {
      const { directoryId, submittedCode, representativeName, representativeRole, verifiedContact } = payload || {};
      const { data, error } = await db().rpc('rpc_submit_school_claim', {
        p_directory_id: directoryId,
        p_submitted_code: submittedCode,
        p_representative_name: representativeName,
        p_representative_role: representativeRole,
        p_verified_contact: verifiedContact,
      });
      if (error) throw mapDbError(error);
      return {
        ...data,
        operatorInstructions:
          'Claim submitted for out-of-band verification. An operator must run `npm.cmd run approve:school` to activate this school.',
      };
    },

    async approveSchoolClaimByOperator({ claimId, adminEmail, adminName, adminPassword }) {
      const supabase = db();
      const { data: claim, error: claimErr } = await supabase
        .from('school_claims')
        .select('*, school_directory(*)')
        .eq('id', claimId)
        .maybeSingle();
      if (claimErr) throw mapDbError(claimErr);
      if (!claim) throw new RepositoryError('NOT_FOUND', 404, 'School claim not found.');
      if (claim.status !== 'pending') throw new RepositoryError('CONFLICT', 409, `Claim is already ${claim.status}.`);

      const dir = claim.school_directory;
      const { data: createdAuth, error: authErr } = await supabase.auth.admin.createUser({
        email: String(adminEmail).trim().toLowerCase(),
        password: String(adminPassword),
        email_confirm: true,
        user_metadata: { full_name: adminName || claim.representative_name },
      });
      if (authErr) throw mapDbError(authErr, 'Failed to create Supabase Auth admin user.');
      const userId = createdAuth.user.id;

      await supabase.from('profiles').upsert({
        user_id: userId,
        full_name: adminName || claim.representative_name,
        email: String(adminEmail).trim().toLowerCase(),
        preferred_lang: 'en',
      });

      const { data: school, error: schoolErr } = await supabase
        .from('schools')
        .upsert(
          {
            directory_id: dir.id,
            iemis_code: dir.iemis_code,
            pan: dir.pan,
            name: dir.name,
            campus_name: dir.campus_name,
            ward: dir.ward,
            municipality: dir.municipality,
            verified_status: 'verified',
          },
          { onConflict: 'iemis_code' }
        )
        .select()
        .single();
      if (schoolErr) throw mapDbError(schoolErr);

      await supabase.from('subjects').upsert(
        [
          { school_id: school.id, code: 'MATH', name_en: 'Mathematics', name_ne: 'गणित' },
          { school_id: school.id, code: 'SCI', name_en: 'Science', name_ne: 'विज्ञान' },
        ],
        { onConflict: 'school_id,code' }
      );

      await supabase.from('memberships').upsert(
        { user_id: userId, school_id: school.id, role: 'school', status: 'approved' },
        { onConflict: 'user_id,school_id,role' }
      );

      await supabase
        .from('school_claims')
        .update({ status: 'approved', school_id: school.id })
        .eq('id', claim.id);

      await writeAudit({
        schoolId: school.id,
        actorRole: 'operator',
        action: 'school_claim.approved',
        resourceType: 'school',
        resourceId: school.id,
        metadataJson: { claimId: claim.id, adminEmail },
      });

      return {
        claimId: claim.id,
        schoolId: school.id,
        schoolName: school.name,
        adminUserId: userId,
        adminEmail,
        status: 'approved',
      };
    },

    async registerTeacher({ directoryId, schoolId, fullName, email, password, requestedSubjects = [], requestedClasses = [] }) {
      const supabase = db();
      const schoolQuery = schoolId
        ? supabase.from('schools').select('*').eq('id', schoolId).eq('verified_status', 'verified').maybeSingle()
        : supabase.from('schools').select('*').eq('directory_id', directoryId).eq('verified_status', 'verified').maybeSingle();
      const { data: school, error: schoolErr } = await schoolQuery;
      if (schoolErr) throw mapDbError(schoolErr);
      if (!school) throw new RepositoryError('NOT_FOUND', 404, 'Verified school not found.');

      const { data: created, error: authErr } = await supabase.auth.admin.createUser({
        email: String(email).trim().toLowerCase(),
        password: String(password),
        email_confirm: true,
      });
      if (authErr) throw mapDbError(authErr);
      const userId = created.user.id;

      await supabase.from('profiles').insert({
        user_id: userId,
        full_name: String(fullName).trim(),
        email: String(email).trim().toLowerCase(),
      });

      await supabase.from('memberships').insert({
        user_id: userId,
        school_id: school.id,
        role: 'teacher',
        status: 'pending',
        requested_subjects: requestedSubjects,
        requested_classes: requestedClasses,
      });

      return loadLiveContext(userId);
    },

    async activateStudent({ invitationCode, email, password, fullName }) {
      const supabase = db();
      const tokenHash = sha256Hex(String(invitationCode || '').trim());
      const { data: inv, error: invErr } = await supabase
        .from('student_invitations')
        .select('*')
        .eq('token_hash', tokenHash)
        .maybeSingle();
      if (invErr) throw mapDbError(invErr);
      if (!inv) throw new RepositoryError('NOT_FOUND', 404, 'Invalid invitation code.');
      if (inv.redeemed_at) throw new RepositoryError('INVITATION_ALREADY_REDEEMED', 409, 'Invitation already redeemed.');
      if (new Date(inv.expires_at).getTime() <= Date.now()) {
        throw new RepositoryError('INVITATION_EXPIRED', 410, 'Invitation code has expired.');
      }

      const { data: created, error: authErr } = await supabase.auth.admin.createUser({
        email: String(email).trim().toLowerCase(),
        password: String(password),
        email_confirm: true,
      });
      if (authErr) throw mapDbError(authErr);
      const userId = created.user.id;

      const { data: learner } = await supabase.from('learners').select('full_name').eq('id', inv.learner_id).single();
      await supabase.from('profiles').insert({
        user_id: userId,
        full_name: fullName || learner?.full_name || 'Student',
        email: String(email).trim().toLowerCase(),
      });

      await supabase.from('learners').update({ student_user_id: userId }).eq('id', inv.learner_id);
      await supabase.from('memberships').upsert(
        { user_id: userId, school_id: inv.school_id, role: 'student', status: 'approved', approved_by: inv.created_by },
        { onConflict: 'user_id,school_id,role' }
      );
      await supabase
        .from('student_invitations')
        .update({ redeemed_at: new Date().toISOString(), redeemed_by: userId })
        .eq('id', inv.id);

      return loadLiveContext(userId);
    },

    async getSchoolOverview(actor) {
      const live = await requireAdmin(actor);
      const supabase = db();
      const [schoolRes, classesRes, enrolRes, memRes, corrRes, trfRes, subjRes, auditRes] = await Promise.all([
        supabase.from('schools').select('*').eq('id', live.schoolId).single(),
        supabase.from('classes').select('id', { count: 'exact', head: true }).eq('school_id', live.schoolId).is('archived_at', null),
        supabase.from('enrolments').select('id', { count: 'exact', head: true }).eq('school_id', live.schoolId).eq('status', 'active'),
        supabase.from('memberships').select('status').eq('school_id', live.schoolId).eq('role', 'teacher'),
        supabase.from('correction_requests').select('id', { count: 'exact', head: true }).eq('school_id', live.schoolId).eq('status', 'open'),
        supabase.from('transfer_requests').select('id', { count: 'exact', head: true }).or(`source_school_id.eq.${live.schoolId},destination_school_id.eq.${live.schoolId}`).eq('status', 'pending'),
        supabase.from('subjects').select('*').eq('school_id', live.schoolId),
        supabase.from('audit_events').select('*').eq('school_id', live.schoolId).order('created_at', { ascending: false }).limit(10),
      ]);

      const teachers = memRes.data || [];
      return {
        school: schoolRes.data,
        subjects: subjRes.data || [],
        counts: {
          classes: classesRes.count || 0,
          students: enrolRes.count || 0,
          activeTeachers: teachers.filter((t) => t.status === 'approved').length,
          pendingTeachers: teachers.filter((t) => t.status === 'pending').length,
          openCorrections: corrRes.count || 0,
          pendingTransfers: trfRes.count || 0,
        },
        recentAudit: auditRes.data || [],
      };
    },

    async listSchoolClasses(actor) {
      const live = await requireAdmin(actor);
      const { data, error } = await db()
        .from('classes')
        .select('*')
        .eq('school_id', live.schoolId)
        .order('created_at', { ascending: true });
      if (error) throw mapDbError(error);
      return (data || []).map((c) => ({
        id: c.id,
        schoolId: c.school_id,
        name: c.name,
        grade: c.grade,
        section: c.section,
        academicYear: c.academic_year,
        archivedAt: c.archived_at,
        createdAt: c.created_at,
      }));
    },

    async createClass(actor, data) {
      const live = await requireAdmin(actor);
      const { data: cls, error } = await db()
        .from('classes')
        .insert({
          school_id: live.schoolId,
          name: String(data?.name || '').trim(),
          grade: String(data?.grade || '').trim(),
          section: String(data?.section || 'A').trim(),
          academic_year: String(data?.academicYear || '2082').trim(),
        })
        .select()
        .single();
      if (error) throw mapDbError(error);
      await writeAudit({ schoolId: live.schoolId, actorUserId: live.id, actorRole: 'school', action: 'class.created', resourceType: 'class', resourceId: cls.id });
      return cls;
    },

    async updateClass(actor, classId, data) {
      const live = await requireAdmin(actor);
      const { data: cls, error } = await db()
        .from('classes')
        .update({
          ...(data?.name !== undefined ? { name: data.name } : {}),
          ...(data?.grade !== undefined ? { grade: data.grade } : {}),
          ...(data?.section !== undefined ? { section: data.section } : {}),
          ...(data?.academicYear !== undefined ? { academic_year: data.academicYear } : {}),
        })
        .eq('id', classId)
        .eq('school_id', live.schoolId)
        .select()
        .single();
      if (error) throw mapDbError(error);
      return cls;
    },

    async archiveClass(actor, classId) {
      const live = await requireAdmin(actor);
      const { data: cls, error } = await db()
        .from('classes')
        .update({ archived_at: new Date().toISOString() })
        .eq('id', classId)
        .eq('school_id', live.schoolId)
        .select()
        .single();
      if (error) throw mapDbError(error);
      await db().from('teacher_assignments').update({ active: false }).eq('class_id', classId).eq('school_id', live.schoolId);
      return cls;
    },

    async listSchoolTeachers(actor) {
      const live = await requireAdmin(actor);
      const { data, error } = await db()
        .from('memberships')
        .select('id, user_id, status, requested_subjects, requested_classes, created_at, updated_at, profiles(full_name, email), teacher_assignments(id, class_id, subject_id, active)')
        .eq('school_id', live.schoolId)
        .eq('role', 'teacher');
      if (error) throw mapDbError(error);
      return (data || []).map((m) => ({
        membershipId: m.id,
        userId: m.user_id,
        fullName: m.profiles?.full_name || 'Teacher',
        email: m.profiles?.email || '',
        status: m.status,
        requestedSubjects: m.requested_subjects || [],
        requestedClasses: m.requested_classes || [],
        assignments: (m.teacher_assignments || []).filter((a) => a.active),
        createdAt: m.created_at,
        updatedAt: m.updated_at,
      }));
    },

    async reviewTeacherRequest(actor, membershipId, { action, classIds = [], subjectIds = [] }) {
      const live = await requireAdmin(actor);
      const supabase = db();
      const { data: mem, error: memErr } = await supabase
        .from('memberships')
        .select('*')
        .eq('id', membershipId)
        .eq('school_id', live.schoolId)
        .eq('role', 'teacher')
        .maybeSingle();
      if (memErr) throw mapDbError(memErr);
      if (!mem) throw new RepositoryError('NOT_FOUND', 404, 'Teacher membership not found in your school.');

      const statusMap = { approve: 'approved', reject: 'rejected', revoke: 'revoked', update_assignments: mem.status };
      const nextStatus = statusMap[action];
      if (!nextStatus) throw new RepositoryError('VALIDATION_ERROR', 400, 'Invalid teacher review action.');

      await supabase
        .from('memberships')
        .update({ status: nextStatus, approved_by: live.id })
        .eq('id', membershipId)
        .eq('school_id', live.schoolId);

      await supabase
        .from('teacher_assignments')
        .update({ active: false })
        .eq('membership_id', membershipId)
        .eq('school_id', live.schoolId);

      if (['approve', 'update_assignments'].includes(action) && classIds.length > 0) {
        let effectiveSubjects = subjectIds;
        if (!effectiveSubjects.length) {
          const { data: defaultSubj } = await supabase.from('subjects').select('id').eq('school_id', live.schoolId).limit(1);
          effectiveSubjects = (defaultSubj || []).map((s) => s.id);
        }
        for (const cid of classIds) {
          for (const sid of effectiveSubjects) {
            const { error: taErr } = await supabase.from('teacher_assignments').upsert(
              { school_id: live.schoolId, membership_id: membershipId, class_id: cid, subject_id: sid, active: true, assigned_by: live.id },
              { onConflict: 'school_id,membership_id,class_id,subject_id' }
            );
            if (taErr) throw mapDbError(taErr);
          }
        }
      }

      await writeAudit({ schoolId: live.schoolId, actorUserId: live.id, actorRole: 'school', action: `teacher.${action}`, resourceType: 'membership', resourceId: membershipId });
      return { membershipId, status: nextStatus, assignedClassIds: ['approve', 'update_assignments'].includes(action) ? classIds : [] };
    },

    async listSchoolStudents(actor) {
      const live = await requireAdmin(actor);
      const { data, error } = await db()
        .from('enrolments')
        .select('*, learners(id, learner_ref, full_name, birth_year, iemis_student_id, student_user_id), classes(name, grade, section)')
        .eq('school_id', live.schoolId)
        .order('created_at', { ascending: true });
      if (error) throw mapDbError(error);
      return (data || []).map((e) => ({
        id: e.id,
        schoolId: e.school_id,
        classId: e.class_id,
        className: e.classes?.name || null,
        learnerId: e.learner_id,
        learnerRef: e.learners?.learner_ref || null,
        fullName: e.learners?.full_name || null,
        birthYear: e.learners?.birth_year ?? null,
        hasStudentAccount: Boolean(e.learners?.student_user_id),
        localAlias: e.local_alias,
        rollNumber: e.roll_number,
        academicYear: e.academic_year,
        status: e.status,
      }));
    },

    async enrolStudent(actor, data) {
      const live = await requireAdmin(actor);
      const supabase = db();
      const learnerRef = `SKN-LRN-${String(Date.now()).slice(-6)}`;
      const { data: learner, error: lErr } = await supabase
        .from('learners')
        .insert({
          learner_ref: learnerRef,
          full_name: String(data?.fullName || '').trim(),
          birth_year: data?.birthYear ? Number(data.birthYear) : null,
          iemis_student_id: data?.iemisStudentId || null,
        })
        .select()
        .single();
      if (lErr) throw mapDbError(lErr);

      const { data: enrolment, error: eErr } = await supabase
        .from('enrolments')
        .insert({
          school_id: live.schoolId,
          class_id: data.classId,
          learner_id: learner.id,
          academic_year: data.academicYear || '2082',
          local_alias: data.localAlias || 'S01',
          roll_number: data.rollNumber || '01',
          status: 'active',
        })
        .select()
        .single();
      if (eErr) throw mapDbError(eErr);

      const rawToken = generateOpaqueToken('SKN-QR');
      await supabase.from('id_credentials').insert({
        school_id: live.schoolId,
        learner_id: learner.id,
        token_hash: sha256Hex(rawToken),
        token_preview: makeTokenPreview(rawToken),
        status: 'active',
      });

      return { ...enrolment, learnerRef, fullName: learner.full_name, initialQrToken: rawToken };
    },

    async updateStudent(actor, learnerId, data) {
      const live = await requireAdmin(actor);
      const supabase = db();
      const { data: enrol } = await supabase
        .from('enrolments')
        .select('id')
        .eq('learner_id', learnerId)
        .eq('school_id', live.schoolId)
        .maybeSingle();
      if (!enrol) throw new RepositoryError('NOT_FOUND', 404, 'Learner not enrolled in your school.');

      if (data?.fullName || data?.birthYear !== undefined) {
        await supabase
          .from('learners')
          .update({
            ...(data?.fullName ? { full_name: data.fullName } : {}),
            ...(data?.birthYear !== undefined ? { birth_year: data.birthYear } : {}),
          })
          .eq('id', learnerId);
      }
      if (data?.rollNumber || data?.localAlias || data?.classId) {
        await supabase
          .from('enrolments')
          .update({
            ...(data?.rollNumber ? { roll_number: data.rollNumber } : {}),
            ...(data?.localAlias ? { local_alias: data.localAlias } : {}),
            ...(data?.classId ? { class_id: data.classId } : {}),
          })
          .eq('id', enrol.id)
          .eq('school_id', live.schoolId);
      }
      return { learnerId, updated: true };
    },

    async archiveEnrolment(actor, enrolmentId) {
      const live = await requireAdmin(actor);
      const { data, error } = await db()
        .from('enrolments')
        .update({ status: 'archived' })
        .eq('id', enrolmentId)
        .eq('school_id', live.schoolId)
        .select()
        .single();
      if (error) throw mapDbError(error);
      return data;
    },

    async importStudentsCsv(actor, rows, { dryRun = true } = {}) {
      const live = await requireAdmin(actor);
      const classes = await this.listSchoolClasses(actor);
      const existing = await this.listSchoolStudents(actor);
      const validRows = [];
      const errors = [];
      const duplicates = [];

      (rows || []).forEach((row, idx) => {
        const fullName = String(row.fullName || row.full_name || '').trim();
        if (!fullName) {
          errors.push({ row: idx + 1, field: 'full_name', message: 'Full name is required.' });
          return;
        }
        const cls = classes.find((c) => c.id === row.classId || (c.grade === String(row.grade || '') && c.section === String(row.section || 'A'))) || classes[0];
        if (!cls) {
          errors.push({ row: idx + 1, field: 'class', message: 'No matching active class.' });
          return;
        }
        if (existing.some((e) => e.classId === cls.id && e.fullName?.toLowerCase() === fullName.toLowerCase())) {
          duplicates.push({ row: idx + 1, fullName, className: cls.name, reason: 'Duplicate learner in class.' });
          return;
        }
        validRows.push({ row: idx + 1, fullName, classId: cls.id, rollNumber: row.rollNumber || row.roll_number || null, birthYear: row.birthYear || row.birth_year || null });
      });

      if (dryRun) return { dryRun: true, validRows, errors, duplicates, importedCount: 0 };
      const imported = [];
      for (const r of validRows) {
        imported.push(await this.enrolStudent(actor, r));
      }
      return { dryRun: false, validRows, errors, duplicates, importedCount: imported.length, imported };
    },

    async issueStudentInvitation(actor, learnerId) {
      const live = await requireAdmin(actor);
      const supabase = db();
      const { data: enrol } = await supabase
        .from('enrolments')
        .select('id')
        .eq('learner_id', learnerId)
        .eq('school_id', live.schoolId)
        .eq('status', 'active')
        .maybeSingle();
      if (!enrol) throw new RepositoryError('NOT_FOUND', 404, 'Active enrolment not found.');

      const rawCode = generateOpaqueToken('SKN-INV');
      const expiresAt = new Date(Date.now() + 7 * 86400000).toISOString();
      const { data: inv, error } = await supabase
        .from('student_invitations')
        .insert({
          school_id: live.schoolId,
          learner_id: learnerId,
          enrolment_id: enrol.id,
          token_hash: sha256Hex(rawCode),
          expires_at: expiresAt,
          created_by: live.id,
        })
        .select()
        .single();
      if (error) throw mapDbError(error);
      return { invitationId: inv.id, invitationCode: rawCode, expiresAt, learnerId };
    },

    async listTermResults(actor, learnerId = null) {
      const live = await requireAdmin(actor);
      let q = db().from('term_results').select('*').eq('school_id', live.schoolId);
      if (learnerId) q = q.eq('learner_id', learnerId);
      const { data, error } = await q;
      if (error) throw mapDbError(error);
      return data || [];
    },

    async upsertTermResult(actor, data) {
      const live = await requireAdmin(actor);
      const supabase = db();
      const { data: enrol } = await supabase
        .from('enrolments')
        .select('id')
        .eq('learner_id', data.learnerId)
        .eq('school_id', live.schoolId)
        .maybeSingle();
      if (!enrol) throw new RepositoryError('SCHOOL_MISMATCH', 403, 'Learner not enrolled in your school.');

      const payload = {
        school_id: live.schoolId,
        learner_id: data.learnerId,
        enrolment_id: enrol.id,
        academic_year: String(data.academicYear),
        term_name: String(data.termName),
        subject_name: String(data.subjectName),
        marks_obtained: Number(data.marksObtained),
        max_marks: Number(data.maxMarks),
        source_type: data.sourceType || 'school_term',
        exam_symbol_no: data.examSymbolNo || null,
        verification_status: data.verificationStatus || 'verified',
        verified_by: live.id,
      };
      const query = data.id
        ? supabase.from('term_results').update(payload).eq('id', data.id).eq('school_id', live.schoolId).select().single()
        : supabase.from('term_results').insert(payload).select().single();
      const { data: row, error } = await query;
      if (error) throw mapDbError(error);
      return row;
    },

    async listCredentials(actor, learnerId = null) {
      const live = await requireAdmin(actor);
      let q = db().from('id_credentials').select('*').eq('school_id', live.schoolId);
      if (learnerId) q = q.eq('learner_id', learnerId);
      const { data, error } = await q;
      if (error) throw mapDbError(error);
      return data || [];
    },

    async reissueCredential(actor, learnerId) {
      const live = await requireAdmin(actor);
      const supabase = db();
      const rawToken = generateOpaqueToken('SKN-QR');
      const tokenHash = sha256Hex(rawToken);
      const tokenPreview = makeTokenPreview(rawToken);

      await supabase
        .from('id_credentials')
        .update({ status: 'revoked', revoked_at: new Date().toISOString() })
        .eq('learner_id', learnerId)
        .eq('school_id', live.schoolId)
        .eq('status', 'active');

      const { data: cred, error } = await supabase
        .from('id_credentials')
        .insert({
          school_id: live.schoolId,
          learner_id: learnerId,
          token_hash: tokenHash,
          token_preview: tokenPreview,
          status: 'active',
        })
        .select()
        .single();
      if (error) throw mapDbError(error);
      return { credential: cred, rawToken };
    },

    async getIntegrationSettings(actor) {
      const live = await requireAdmin(actor);
      const { data, error } = await db().from('schools').select('id, name, allowed_embed_origins').eq('id', live.schoolId).single();
      if (error) throw mapDbError(error);
      return {
        schoolId: data.id,
        schoolName: data.name,
        allowedEmbedOrigins: data.allowed_embed_origins || [],
        ssoStatus: 'pending_configuration',
        provisioningStatus: 'pending_configuration',
      };
    },

    async updateIntegrationSettings(actor, { allowedEmbedOrigins }) {
      const live = await requireAdmin(actor);
      const { data, error } = await db()
        .from('schools')
        .update({ allowed_embed_origins: allowedEmbedOrigins })
        .eq('id', live.schoolId)
        .select('id, allowed_embed_origins')
        .single();
      if (error) throw mapDbError(error);
      return { schoolId: data.id, allowedEmbedOrigins: data.allowed_embed_origins };
    },

    async listAuditEvents(actor, { limit = 50 } = {}) {
      const live = await requireAdmin(actor);
      const { data, error } = await db()
        .from('audit_events')
        .select('*')
        .eq('school_id', live.schoolId)
        .order('created_at', { ascending: false })
        .limit(limit);
      if (error) throw mapDbError(error);
      return data || [];
    },

    async listTeacherClasses(actor) {
      const live = await requireTeacher(actor);
      if (!live.assignedClassIds.length) return [];
      const { data, error } = await db()
        .from('classes')
        .select('*')
        .eq('school_id', live.schoolId)
        .in('id', live.assignedClassIds)
        .is('archived_at', null);
      if (error) throw mapDbError(error);
      return data || [];
    },

    async getClassWorkspace(actor, classId) {
      const live = await requireTeacher(actor, classId);
      const supabase = db();
      const [clsRes, enrolRes, sesRes, skillsRes] = await Promise.all([
        supabase.from('classes').select('*').eq('id', classId).eq('school_id', live.schoolId).single(),
        supabase.from('enrolments').select('*, learners(id, learner_ref, full_name)').eq('class_id', classId).eq('status', 'active'),
        supabase.from('sessions').select('*, questions(*), card_mappings(*), responses(*), confirmed_causes(*), peer_activities(*)').eq('class_id', classId),
        supabase.from('skills').select('*'),
      ]);
      if (clsRes.error) throw mapDbError(clsRes.error);
      const roster = (enrolRes.data || []).map((e) => ({
        id: e.id,
        learnerId: e.learner_id,
        learnerRef: e.learners?.learner_ref,
        fullName: e.learners?.full_name,
        localAlias: e.local_alias,
        rollNumber: e.roll_number,
        status: e.status,
      }));
      const rosterIds = roster.map((r) => r.id);
      const learnerIds = roster.map((r) => r.learnerId);
      const [revRes, trRes, corrRes] = await Promise.all([
        rosterIds.length ? supabase.from('skill_reviews').select('*').in('enrolment_id', rosterIds) : Promise.resolve({ data: [] }),
        learnerIds.length ? supabase.from('term_results').select('*').in('learner_id', learnerIds).eq('school_id', live.schoolId) : Promise.resolve({ data: [] }),
        learnerIds.length ? supabase.from('correction_requests').select('*').in('learner_id', learnerIds).eq('school_id', live.schoolId) : Promise.resolve({ data: [] }),
      ]);

      const enrichedSessions = (sesRes.data || []).map((ses) => {
        const sType = ses.session_type || 'quiz';
        const sQuestions = ses.questions || [];
        const sResponses = ses.responses || [];
        if (sType === 'understanding_check') {
          const primaryQ = sQuestions[0] || null;
          return {
            ...ses,
            sessionType: sType,
            roundNumber: ses.round_number || 1,
            parentSessionId: ses.parent_session_id || null,
            understandingSummary: summarizeUnderstandingCheck({
              totalRoster: roster.length,
              responses: primaryQ ? sResponses.filter((r) => r.question_id === primaryQ.id) : sResponses,
              paperTally: primaryQ?.paper_tally_json || null,
              legend: ses.response_legend_json || primaryQ?.response_legend_json || UNDERSTANDING_LEGEND_V1,
            }),
            pareto: null,
          };
        }
        return {
          ...ses,
          sessionType: sType,
          roundNumber: ses.round_number || 1,
          parentSessionId: ses.parent_session_id || null,
          pareto: null,
        };
      });

      return {
        school: { id: live.schoolId, name: live.schoolName },
        class: clsRes.data,
        roster,
        skills: skillsRes.data || [],
        sessions: enrichedSessions,
        skillReviews: revRes.data || [],
        termResults: trRes.data || [],
        correctionRequests: corrRes.data || [],
      };
    },

    async listSessions(actor, classId) {
      await requireTeacher(actor, classId);
      const { data, error } = await db().from('sessions').select('*').eq('class_id', classId);
      if (error) throw mapDbError(error);
      return data || [];
    },

    async createSession(actor, data) {
      const live = await requireTeacher(actor, data?.classId);
      const sessionType = data?.sessionType === 'understanding_check' ? 'understanding_check' : 'quiz';
      const legend = sessionType === 'understanding_check' ? data?.responseLegend || UNDERSTANDING_LEGEND_V1 : data?.responseLegend || null;
      const { data: session, error } = await db()
        .from('sessions')
        .insert({
          school_id: live.schoolId,
          class_id: data.classId,
          subject_id: data.subjectId || null,
          teacher_user_id: live.id,
          title: data.title || (sessionType === 'understanding_check' ? 'Understanding Check' : 'Live Session'),
          skill_id: data.skillId || null,
          mode: data.mode || 'live',
          session_type: sessionType,
          response_legend_json: legend,
          parent_session_id: data.parentSessionId || null,
          round_number: Number(data.roundNumber || 1),
          status: 'active',
        })
        .select()
        .single();
      if (error) throw mapDbError(error);

      if (sessionType === 'understanding_check') {
        const { data: q } = await db()
          .from('questions')
          .insert({
            school_id: live.schoolId,
            session_id: session.id,
            skill_id: data.skillId || null,
            question_type: 'understanding_check',
            prompt_en: data.topic ? `How is this lesson going? (${String(data.topic).trim()})` : 'How is this lesson going?',
            prompt_ne: data.topic ? `यो पाठ कस्तो लागिरहेको छ? (${String(data.topic).trim()})` : 'यो पाठ कस्तो लागिरहेको छ?',
            options_json: { A: 'I understand', B: 'Please slow down', C: 'Show another example', D: 'I need help' },
            response_legend_json: legend,
            answer_key: null,
            order_index: 1,
          })
          .select()
          .single();
        return { ...session, sessionType, questions: q ? [q] : [] };
      }
      return { ...session, sessionType };
    },

    async updateSession(actor, sessionId, data) {
      const live = await requireTeacher(actor);
      const { data: ses } = await db().from('sessions').select('class_id, school_id').eq('id', sessionId).single();
      if (!ses || ses.school_id !== live.schoolId || !live.assignedClassIds.includes(ses.class_id)) {
        throw new RepositoryError('CLASS_NOT_ASSIGNED', 403, 'Session class is not assigned to you.');
      }
      const patch = {};
      if (data?.title !== undefined) patch.title = String(data.title).trim();
      if (data?.status && ['draft', 'active', 'completed'].includes(data.status)) {
        patch.status = data.status;
        if (data.status === 'completed') patch.completed_at = new Date().toISOString();
      }
      if (data?.teacherAction !== undefined) patch.teacher_action_json = data.teacherAction;
      const { data: updated, error } = await db()
        .from('sessions')
        .update(patch)
        .eq('id', sessionId)
        .eq('school_id', live.schoolId)
        .select()
        .single();
      if (error) throw mapDbError(error);
      return updated;
    },

    async createQuestion(actor, sessionId, data) {
      const live = await requireTeacher(actor);
      const { data: ses } = await db().from('sessions').select('class_id, school_id').eq('id', sessionId).single();
      if (!ses || ses.school_id !== live.schoolId || !live.assignedClassIds.includes(ses.class_id)) {
        throw new RepositoryError('CLASS_NOT_ASSIGNED', 403, 'Session class is not assigned to you.');
      }
      const { data: q, error } = await db()
        .from('questions')
        .insert({
          school_id: live.schoolId,
          session_id: sessionId,
          skill_id: data.skillId || null,
          question_type: data.questionType || 'knowledge_check',
          prompt_en: data.promptEn,
          prompt_ne: data.promptNe || '',
          options_json: data.optionsJson || {},
          answer_key: data.questionType === 'confidence_poll' ? null : data.answerKey || null,
        })
        .select()
        .single();
      if (error) throw mapDbError(error);
      return q;
    },

    async recordResponses(actor, sessionId, questionId, entries) {
      const live = await requireTeacher(actor);
      const supabase = db();
      const { data: ses } = await supabase.from('sessions').select('class_id, school_id').eq('id', sessionId).single();
      if (!ses || ses.school_id !== live.schoolId || !live.assignedClassIds.includes(ses.class_id)) {
        throw new RepositoryError('CLASS_NOT_ASSIGNED', 403, 'Not assigned to this session class.');
      }
      if (entries && !Array.isArray(entries) && entries.paperTally) {
        const { error } = await supabase
          .from('questions')
          .update({ paper_tally_json: entries.paperTally })
          .eq('id', questionId)
          .eq('school_id', live.schoolId);
        if (error) throw mapDbError(error);
        return { mode: 'paper_tally', questionId, paperTally: entries.paperTally };
      }

      const list = Array.isArray(entries) ? entries : [entries];
      const saved = [];
      for (const item of list) {
        const { data: row, error } = await supabase
          .from('responses')
          .upsert(
            {
              event_id: item.eventId || generateOpaqueToken('EV'),
              school_id: live.schoolId,
              session_id: sessionId,
              question_id: questionId,
              enrolment_id: item.enrolmentId,
              choice: item.isMissing ? null : item.choice,
              evidence_type: item.evidenceType || 'manual',
              is_missing: Boolean(item.isMissing || !item.choice),
              recorded_by: live.id,
            },
            { onConflict: 'question_id,enrolment_id' }
          )
          .select()
          .single();
        if (error) throw mapDbError(error);
        saved.push(row);
      }
      return { saved };
    },

    async confirmCauses(actor, sessionId, questionId, causes) {
      const live = await requireTeacher(actor);
      const supabase = db();
      const { data: ses } = await supabase.from('sessions').select('class_id, school_id').eq('id', sessionId).single();
      if (!ses || ses.school_id !== live.schoolId || !live.assignedClassIds.includes(ses.class_id)) {
        throw new RepositoryError('CLASS_NOT_ASSIGNED', 403, 'Not assigned to this session class.');
      }
      const list = Array.isArray(causes) ? causes : [causes];
      for (const c of list) {
        const { error } = await supabase.from('confirmed_causes').upsert(
          {
            school_id: live.schoolId,
            session_id: sessionId,
            question_id: questionId,
            enrolment_id: c.enrolmentId,
            cause_code: c.causeCode,
            cause_label_en: c.causeLabelEn || c.causeCode,
            cause_label_ne: c.causeLabelNe || c.causeLabelEn || c.causeCode,
            notes: c.notes || '',
            confirmed_by: live.id,
          },
          { onConflict: 'question_id,enrolment_id' }
        );
        if (error) throw mapDbError(error);
      }
      const [qRes, respRes, causeRes, enrolRes] = await Promise.all([
        supabase.from('questions').select('answer_key').eq('id', questionId).single(),
        supabase.from('responses').select('*').eq('question_id', questionId),
        supabase.from('confirmed_causes').select('*').eq('question_id', questionId),
        supabase.from('enrolments').select('id', { count: 'exact', head: true }).eq('class_id', ses.class_id).eq('status', 'active'),
      ]);
      const pareto = computeParetoFromRecords({
        totalRoster: enrolRes.count || 0,
        responses: (respRes.data || []).map((r) => ({ enrolmentId: r.enrolment_id, choice: r.choice, isMissing: r.is_missing })),
        confirmedCauses: (causeRes.data || []).map((c) => ({ enrolmentId: c.enrolment_id, causeCode: c.cause_code, causeLabelEn: c.cause_label_en, causeLabelNe: c.cause_label_ne })),
        answerKey: qRes.data?.answer_key || null,
      });
      return { confirmedCauses: causeRes.data || [], pareto };
    },

    async getSathiRecommendations(actor, sessionId, skillId, opts = {}) {
      const live = await requireTeacher(actor);
      const supabase = db();
      const { data: ses } = await supabase.from('sessions').select('*').eq('id', sessionId).single();
      if (!ses || ses.school_id !== live.schoolId || !live.assignedClassIds.includes(ses.class_id)) {
        throw new RepositoryError('CLASS_NOT_ASSIGNED', 403, 'Not assigned to this session class.');
      }
      const [enrolRes, qRes, respRes, causeRes, actRes] = await Promise.all([
        supabase.from('enrolments').select('id, learner_id, local_alias, status, learners(full_name)').eq('class_id', ses.class_id).eq('status', 'active'),
        supabase.from('questions').select('*').eq('session_id', sessionId).order('order_index'),
        supabase.from('responses').select('*').eq('session_id', sessionId),
        supabase.from('confirmed_causes').select('*').eq('session_id', sessionId),
        supabase.from('peer_activities').select('*').eq('school_id', live.schoolId),
      ]);
      const targetQ = (qRes.data || []).find((q) => q.question_type === 'knowledge_check') || (qRes.data || [])[0];
      return computeSathiRecommendations({
        enrolments: (enrolRes.data || []).map((e) => ({ id: e.id, learnerId: e.learner_id, localAlias: e.local_alias, fullName: e.learners?.full_name || e.local_alias, status: e.status })),
        responses: (respRes.data || []).filter((r) => r.question_id === targetQ?.id).map((r) => ({ enrolmentId: r.enrolment_id, choice: r.choice, isMissing: r.is_missing, evidenceType: r.evidence_type })),
        confirmedCauses: (causeRes.data || []).filter((c) => c.question_id === targetQ?.id).map((c) => ({ enrolmentId: c.enrolment_id, causeCode: c.cause_code, causeLabelEn: c.cause_label_en })),
        existingActivities: (actRes.data || []).map((a) => ({ tutorEnrolmentId: a.tutor_enrolment_id, learnerEnrolmentId: a.learner_enrolment_id, status: a.status })),
        answerKey: targetQ?.answer_key || null,
        options: opts,
      });
    },

    async savePeerActivity(actor, data) {
      const live = await requireTeacher(actor);
      const { data: row, error } = await db()
        .from('peer_activities')
        .insert({
          school_id: live.schoolId,
          session_id: data.sessionId,
          skill_id: data.skillId,
          activity_type: data.activityType || 'pair',
          tutor_enrolment_id: data.tutorEnrolmentId || null,
          learner_enrolment_id: data.learnerEnrolmentId,
          explanation_reason: data.explanationReason || 'Teacher-selected activity.',
          status: data.status || 'suggested',
          teacher_edited: Boolean(data.teacherEdited),
        })
        .select()
        .single();
      if (error) throw mapDbError(error);
      return row;
    },

    async updatePeerActivity(actor, activityId, data) {
      const live = await requireTeacher(actor);
      const { data: row, error } = await db()
        .from('peer_activities')
        .update({
          ...(data.status ? { status: data.status } : {}),
          ...(data.retestAfterChoice ? { retest_after_choice: data.retestAfterChoice } : {}),
          ...(data.retestPassed !== undefined ? { retest_passed: data.retestPassed } : {}),
          ...(data.nextReviewDate ? { next_review_date: data.nextReviewDate } : {}),
        })
        .eq('id', activityId)
        .eq('school_id', live.schoolId)
        .select()
        .single();
      if (error) throw mapDbError(error);
      return row;
    },

    async saveSkillReview(actor, data) {
      const live = await requireTeacher(actor);
      const supabase = db();
      const { data: enrol } = await supabase
        .from('enrolments')
        .select('id, class_id, learner_id, school_id')
        .eq('id', data.enrolmentId)
        .eq('school_id', live.schoolId)
        .maybeSingle();
      if (!enrol || !live.assignedClassIds.includes(enrol.class_id)) {
        throw new RepositoryError('CLASS_NOT_ASSIGNED', 403, 'Enrolment is not in your assigned classes.');
      }
      if (data.learnerId && data.learnerId !== enrol.learner_id) {
        throw new RepositoryError('FORBIDDEN', 403, 'Cannot swap learner ID.');
      }
      const { data: row, error } = await supabase
        .from('skill_reviews')
        .insert({
          school_id: live.schoolId,
          learner_id: enrol.learner_id,
          enrolment_id: enrol.id,
          skill_id: data.skillId,
          session_id: data.sessionId || null,
          status: data.status || 'practising',
          strength_en: data.strengthEn || '',
          strength_ne: data.strengthNe || '',
          evidence_en: data.evidenceEn || '',
          evidence_ne: data.evidenceNe || '',
          next_step_en: data.nextStepEn || '',
          next_step_ne: data.nextStepNe || '',
          next_check_date: data.nextCheckDate || null,
          verified_by: live.id,
        })
        .select()
        .single();
      if (error) throw mapDbError(error);
      return row;
    },

    async getOfflinePack(actor, classId) {
      const ws = await this.getClassWorkspace(actor, classId);
      const now = new Date();
      return {
        packVersion: 1,
        generatedAt: now.toISOString(),
        expiresAt: new Date(now.getTime() + 48 * 3600 * 1000).toISOString(),
        class: ws.class,
        enrolments: ws.roster,
        sessions: ws.sessions,
        skills: ws.skills,
      };
    },

    async processSyncBatch(actor, { deviceId, events }) {
      await requireTeacher(actor);
      const { data, error } = await db().rpc('rpc_process_sync_batch', {
        p_device_id: deviceId || 'device',
        p_events: events || [],
      });
      if (error) throw mapDbError(error);
      return data;
    },

    async pullChanges(actor, { cursor = null, classId = null } = {}) {
      const live = await requireTeacher(actor, classId);
      const since = cursor || new Date(0).toISOString();
      const { data: reviews } = await db()
        .from('skill_reviews')
        .select('*')
        .eq('school_id', live.schoolId)
        .gt('updated_at', since);
      return { cursor: new Date().toISOString(), responses: [], skillReviews: reviews || [] };
    },

    async getStudentOverview(actor) {
      const live = await requireStudent(actor);
      const supabase = db();
      const [lrnRes, enrolRes, revRes, trRes, corrRes, credRes] = await Promise.all([
        supabase.from('learners').select('id, learner_ref, full_name, birth_year').eq('id', live.learnerId).single(),
        supabase.from('enrolments').select('id, school_id, class_id, academic_year, roll_number, status, schools(name), classes(name)').eq('learner_id', live.learnerId),
        supabase.from('skill_reviews').select('*').eq('learner_id', live.learnerId).order('updated_at', { ascending: false }),
        supabase.from('term_results').select('*').eq('learner_id', live.learnerId).eq('verification_status', 'verified'),
        supabase.from('correction_requests').select('*').eq('learner_id', live.learnerId).order('created_at', { ascending: false }),
        supabase.from('id_credentials').select('id, token_preview, issued_at').eq('learner_id', live.learnerId).eq('status', 'active').maybeSingle(),
      ]);
      return {
        learner: lrnRes.data,
        enrolments: enrolRes.data || [],
        activeCredential: credRes.data || null,
        skillReviews: revRes.data || [],
        termResults: trRes.data || [],
        correctionRequests: corrRes.data || [],
      };
    },

    async createCorrectionRequest(actor, data) {
      const live = await requireStudent(actor);
      const { data: row, error } = await db()
        .from('correction_requests')
        .insert({
          school_id: live.schoolId,
          learner_id: live.learnerId,
          requested_by: live.id,
          target_type: data.targetType || 'other',
          target_id: data.targetId || null,
          description: String(data.description || '').trim(),
          status: 'open',
        })
        .select()
        .single();
      if (error) throw mapDbError(error);
      return row;
    },

    async listCorrectionRequests(actor) {
      const live = await loadLiveContext(actor?.userId || actor?.id);
      if (!live || live.status !== 'approved') throw new RepositoryError('FORBIDDEN', 403, 'Approved account required.');
      let q = db().from('correction_requests').select('*');
      if (live.role === 'student') q = q.eq('learner_id', live.learnerId);
      else q = q.eq('school_id', live.schoolId);
      const { data, error } = await q;
      if (error) throw mapDbError(error);
      return data || [];
    },

    async resolveCorrectionRequest(actor, requestId, data) {
      const live = await loadLiveContext(actor?.userId || actor?.id);
      assertActorRole(live, ['school', 'teacher']);
      const { data: row, error } = await db()
        .from('correction_requests')
        .update({
          status: data?.status === 'rejected' ? 'rejected' : 'resolved',
          resolution_note: data?.resolutionNote || '',
          resolved_by: live.id,
        })
        .eq('id', requestId)
        .eq('school_id', live.schoolId)
        .select()
        .single();
      if (error) throw mapDbError(error);
      return row;
    },

    async resolvePassportToken(actorOrNull, rawToken) {
      const tokenHash = sha256Hex(String(rawToken || '').trim());
      const { data, error } = await db().rpc('rpc_resolve_passport_qr', { p_token_hash: tokenHash });
      if (error) throw mapDbError(error);
      return data;
    },

    async createTransferRequest(actor, { rawToken, purpose, authorityNote, selectedFields }) {
      await requireAdmin(actor);
      const { data, error } = await db().rpc('rpc_create_transfer_request', {
        p_token_hash: sha256Hex(String(rawToken || '').trim()),
        p_purpose: purpose,
        p_authority_note: authorityNote,
        p_selected_fields: selectedFields || ['learner_ref', 'full_name', 'skill_reviews', 'term_results'],
      });
      if (error) throw mapDbError(error);
      return data;
    },

    async listTransfers(actor) {
      const live = await requireAdmin(actor);
      const supabase = db();
      const [outRes, inRes] = await Promise.all([
        supabase.from('transfer_requests').select('*').eq('source_school_id', live.schoolId).order('created_at', { ascending: false }),
        supabase.from('transfer_requests').select('id, status, source_school_id, destination_school_id, purpose, authority_note, selected_fields, grant_expires_at, approved_at, redeemed_at, created_at').eq('destination_school_id', live.schoolId).order('created_at', { ascending: false }),
      ]);
      return { outgoing: outRes.data || [], incoming: inRes.data || [] };
    },

    async reviewTransferRequest(actor, transferId, { action, selectedFields, expiryHours = 72 }) {
      await requireAdmin(actor);
      const grantToken = action === 'approve' ? generateOpaqueToken('SKN-GRANT') : null;
      const { data, error } = await db().rpc('rpc_approve_transfer', {
        p_transfer_id: transferId,
        p_action: action,
        p_selected_fields: selectedFields || null,
        p_expiry_hours: expiryHours,
        p_grant_token_hash: grantToken ? sha256Hex(grantToken) : null,
      });
      if (error) throw mapDbError(error);
      return { transfer: data, grantToken };
    },

    async redeemTransferGrant(actor, { transferId, grantToken, targetClassId }) {
      await requireAdmin(actor);
      const { data, error } = await db().rpc('rpc_redeem_transfer', {
        p_transfer_id: transferId,
        p_grant_token_hash: sha256Hex(String(grantToken || '').trim()),
        p_target_class_id: targetClassId,
      });
      if (error) throw mapDbError(error);
      return data;
    },

    async resetDemoData() {
      throw new RepositoryError('DEMO_MODE_DISABLED', 403, 'Demo reset is strictly forbidden in Supabase mode.');
    },
  };
}
