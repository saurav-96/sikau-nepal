import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildSupportPlan } from '../../src/lib/domain/matcher.js';

describe('Sikau Sathi Deterministic Peer-Support Matcher', () => {
  it('orders priority queue correctly (repeated difficulty > help request > waiting > single) and keeps missing evidence separate', () => {
    const roster = [
      { enrolmentId: 's-single', fullName: 'Single Diff' },
      { enrolmentId: 's-waiting', fullName: 'Waiting Pupil', waitingDays: 4 },
      { enrolmentId: 's-help', fullName: 'Help Pupil' },
      { enrolmentId: 's-repeat', fullName: 'Asha Tamang' },
      { enrolmentId: 's-missing', fullName: 'Absent Pupil' },
      { enrolmentId: 't-1', fullName: 'Bikash Gurung' },
      { enrolmentId: 't-2', fullName: 'Sita Rai' },
    ];

    const responses = [
      { enrolmentId: 's-single', choice: 'A', isCorrect: false },
      { enrolmentId: 's-waiting', choice: 'A', isCorrect: false },
      { enrolmentId: 's-help', choice: 'B', isCorrect: true, confidenceChoice: 'C' },
      { enrolmentId: 's-repeat', choice: 'A', isCorrect: false },
      { enrolmentId: 's-missing', choice: null, isMissing: true },
      { enrolmentId: 't-1', choice: 'B', isCorrect: true },
      { enrolmentId: 't-2', choice: 'B', isCorrect: true },
    ];

    const priorAttempts = [
      { enrolmentId: 's-repeat', skillId: 'skill-fractions', hadDifficulty: true },
    ];

    const plan = buildSupportPlan({
      skillId: 'skill-fractions',
      roster,
      responses,
      priorAttempts,
      helpRequests: [],
    });

    assert.equal(plan.noPermanentLabels, true);
    assert.deepEqual(
      plan.priorityQueue.map((p) => p.enrolmentId),
      ['s-repeat', 's-help', 's-waiting', 's-single'],
      'Priority order must be repeated difficulty > help request > waiting > single difficulty'
    );
    assert.equal(plan.priorityQueue[0].priorityTier, 'repeated_difficulty');
    assert.equal(plan.priorityQueue[1].priorityTier, 'help_request');
    assert.equal(plan.priorityQueue[2].priorityTier, 'waiting_longest');
    assert.equal(plan.priorityQueue[3].priorityTier, 'single_difficulty');

    // Missing evidence kept strictly in checkInList
    assert.equal(plan.checkInList.length, 1);
    assert.equal(plan.checkInList[0].enrolmentId, 's-missing');
    assert.equal(plan.priorityQueue.some((p) => p.enrolmentId === 's-missing'), false);

    // Only 2 eligible tutors -> top 2 paired, remaining 2 fall back to teacher-led group
    assert.equal(plan.suggestedPairs.length, 2);
    assert.equal(plan.teacherLedGroup.length, 2);
  });

  it('respects partner rotation, tutoring load cap, exclusions, opt-outs, and no-match fallback', () => {
    const roster = [
      { enrolmentId: 'asha', fullName: 'Asha Tamang' },
      { enrolmentId: 'nisha', fullName: 'Nisha Karki' },
      { enrolmentId: 'optout-learner', fullName: 'Kiran Rai' },
      { enrolmentId: 'tutor-capped', fullName: 'Bikash Gurung' },
      { enrolmentId: 'tutor-old-partner', fullName: 'Rohan Thapa' },
      { enrolmentId: 'tutor-fresh', fullName: 'Mina Magar' },
      { enrolmentId: 'tutor-optout', fullName: 'Deepa Lama' },
    ];

    const responses = [
      { enrolmentId: 'asha', choice: 'A', isCorrect: false },
      { enrolmentId: 'nisha', choice: 'A', isCorrect: false },
      { enrolmentId: 'optout-learner', choice: 'A', isCorrect: false },
      { enrolmentId: 'tutor-capped', choice: 'B', isCorrect: true },
      { enrolmentId: 'tutor-old-partner', choice: 'B', isCorrect: true },
      { enrolmentId: 'tutor-fresh', choice: 'B', isCorrect: true },
      { enrolmentId: 'tutor-optout', choice: 'B', isCorrect: true },
    ];

    const plan = buildSupportPlan({
      skillId: 'skill-fractions',
      roster,
      responses,
      priorAttempts: [{ enrolmentId: 'asha', skillId: 'skill-fractions', hadDifficulty: true }],
      exclusions: [['nisha', 'tutor-old-partner']],
      optOuts: ['optout-learner', 'tutor-optout'],
      tutorHistory: [
        // tutor-capped has already reached maxTutorCount=2
        { tutorEnrolmentId: 'tutor-capped', learnerEnrolmentId: 'other-1' },
        { tutorEnrolmentId: 'tutor-capped', learnerEnrolmentId: 'other-2' },
        // tutor-old-partner previously paired with asha -> rotation should prefer tutor-fresh
        { tutorEnrolmentId: 'tutor-old-partner', learnerEnrolmentId: 'asha' },
      ],
      maxTutorCount: 2,
    });

    // Asha gets tutor-fresh (rotated partner, not tutor-old-partner and not tutor-capped or tutor-optout)
    const ashaPair = plan.suggestedPairs.find((p) => p.learner.enrolmentId === 'asha');
    assert.ok(ashaPair);
    assert.equal(ashaPair.tutor.enrolmentId, 'tutor-fresh');
    assert.equal(ashaPair.rotatedPartner, true);

    // Nisha has exclusion with tutor-old-partner, tutor-fresh is already used, tutor-capped is at cap, tutor-optout opted out -> teacher-led group!
    const nishaFallback = plan.teacherLedGroup.find((g) => g.enrolmentId === 'nisha');
    assert.ok(nishaFallback, 'Nisha should fall back to teacher-led group when no eligible peer remains');
    assert.equal(nishaFallback.reasonKey, 'sathi.fallback.noEligiblePeer');

    // Opted-out learner goes directly to teacher-led group
    const optOutFallback = plan.teacherLedGroup.find((g) => g.enrolmentId === 'optout-learner');
    assert.ok(optOutFallback);
    assert.equal(optOutFallback.reasonKey, 'sathi.fallback.optedOut');

    // Never assigns tutor-capped or tutor-optout
    assert.equal(plan.suggestedPairs.some((p) => p.tutor.enrolmentId === 'tutor-capped'), false);
    assert.equal(plan.suggestedPairs.some((p) => p.tutor.enrolmentId === 'tutor-optout'), false);
  });
});
