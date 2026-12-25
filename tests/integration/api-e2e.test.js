import { describe, it, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  DEMO_PASSWORD,
  DEMO_TOKENS,
  getDemoRepository,
  RepositoryError,
} from '../../src/lib/data/index.js';

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sikau-e2e-'));
const storePath = path.join(tempDir, 'store.json');

describe('Sikau Nepal Repository & API Security Boundary E2E Suite', () => {
  let repo;

  beforeEach(async () => {
    repo = getDemoRepository({ storePath });
    await repo.resetDemoData({ allowOutsideEnv: true });
  });

  after(() => {
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  async function loginDemo(email, portalRole) {
    return repo.authenticateDemoUser(email, DEMO_PASSWORD, portalRole);
  }

  it('enforces Teacher A isolation: cannot read School B, unassigned Grade 7-B, self-approve, rewrite memberships, swap learner IDs, or alter verified term marks', async () => {
    const teacherA = await loginDemo('sita.teacher@sikau.demo', 'teacher');
    const teacherClasses = await repo.listTeacherClasses(teacherA);
    assert.deepEqual(
      teacherClasses.map((c) => c.id),
      ['class-a-6a'],
      'Teacher A must see ONLY assigned class Grade 6-A'
    );

    // Cannot read unassigned Grade 7-B at same school
    await assert.rejects(
      () => repo.getClassWorkspace(teacherA, 'class-a-7b'),
      (err) => err instanceof RepositoryError && err.status === 403 && err.code === 'CLASS_NOT_ASSIGNED'
    );

    // Cannot read School B class
    await assert.rejects(
      () => repo.getClassWorkspace(teacherA, 'class-b-6a'),
      (err) => err instanceof RepositoryError && err.status === 403 && err.code === 'SCHOOL_MISMATCH'
    );

    // Cannot self-approve or rewrite memberships via school admin endpoints
    await assert.rejects(
      () => repo.reviewTeacherRequest(teacherA, 'mem-pending-teacher', { action: 'approve', classIds: ['class-a-7b'] }),
      (err) => err instanceof RepositoryError && err.status === 403 && err.code === 'FORBIDDEN_PORTAL'
    );

    // Cannot alter verified term marks
    await assert.rejects(
      () =>
        repo.upsertTermResult(teacherA, {
          learnerId: 'learner-asha',
          academicYear: '2082',
          termName: 'First Term',
          subjectName: 'Mathematics',
          marksObtained: 99,
          maxMarks: 100,
          verificationStatus: 'verified',
        }),
      (err) => err instanceof RepositoryError && err.status === 403 && err.code === 'FORBIDDEN_PORTAL'
    );

    // Cannot swap learnerId onto another pupil's enrolment in saveSkillReview
    await assert.rejects(
      () =>
        repo.saveSkillReview(teacherA, {
          enrolmentId: 'enrol-a-s07', // Asha's enrolment
          learnerId: 'learner-bikash', // Attempted learner ID swap!
          skillId: 'skill-frac-unlike',
          status: 'demonstrated',
        }),
      (err) => err instanceof RepositoryError && err.status === 403
    );
  });

  it('blocks pending teacher and revoked teacher from reading any students or syncing', async () => {
    const pendingCtx = await repo.getUserAuthContext('user-pending-teacher');
    assert.equal(pendingCtx.status, 'pending');

    await assert.rejects(
      () => repo.listTeacherClasses(pendingCtx),
      (err) => err instanceof RepositoryError && err.status === 403 && err.code === 'TEACHER_NOT_APPROVED'
    );
    await assert.rejects(
      () => repo.getClassWorkspace(pendingCtx, 'class-a-6a'),
      (err) => err instanceof RepositoryError && err.status === 403
    );

    // Revoked teacher cannot even authenticate AND fails live authorization checks
    await assert.rejects(
      () => loginDemo('revoked.teacher@sikau.demo', 'teacher'),
      (err) => err instanceof RepositoryError && err.status === 403 && err.code === 'ACCOUNT_REVOKED'
    );

    const revokedCtx = await repo.getUserAuthContext('user-revoked-teacher');
    await assert.rejects(
      () => repo.listTeacherClasses(revokedCtx),
      (err) => err instanceof RepositoryError && err.status === 403 && err.code === 'TEACHER_NOT_APPROVED'
    );
    await assert.rejects(
      () => repo.processSyncBatch(revokedCtx, { deviceId: 'dev-1', events: [] }),
      (err) => err instanceof RepositoryError && err.status === 403 && err.code === 'TEACHER_NOT_APPROVED'
    );

    // Live revocation: approving/revoking Teacher A takes effect immediately on next request
    const schoolA = await loginDemo('admin.janata@sikau.demo', 'school');
    const teacherA = await loginDemo('sita.teacher@sikau.demo', 'teacher');
    await repo.reviewTeacherRequest(schoolA, 'mem-sita-teacher', { action: 'revoke' });
    await assert.rejects(
      () => repo.getClassWorkspace(teacherA, 'class-a-6a'),
      (err) => err instanceof RepositoryError && err.status === 403 && err.code === 'TEACHER_NOT_APPROVED'
    );
  });

  it('prevents School B admin from reading School A Asha before scoped transfer approval', async () => {
    const schoolB = await loginDemo('admin.himalaya@sikau.demo', 'school');

    const schoolBStudents = await repo.listSchoolStudents(schoolB);
    assert.equal(
      schoolBStudents.some((s) => s.learnerId === 'learner-asha' || /Asha/i.test(s.fullName)),
      false,
      'School B student list must NOT contain School A Asha before transfer'
    );

    // Scanning Asha's active QR as School B admin yields opaque transfer_requestable ONLY — ZERO child PII
    const qrScan = await repo.resolvePassportToken(schoolB, DEMO_TOKENS.ASHA_ACTIVE);
    assert.equal(qrScan.resolution, 'transfer_requestable');
    assert.equal(qrScan.learner, undefined);
    assert.equal(qrScan.skillReviews, undefined);
    assert.equal(qrScan.termResults, undefined);
    assert.equal(JSON.stringify(qrScan).includes('Asha'), false);
  });

  it('isolates Student Asha from classmate Bikash and keeps public/anonymous QR scans zero-PII', async () => {
    const asha = await loginDemo('asha.student@sikau.demo', 'student');

    const overview = await repo.getStudentOverview(asha);
    assert.equal(overview.learner.id, 'learner-asha');
    assert.equal(overview.learner.fullName, 'Asha Tamang');
    assert.equal(JSON.stringify(overview).includes('Bikash'), false, 'Student overview must contain zero classmate PII');

    // Asha scanning Bikash's QR card fails closed to generic lost-card response with zero PII
    const bikashScan = await repo.resolvePassportToken(asha, DEMO_TOKENS.BIKASH_ACTIVE);
    assert.equal(bikashScan.resolution, 'public_lost_card');
    assert.equal(bikashScan.learner, undefined);
    assert.equal(JSON.stringify(bikashScan).includes('Bikash'), false);

    // Public / anonymous scan of Asha's active QR returns ZERO child PII
    const anonScan = await repo.resolvePassportToken(null, DEMO_TOKENS.ASHA_ACTIVE);
    assert.equal(anonScan.resolution, 'public_lost_card');
    assert.equal(anonScan.learner, undefined);
    assert.equal(anonScan.schoolName, undefined);
    assert.equal(JSON.stringify(anonScan).includes('Asha'), false);
    assert.equal(JSON.stringify(anonScan).includes('Janata'), false);

    // Revoked QR returns revoked lost-card state with ZERO PII
    const revokedScan = await repo.resolvePassportToken(null, DEMO_TOKENS.ASHA_REVOKED);
    assert.equal(revokedScan.resolution, 'revoked');
    assert.equal(revokedScan.revoked, true);
    assert.equal(JSON.stringify(revokedScan).includes('Asha'), false);
  });

  it('reissues lost student QR card (revoking old QR immediately) while keeping persistent learner_ref intact', async () => {
    const schoolA = await loginDemo('admin.janata@sikau.demo', 'school');
    const reissued = await repo.reissueCredential(schoolA, 'learner-asha');

    assert.equal(reissued.credential.learnerRef, 'SKN-LRN-0007');
    assert.ok(reissued.rawToken);
    assert.notEqual(reissued.rawToken, DEMO_TOKENS.ASHA_ACTIVE);

    // Old token is now revoked
    const oldScan = await repo.resolvePassportToken(schoolA, DEMO_TOKENS.ASHA_ACTIVE);
    assert.equal(oldScan.resolution, 'revoked');
    assert.equal(oldScan.revoked, true);

    // New token resolves to Asha with same learnerRef
    const newScan = await repo.resolvePassportToken(schoolA, reissued.rawToken);
    assert.equal(newScan.resolution, 'authorized_staff');
    assert.equal(newScan.learner.learnerRef, 'SKN-LRN-0007');
    assert.equal(newScan.learner.fullName, 'Asha Tamang');
  });

  it('runs complete Asha workflow end-to-end: ClassPulse -> Pareto 80% -> Sikau Sathi -> Retest -> Practising review -> Scoped cross-school transfer -> School B sees reviewed next step', async () => {
    const teacherA = await loginDemo('sita.teacher@sikau.demo', 'teacher');
    const schoolA = await loginDemo('admin.janata@sikau.demo', 'school');
    const schoolB = await loginDemo('admin.himalaya@sikau.demo', 'school');

    // 1. Teacher A loads Grade 6-A workspace & verifies Asha's initial check Pareto (22 answered, 2 missing, 12 correct, 10 wrong, 5/3/2 -> 80%)
    const ws = await repo.getClassWorkspace(teacherA, 'class-a-6a');
    const reviewedSession = ws.sessions.find((s) => s.id === 'session-a-reviewed');
    assert.ok(reviewedSession);
    assert.equal(reviewedSession.pareto.totalRoster, 24);
    assert.equal(reviewedSession.pareto.answeredCount, 22);
    assert.equal(reviewedSession.pareto.missingCount, 2);
    assert.equal(reviewedSession.pareto.correctCount, 12);
    assert.equal(reviewedSession.pareto.wrongCount, 10);
    assert.equal(reviewedSession.pareto.topCauses.length, 2);
    assert.equal(reviewedSession.pareto.topCoveragePct, 80);

    // 2. Sikau Sathi peer pairing recommendations keep missing pupils separate & pair Asha
    const sathi = await repo.getSathiRecommendations(teacherA, 'session-a-reviewed', 'skill-frac-unlike');
    assert.equal(sathi.noPermanentLabels, true);
    assert.equal(sathi.checkInList.length, 2);
    assert.ok(sathi.suggestedPairs.length >= 1);

    const peerAct = await repo.savePeerActivity(teacherA, {
      sessionId: 'session-a-reviewed',
      skillId: 'skill-frac-unlike',
      activityType: 'pair',
      learnerEnrolmentId: 'enrol-a-s07',
      tutorEnrolmentId: 'enrol-a-s01',
      status: 'started',
    });
    assert.equal(peerAct.status, 'started');

    // 3. Independent equivalent retest: 1/2 + 1/6 = 4/6 (choice D)
    const retestResult = await repo.recordResponses(teacherA, 'session-a-reviewed', 'q-retest', [
      { enrolmentId: 'enrol-a-s07', choice: 'D', evidenceType: 'manual' },
    ]);
    assert.equal(retestResult.saved[0].choice, 'D');

    await repo.updatePeerActivity(teacherA, peerAct.id, {
      status: 'completed',
      retestBeforeChoice: 'A',
      retestAfterChoice: 'D',
      retestPassed: true,
    });

    // 4. Teacher saves dated Practising SkillReview (`1/2 + 1/8` next week)
    const savedReview = await repo.saveSkillReview(teacherA, {
      enrolmentId: 'enrol-a-s07',
      learnerId: 'learner-asha',
      skillId: 'skill-frac-unlike',
      sessionId: 'session-a-reviewed',
      status: 'practising',
      strengthEn: 'Folded paper strips accurately to match halves and sixths.',
      evidenceEn: 'Completed independent equivalent retest: 1/2 + 1/6 = 4/6.',
      nextStepEn: 'Check 1/2 + 1/8 next week independently.',
      nextCheckDate: '2027-01-01',
    });
    assert.equal(savedReview.status, 'practising');
    assert.match(savedReview.nextStepEn, /1\/2 \+ 1\/8/);
    assert.ok(savedReview.revision >= 2);

    // 5. School B requests transfer using Asha's opaque QR token (no PII exposed while pending)
    const transferReq = await repo.createTransferRequest(schoolB, {
      rawToken: DEMO_TOKENS.ASHA_ACTIVE,
      purpose: 'Student relocating to Pokhara with family',
      authorityNote: 'Guardian signed transfer form #2082-19',
      selectedFields: ['learner_ref', 'full_name', 'skill_reviews', 'term_results'],
    });
    assert.equal(transferReq.status, 'pending');
    assert.equal(JSON.stringify(transferReq).includes('Asha'), false);

    // 6. School A approves -> receives one-time expiring grant & scoped snapshot (zero peer histories)
    const approved = await repo.reviewTransferRequest(schoolA, transferReq.id, {
      action: 'approve',
      selectedFields: ['learner_ref', 'full_name', 'skill_reviews', 'term_results'],
      expiryHours: 48,
    });
    assert.equal(approved.transfer.status, 'approved');
    assert.ok(approved.grantToken);
    assert.equal(approved.transfer.snapshotPreview.peerActivities, undefined);

    // 7. School B redeems one-time grant -> creates local enrolment linked to existing learner_id & copies reviewed next step
    const redeemed = await repo.redeemTransferGrant(schoolB, {
      transferId: transferReq.id,
      grantToken: approved.grantToken,
      targetClassId: 'class-b-6a',
    });
    assert.equal(redeemed.status, 'redeemed');
    assert.equal(redeemed.enrolment.learnerId, 'learner-asha');
    assert.equal(redeemed.enrolment.learnerRef, 'SKN-LRN-0007');
    assert.ok(
      redeemed.copiedReviews.some((r) => /1\/2 \+ 1\/8/.test(r.nextStepEn) && r.status === 'practising'),
      'School B must receive Asha reviewed next step (1/2 + 1/8)'
    );

    // 8. Re-redeeming the same one-time grant fails closed
    await assert.rejects(
      () =>
        repo.redeemTransferGrant(schoolB, {
          transferId: transferReq.id,
          grantToken: approved.grantToken,
          targetClassId: 'class-b-6a',
        }),
      (err) => err instanceof RepositoryError && err.code === 'TRANSFER_ALREADY_REDEEMED'
    );
  });

  it('fails closed on expired, denied, revoked, and recipient-mismatched transfer grants', async () => {
    const schoolA = await loginDemo('admin.janata@sikau.demo', 'school');
    const schoolB = await loginDemo('admin.himalaya@sikau.demo', 'school');

    // Denied transfer
    const reqDeny = await repo.createTransferRequest(schoolB, {
      rawToken: DEMO_TOKENS.ASHA_ACTIVE,
      purpose: 'Test deny',
      authorityNote: 'Ref 1',
    });
    await repo.reviewTransferRequest(schoolA, reqDeny.id, { action: 'deny' });
    await assert.rejects(
      () => repo.redeemTransferGrant(schoolB, { transferId: reqDeny.id, grantToken: 'SKN-GRANT-FAKE', targetClassId: 'class-b-6a' }),
      (err) => err instanceof RepositoryError && err.code === 'TRANSFER_DENIED'
    );

    // Revoked transfer
    const reqRevoke = await repo.createTransferRequest(schoolB, {
      rawToken: DEMO_TOKENS.ASHA_ACTIVE,
      purpose: 'Test revoke',
      authorityNote: 'Ref 2',
    });
    const appRevoke = await repo.reviewTransferRequest(schoolA, reqRevoke.id, { action: 'approve', expiryHours: 24 });
    await repo.reviewTransferRequest(schoolA, reqRevoke.id, { action: 'revoke' });
    await assert.rejects(
      () => repo.redeemTransferGrant(schoolB, { transferId: reqRevoke.id, grantToken: appRevoke.grantToken, targetClassId: 'class-b-6a' }),
      (err) => err instanceof RepositoryError && err.code === 'TRANSFER_REVOKED'
    );

    // Expired transfer
    const reqExpired = await repo.createTransferRequest(schoolB, {
      rawToken: DEMO_TOKENS.ASHA_ACTIVE,
      purpose: 'Test expiry',
      authorityNote: 'Ref 3',
    });
    const appExpired = await repo.reviewTransferRequest(schoolA, reqExpired.id, {
      action: 'approve',
      expiresAt: new Date(Date.now() - 60000).toISOString(),
    });
    await assert.rejects(
      () => repo.redeemTransferGrant(schoolB, { transferId: reqExpired.id, grantToken: appExpired.grantToken, targetClassId: 'class-b-6a' }),
      (err) => err instanceof RepositoryError && err.code === 'TRANSFER_EXPIRED'
    );

    // Wrong recipient school attempting redemption
    const reqValid = await repo.createTransferRequest(schoolB, {
      rawToken: DEMO_TOKENS.ASHA_ACTIVE,
      purpose: 'Test recipient check',
      authorityNote: 'Ref 4',
    });
    const appValid = await repo.reviewTransferRequest(schoolA, reqValid.id, { action: 'approve', expiryHours: 24 });
    await assert.rejects(
      () => repo.redeemTransferGrant(schoolA, { transferId: reqValid.id, grantToken: appValid.grantToken, targetClassId: 'class-a-6a' }),
      (err) => err instanceof RepositoryError && err.code === 'TRANSFER_RECIPIENT_MISMATCH'
    );
  });

  it('enforces idempotent sync batching, base_revision conflict detection, and demo reset gating', async () => {
    const teacherA = await loginDemo('sita.teacher@sikau.demo', 'teacher');
    const eventId = 'ev-sync-idempotent-1';

    const batch1 = await repo.processSyncBatch(teacherA, {
      deviceId: 'phone-1',
      events: [
        {
          eventId,
          entityType: 'response',
          baseRevision: 0,
          payload: {
            sessionId: 'session-a-live',
            questionId: 'q-live-1',
            enrolmentId: 'enrol-a-s07',
            choice: 'C',
            evidenceType: 'scan',
          },
        },
      ],
    });
    assert.equal(batch1.acks[0].status, 'applied');

    // Retry same eventId -> duplicate ack, still only 1 row
    const batch2 = await repo.processSyncBatch(teacherA, {
      deviceId: 'phone-1',
      events: [
        {
          eventId,
          entityType: 'response',
          baseRevision: 0,
          payload: {
            sessionId: 'session-a-live',
            questionId: 'q-live-1',
            enrolmentId: 'enrol-a-s07',
            choice: 'C',
            evidenceType: 'scan',
          },
        },
      ],
    });
    assert.equal(batch2.acks[0].status, 'duplicate');

    // Stale baseRevision (0 < server revision 1) -> conflict ack
    const batchConflict = await repo.processSyncBatch(teacherA, {
      deviceId: 'phone-2',
      events: [
        {
          eventId: 'ev-sync-conflict-2',
          entityType: 'response',
          baseRevision: 0,
          payload: {
            sessionId: 'session-a-live',
            questionId: 'q-live-1',
            enrolmentId: 'enrol-a-s07',
            choice: 'A',
            evidenceType: 'manual',
          },
        },
      ],
    });
    assert.equal(batchConflict.acks[0].status, 'conflict');
    assert.equal(batchConflict.acks[0].serverRevision, 1);

    // Demo reset blocked when SIKAU_DEMO_MODE !== 'true'
    const prevDemo = process.env.SIKAU_DEMO_MODE;
    try {
      process.env.SIKAU_DEMO_MODE = 'false';
      await assert.rejects(
        () => repo.resetDemoData(),
        (err) => err instanceof RepositoryError && err.status === 403 && err.code === 'DEMO_MODE_DISABLED'
      );

      // Demo reset succeeds in demo mode and restores clean state
      process.env.SIKAU_DEMO_MODE = 'true';
      const resetRes = await repo.resetDemoData();
      assert.equal(resetRes.ok, true);

      const wsAfterReset = await repo.getClassWorkspace(teacherA, 'class-a-6a');
      const liveSession = wsAfterReset.sessions.find((s) => s.id === 'session-a-live');
      assert.equal(liveSession.responses.length, 0, 'Demo reset must restore clean blank live session');
    } finally {
      if (prevDemo === undefined) delete process.env.SIKAU_DEMO_MODE;
      else process.env.SIKAU_DEMO_MODE = prevDemo;
    }
  });

  it('supports one-click Understanding Check without question authoring, links Round 2, blocks Pareto on feedback, and keeps sample/live separate', async () => {
    const teacherA = await loginDemo('sita.teacher@sikau.demo', 'teacher');

    // 1. Seeded Sample Understanding Check matches 10 A, 4 B, 6 C, 2 D, 2 missing
    const wsBefore = await repo.getClassWorkspace(teacherA, 'class-a-6a');
    const sampleU = wsBefore.sessions.find((s) => s.id === 'session-a-understanding-sample');
    assert.ok(sampleU);
    assert.equal(sampleU.sessionType, 'understanding_check');
    assert.equal(sampleU.pareto, null);
    assert.deepEqual(sampleU.understandingSummary.counts, { A: 10, B: 4, C: 6, D: 2 });
    assert.equal(sampleU.understandingSummary.missingCount, 2);

    // 2. Full E-Passport data (termResults + skillReviews) accessible directly without retest
    assert.ok(wsBefore.termResults.some((tr) => tr.learnerId === 'learner-asha' && tr.verificationStatus === 'verified'));
    assert.ok(wsBefore.skillReviews.some((sr) => sr.learnerId === 'learner-asha'));

    // 3. Create live Understanding Check in one call with NO initialQuestion required
    const round1 = await repo.createSession(teacherA, {
      classId: 'class-a-6a',
      sessionType: 'understanding_check',
      mode: 'live',
      title: 'Fractions Live Pulse',
      topic: 'Equivalent fractions',
    });
    assert.equal(round1.sessionType, 'understanding_check');
    assert.equal(round1.questions.length, 1);
    assert.equal(round1.questions[0].answerKey, null);

    const rec = await repo.recordResponses(teacherA, round1.id, round1.questions[0].id, [
      { enrolmentId: 'enrol-a-s07', choice: 'D', evidenceType: 'private' },
      { enrolmentId: 'enrol-a-s01', choice: 'A', evidenceType: 'scan' },
      { enrolmentId: 'enrol-a-s02', choice: 'C', evidenceType: 'scan' },
    ]);
    assert.equal(rec.pareto, null);
    assert.equal(rec.understandingSummary.counts.D, 1);

    // 4. Error diagnosis (Pareto) is strictly blocked on Understanding Checks
    await assert.rejects(
      () =>
        repo.confirmCauses(teacherA, round1.id, round1.questions[0].id, [
          { enrolmentId: 'enrol-a-s07', causeCode: 'equivalent_fractions' },
        ]),
      (err) => err instanceof RepositoryError && err.status === 400 && err.code === 'INVALID_SESSION_MODE'
    );

    // 5. Sikau Sathi receives confirmed D help request and never treats A on understanding check as competence
    const sathiForU = await repo.getSathiRecommendations(teacherA, round1.id, 'skill-frac-equiv');
    assert.ok(sathiForU.priorityQueue.some((p) => p.enrolmentId === 'enrol-a-s07'));
    assert.ok(!sathiForU.suggestedPairs.some((p) => p.tutorEnrolmentId === 'enrol-a-s02'));

    // 6. Finish Round 1 + Ask Again -> Round 2 linked via parentSessionId
    await repo.updateSession(teacherA, round1.id, {
      status: 'completed',
      teacherAction: { action: 'show_another_example' },
    });
    const round2 = await repo.createSession(teacherA, {
      classId: 'class-a-6a',
      sessionType: 'understanding_check',
      mode: 'live',
      title: 'Fractions Live Pulse (Round 2)',
      parentSessionId: round1.id,
    });
    assert.equal(round2.parentSessionId, round1.id);
    assert.equal(round2.roundNumber, 2);

    // 7. Sample counts never mix with live check
    const wsAfter = await repo.getClassWorkspace(teacherA, 'class-a-6a');
    const sampleAfter = wsAfter.sessions.find((s) => s.id === 'session-a-understanding-sample');
    assert.deepEqual(sampleAfter.understandingSummary.counts, { A: 10, B: 4, C: 6, D: 2 });

    // 8. Saving Asha's review via repository updates both teacher workspace and student overview identically
    const updatedReview = await repo.saveSkillReview(teacherA, {
      id: 'review-asha-1',
      learnerId: 'learner-asha',
      enrolmentId: 'enrol-a-s07',
      skillId: 'skill-frac-unlike',
      status: 'practising',
      strengthEn: 'Draws equal parts clearly.',
      evidenceEn: 'Explained 1/2 + 1/6 = 4/6 in embedded ERP check.',
      nextStepEn: 'Practise 1/2 + 1/8 = 5/8 independently next week.',
    });
    const ashaStudent = await loginDemo('asha.student@sikau.demo', 'student');
    const ashaOverview = await repo.getStudentOverview(ashaStudent);
    const matchingReview = ashaOverview.skillReviews.find((r) => r.id === updatedReview.id);
    assert.equal(matchingReview.revision, updatedReview.revision);
    assert.equal(matchingReview.nextStepEn, 'Practise 1/2 + 1/8 = 5/8 independently next week.');
  });
});
