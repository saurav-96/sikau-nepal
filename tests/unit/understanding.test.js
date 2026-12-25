import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildProjectionSafeSummary,
  compareUnderstandingRounds,
  LEGACY_CONFIDENCE_LEGEND_V0,
  summarizeUnderstandingCheck,
  UNDERSTANDING_LEGEND_V1,
} from '../../src/lib/domain/understanding.js';

test('Understanding Check summarizes 24-pupil check without marks or Pareto', () => {
  const responses = [
    ...Array.from({ length: 10 }, (_, i) => ({ enrolmentId: `e-a-${i}`, choice: 'A', isMissing: false })),
    ...Array.from({ length: 4 }, (_, i) => ({ enrolmentId: `e-b-${i}`, choice: 'B', isMissing: false })),
    ...Array.from({ length: 6 }, (_, i) => ({ enrolmentId: `e-c-${i}`, choice: 'C', isMissing: false })),
    { enrolmentId: 'e-d-0', choice: 'D', isMissing: false },
    { enrolmentId: 'e-d-1', choice: 'D', isMissing: false },
    { enrolmentId: 'e-m-0', choice: null, isMissing: true },
    { enrolmentId: 'e-m-1', choice: null, isMissing: true },
  ];

  const summary = summarizeUnderstandingCheck({
    totalRoster: 24,
    responses,
    legend: UNDERSTANDING_LEGEND_V1,
  });

  assert.equal(summary.neverScored, true);
  assert.equal(summary.metricLabel, 'reported_understanding');
  assert.equal(summary.respondedCount, 22);
  assert.equal(summary.missingCount, 2);
  assert.deepEqual(summary.counts, { A: 10, B: 4, C: 6, D: 2 });
  assert.equal(summary.recommendedAction, 'show_another_example');
  assert.deepEqual(summary.helpRequestEnrolmentIds, ['e-d-0', 'e-d-1']);
  assert.match(summary.summaryEn, /6 asked for another example/);
  assert.match(summary.summaryEn, /2 asked for help/);
});

test('Anonymous paper tally never assigns individual help requests', () => {
  const summary = summarizeUnderstandingCheck({
    totalRoster: 24,
    paperTally: { A: 12, B: 5, C: 4, D: 2, missing: 1 },
  });

  assert.equal(summary.isAnonymousTally, true);
  assert.equal(summary.respondedCount, 23);
  assert.equal(summary.missingCount, 1);
  assert.deepEqual(summary.helpRequestEnrolmentIds, []);
});

test('Projection-safe view hides learner names, card numbers, and small groups (< 3)', () => {
  const summary = summarizeUnderstandingCheck({
    totalRoster: 24,
    responses: [
      ...Array.from({ length: 14 }, (_, i) => ({ enrolmentId: `e-a-${i}`, choice: 'A', isMissing: false })),
      ...Array.from({ length: 6 }, (_, i) => ({ enrolmentId: `e-c-${i}`, choice: 'C', isMissing: false })),
      { enrolmentId: 'e-d-0', choice: 'D', isMissing: false },
      { enrolmentId: 'e-d-1', choice: 'D', isMissing: false },
    ],
  });

  const safe = buildProjectionSafeSummary(summary, { minGroupSize: 3 });
  assert.equal(safe.projectionSafe, true);
  assert.equal(safe.hidesStudentNames, true);
  assert.equal(safe.hidesCardNumbers, true);
  assert.equal(safe.suppressedSmallGroups, true);
  const dBar = safe.bars.find((b) => b.code === 'D');
  assert.equal(dBar.suppressed, true);
  assert.equal(dBar.displayCount, '< 3');
});

test('Round 1 vs Round 2 compares both denominators and matched learners as reported understanding', () => {
  const r1 = [
    { enrolmentId: 'e1', choice: 'A', isMissing: false },
    { enrolmentId: 'e2', choice: 'C', isMissing: false },
    { enrolmentId: 'e3', choice: 'D', isMissing: false },
    { enrolmentId: 'e4', choice: null, isMissing: true },
  ];
  const r2 = [
    { enrolmentId: 'e1', choice: 'A', isMissing: false },
    { enrolmentId: 'e2', choice: 'A', isMissing: false },
    { enrolmentId: 'e3', choice: 'B', isMissing: false },
    { enrolmentId: 'e4', choice: 'A', isMissing: false },
  ];

  const s1 = summarizeUnderstandingCheck({ totalRoster: 4, responses: r1 });
  const s2 = summarizeUnderstandingCheck({ totalRoster: 4, responses: r2 });
  const cmp = compareUnderstandingRounds({
    round1Summary: s1,
    round2Summary: s2,
    round1Responses: r1,
    round2Responses: r2,
  });

  assert.equal(cmp.metricLabel, 'reported_understanding');
  assert.equal(cmp.neverAcademicImprovement, true);
  assert.equal(cmp.round1.understoodPctOfResponded, 33);
  assert.equal(cmp.round1.understoodPctOfRoster, 25);
  assert.equal(cmp.round2.understoodPctOfResponded, 75);
  assert.equal(cmp.round2.understoodPctOfRoster, 75);
  assert.deepEqual(cmp.matched, {
    matchedCount: 3,
    understoodBefore: 1,
    understoodAfter: 2,
    shiftedToUnderstood: 1,
  });
});

test('Legacy Q4 confidence poll legend stays distinct from Understanding Check v1 legend', () => {
  assert.equal(LEGACY_CONFIDENCE_LEGEND_V0.version, 'legacy_confidence_v0');
  assert.equal(UNDERSTANDING_LEGEND_V1.version, 'understanding_v1');
  assert.notEqual(
    LEGACY_CONFIDENCE_LEGEND_V0.choices.A.labelEn,
    UNDERSTANDING_LEGEND_V1.choices.A.labelEn
  );
});

test('Understanding Check returns zero responses safely without pretending 0 understood takeaway', () => {
  const summary = summarizeUnderstandingCheck({
    totalRoster: 24,
    responses: [],
    legend: UNDERSTANDING_LEGEND_V1,
  });

  assert.equal(summary.respondedCount, 0);
  assert.equal(summary.missingCount, 24);
  assert.equal(summary.recommendedAction, 'collect_responses');
  assert.equal(summary.summaryEn, '');
});
