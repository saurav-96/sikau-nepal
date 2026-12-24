/**
 * Real Authenticated Supabase Row Level Security (RLS) Integration Test Suite
 *
 * Exercises live PostgreSQL RLS policies using NON-PRIVILEGED authenticated
 * `@supabase/supabase-js` clients (anon key + user JWT) against a real/local
 * Supabase instance when configured via environment variables:
 *   - SUPABASE_TEST_URL (or NEXT_PUBLIC_SUPABASE_URL)
 *   - SUPABASE_TEST_ANON_KEY (or NEXT_PUBLIC_SUPABASE_ANON_KEY)
 *   - SUPABASE_TEST_SERVICE_ROLE_KEY (or SUPABASE_SERVICE_ROLE_KEY)
 *
 * When those variables are absent (e.g., offline local machines without Docker/Supabase CLI),
 * this suite cleanly skips with an explicit unverified-checklist diagnostic.
 */

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_TEST_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const SUPABASE_ANON_KEY = process.env.SUPABASE_TEST_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
const SUPABASE_SERVICE_KEY =
  process.env.SUPABASE_TEST_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';

const HAS_LIVE_SUPABASE = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY && SUPABASE_SERVICE_KEY);

const UNVERIFIED_CHECKLIST = [
  '1. Cross-school isolation (School A teacher/admin cannot SELECT/UPDATE School B classes, enrolments, or learners)',
  '2. Unassigned-class isolation (Teacher A assigned to Grade 6-A cannot read Grade 7-B enrolments/sessions)',
  '3. Self-approval prevention (Pending teacher / student cannot UPDATE own memberships.status to approved)',
  '4. Student isolation (Student Asha cannot SELECT classmate Bikash learner/enrolment/reviews/results)',
  '5. Anonymous / public isolation (anon client gets 0 rows from learners, enrolments, responses, skill_reviews, term_results)',
  '6. Revoked-teacher lockout (Revoking membership immediately returns 0 rows on authenticated teacher client)',
  '7. Expired / revoked / recipient-mismatched transfer grants rejected by transactional SQL RPC',
];

if (!HAS_LIVE_SUPABASE) {
  describe('Supabase Live RLS Integration Suite (SKIPPED — No Live Supabase Configured)', () => {
    it('emits explicit unverified RLS checklist when Supabase env vars are absent', (t) => {
      console.warn(
        [
          '[supabase-rls.test.js] SKIPPED: Live Supabase test credentials not configured.',
          'Set SUPABASE_TEST_URL (or NEXT_PUBLIC_SUPABASE_URL), NEXT_PUBLIC_SUPABASE_ANON_KEY, and SUPABASE_SERVICE_ROLE_KEY to execute real PostgreSQL RLS verification.',
          'Unverified items in this environment:',
          ...UNVERIFIED_CHECKLIST.map((line) => `  - ${line}`),
        ].join('\n')
      );
      t.skip('Live Supabase credentials not configured; see unverified RLS checklist above.');
    });
  });
} else {
  describe('Supabase Live PostgreSQL Row Level Security (RLS) Verification', () => {
    const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const runTag = crypto.randomBytes(4).toString('hex');
    const createdUserIds = [];
    const createdSchoolIds = [];
    const createdLearnerIds = [];
    const ctx = {};

    async function createAuthUser(label, password = `RlsPass#${runTag}!`) {
      const email = `rls-${label}-${runTag}@example.test`;
      const { data, error } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
      });
      if (error) throw new Error(`Failed creating test user ${label}: ${error.message}`);
      createdUserIds.push(data.user.id);
      await admin.from('profiles').upsert({
        user_id: data.user.id,
        full_name: `RLS Test ${label}`,
        email,
        preferred_lang: 'en',
      });
      return { id: data.user.id, email, password };
    }

    async function signInAs(user) {
      const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
      const { error } = await client.auth.signInWithPassword({
        email: user.email,
        password: user.password,
      });
      if (error) throw new Error(`Failed signing in ${user.email}: ${error.message}`);
      return client;
    }

    before(async () => {
      // Seed 2 isolated schools, classes, learners, memberships, and assignments using service_role
      const { data: schoolA, error: eA } = await admin
        .from('schools')
        .insert({
          iemis_code: `RLS-A-${runTag}`,
          pan: `9001${runTag.slice(0, 5)}`,
          name: `RLS School A ${runTag}`,
          campus_name: 'Main',
          verified_status: 'verified',
        })
        .select()
        .single();
      if (eA) throw eA;
      createdSchoolIds.push(schoolA.id);

      const { data: schoolB, error: eB } = await admin
        .from('schools')
        .insert({
          iemis_code: `RLS-B-${runTag}`,
          pan: `9002${runTag.slice(0, 5)}`,
          name: `RLS School B ${runTag}`,
          campus_name: 'Main',
          verified_status: 'verified',
        })
        .select()
        .single();
      if (eB) throw eB;
      createdSchoolIds.push(schoolB.id);

      const { data: class6A } = await admin
        .from('classes')
        .insert({ school_id: schoolA.id, name: 'Grade 6-A', grade: '6', section: 'A', academic_year: '2082' })
        .select()
        .single();
      const { data: class7B } = await admin
        .from('classes')
        .insert({ school_id: schoolA.id, name: 'Grade 7-B', grade: '7', section: 'B', academic_year: '2082' })
        .select()
        .single();
      const { data: classB6A } = await admin
        .from('classes')
        .insert({ school_id: schoolB.id, name: 'Grade 6-A', grade: '6', section: 'A', academic_year: '2082' })
        .select()
        .single();

      const { data: subjA } = await admin
        .from('subjects')
        .insert({ school_id: schoolA.id, code: 'MATH', name_en: 'Mathematics', name_ne: 'गणित' })
        .select()
        .single();

      const teacherAUser = await createAuthUser('teacher-a');
      const pendingTeacherUser = await createAuthUser('pending-teacher');
      const revokedTeacherUser = await createAuthUser('revoked-teacher');
      const schoolBAdminUser = await createAuthUser('admin-b');
      const ashaUser = await createAuthUser('asha');
      const bikashUser = await createAuthUser('bikash');

      const { data: memTeacherA } = await admin
        .from('memberships')
        .insert({ user_id: teacherAUser.id, school_id: schoolA.id, role: 'teacher', status: 'approved' })
        .select()
        .single();
      const { data: memPending } = await admin
        .from('memberships')
        .insert({ user_id: pendingTeacherUser.id, school_id: schoolA.id, role: 'teacher', status: 'pending' })
        .select()
        .single();
      await admin
        .from('memberships')
        .insert({ user_id: revokedTeacherUser.id, school_id: schoolA.id, role: 'teacher', status: 'revoked' });
      await admin
        .from('memberships')
        .insert({ user_id: schoolBAdminUser.id, school_id: schoolB.id, role: 'school', status: 'approved' });
      await admin
        .from('memberships')
        .insert({ user_id: ashaUser.id, school_id: schoolA.id, role: 'student', status: 'approved' });
      await admin
        .from('memberships')
        .insert({ user_id: bikashUser.id, school_id: schoolA.id, role: 'student', status: 'approved' });

      // Assign Teacher A to Grade 6-A ONLY (NOT Grade 7-B)
      await admin.from('teacher_assignments').insert({
        school_id: schoolA.id,
        membership_id: memTeacherA.id,
        class_id: class6A.id,
        subject_id: subjA.id,
        active: true,
      });

      const { data: ashaLearner } = await admin
        .from('learners')
        .insert({
          learner_ref: `SKN-RLS-ASHA-${runTag}`,
          full_name: 'Asha RLS',
          birth_year: 2014,
          student_user_id: ashaUser.id,
        })
        .select()
        .single();
      const { data: bikashLearner } = await admin
        .from('learners')
        .insert({
          learner_ref: `SKN-RLS-BIKASH-${runTag}`,
          full_name: 'Bikash RLS',
          birth_year: 2014,
          student_user_id: bikashUser.id,
        })
        .select()
        .single();
      const { data: g7Learner } = await admin
        .from('learners')
        .insert({ learner_ref: `SKN-RLS-G7-${runTag}`, full_name: 'Grade 7 Pupil', birth_year: 2013 })
        .select()
        .single();
      const { data: bLearner } = await admin
        .from('learners')
        .insert({ learner_ref: `SKN-RLS-B-${runTag}`, full_name: 'School B Pupil', birth_year: 2014 })
        .select()
        .single();

      createdLearnerIds.push(ashaLearner.id, bikashLearner.id, g7Learner.id, bLearner.id);

      await admin.from('enrolments').insert([
        { school_id: schoolA.id, class_id: class6A.id, learner_id: ashaLearner.id, academic_year: '2082', local_alias: 'S07', roll_number: '07', status: 'active' },
        { school_id: schoolA.id, class_id: class6A.id, learner_id: bikashLearner.id, academic_year: '2082', local_alias: 'S01', roll_number: '01', status: 'active' },
        { school_id: schoolA.id, class_id: class7B.id, learner_id: g7Learner.id, academic_year: '2082', local_alias: '7B-01', roll_number: '01', status: 'active' },
        { school_id: schoolB.id, class_id: classB6A.id, learner_id: bLearner.id, academic_year: '2082', local_alias: 'H01', roll_number: '01', status: 'active' },
      ]);

      Object.assign(ctx, {
        schoolA,
        schoolB,
        class6A,
        class7B,
        classB6A,
        memPending,
        ashaLearner,
        bikashLearner,
        g7Learner,
        bLearner,
        teacherAClient: await signInAs(teacherAUser),
        pendingClient: await signInAs(pendingTeacherUser),
        revokedClient: await signInAs(revokedTeacherUser),
        schoolBAdminClient: await signInAs(schoolBAdminUser),
        ashaClient: await signInAs(ashaUser),
        anonClient: createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
          auth: { autoRefreshToken: false, persistSession: false },
        }),
      });
    });

    after(async () => {
      for (const lid of createdLearnerIds) {
        await admin.from('learners').delete().eq('id', lid);
      }
      for (const sid of createdSchoolIds) {
        await admin.from('schools').delete().eq('id', sid);
      }
      for (const uid of createdUserIds) {
        await admin.auth.admin.deleteUser(uid);
      }
    });

    it('denies anonymous access to all private student & school tables', async () => {
      for (const table of ['learners', 'enrolments', 'skill_reviews', 'term_results', 'responses']) {
        const { data } = await ctx.anonClient.from(table).select('*');
        assert.equal((data || []).length, 0, `Anonymous client must see 0 rows in ${table}`);
      }
    });

    it('scopes Teacher A strictly to assigned Grade 6-A (zero rows from Grade 7-B or School B)', async () => {
      const { data: enrols } = await ctx.teacherAClient.from('enrolments').select('class_id, school_id');
      assert.ok(enrols.length >= 2);
      assert.equal(enrols.every((e) => e.class_id === ctx.class6A.id && e.school_id === ctx.schoolA.id), true);

      const { data: g7 } = await ctx.teacherAClient.from('enrolments').select('*').eq('class_id', ctx.class7B.id);
      assert.equal(g7.length, 0);

      const { data: schoolBEnrols } = await ctx.teacherAClient.from('enrolments').select('*').eq('school_id', ctx.schoolB.id);
      assert.equal(schoolBEnrols.length, 0);
    });

    it('blocks pending teacher self-approval and blocks pending & revoked teachers from reading students', async () => {
      await ctx.pendingClient
        .from('memberships')
        .update({ status: 'approved' })
        .eq('id', ctx.memPending.id);

      const { data: verifyMem } = await admin.from('memberships').select('status').eq('id', ctx.memPending.id).single();
      assert.equal(verifyMem.status, 'pending', 'Pending teacher must NOT be able to self-approve');

      const { data: pendingLearners } = await ctx.pendingClient.from('learners').select('*');
      assert.equal((pendingLearners || []).length, 0);

      const { data: revokedLearners } = await ctx.revokedClient.from('learners').select('*');
      assert.equal((revokedLearners || []).length, 0);
    });

    it('isolates Student Asha from classmate Bikash and School B admin from School A Asha', async () => {
      const { data: ashaLearners } = await ctx.ashaClient.from('learners').select('id');
      assert.deepEqual(
        ashaLearners.map((l) => l.id),
        [ctx.ashaLearner.id]
      );

      const { data: bSeesAsha } = await ctx.schoolBAdminClient
        .from('learners')
        .select('id')
        .eq('id', ctx.ashaLearner.id);
      assert.equal((bSeesAsha || []).length, 0);
    });
  });
}
