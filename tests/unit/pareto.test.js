import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { computeParetoAnalysis } from '../../src/lib/domain/pareto.js';

describe('Pareto Error Diagnosis Analysis', () => {
  it('computes Asha Grade 6 24-pupil fixture accurately (22 answered, 2 missing, 12 correct, 10 wrong, 5/3/2 -> top 2 cover 80%)', () => {
    const responses = [];
    // 12 correct (choice B)
    for (let i = 1; i <= 12; i++) {
      responses.push({ enrolmentId: `e-${i}`, choice: 'B' });
    }
    // 10 wrong (choices A/C/D)
    for (let i = 13; i <= 22; i++) {
      responses.push({ enrolmentId: `e-${i}`, choice: i <= 17 ? 'A' : i <= 20 ? 'C' : 'D' });
    }
    // 2 missing
    responses.push({ enrolmentId: 'e-23', choice: null, isMissing: true });
    responses.push({ enrolmentId: 'e-24', choice: '', isMissing: true });

    const confirmedCauses = [
      // 5 equivalent fractions
      ...Array.from({ length: 5 }, (_, k) => ({
        enrolmentId: `e-${13 + k}`,
        causeCode: 'equivalent_fractions',
        causeLabelEn: 'Equivalent fractions',
        causeLabelNe: 'समतुल्य भिन्न',
      })),
      // 3 adding denominators
      ...Array.from({ length: 3 }, (_, k) => ({
        enrolmentId: `e-${18 + k}`,
        causeCode: 'adding_denominators',
        causeLabelEn: 'Adding denominators directly',
        causeLabelNe: 'हरहरू सिधै जोड्ने',
      })),
      // 2 reading the question
      ...Array.from({ length: 2 }, (_, k) => ({
        enrolmentId: `e-${21 + k}`,
        causeCode: 'reading_question',
        causeLabelEn: 'Misreading the question',
        causeLabelNe: 'प्रश्न पढ्न अलमल',
      })),
    ];

    const result = computeParetoAnalysis({
      totalRoster: 24,
      responses,
      confirmedCauses,
      answerKey: 'B',
    });

    assert.equal(result.totalRoster, 24);
    assert.equal(result.answeredCount, 22);
    assert.equal(result.missingCount, 2, 'Unknowns/missing must remain strictly separate');
    assert.equal(result.correctCount, 12);
    assert.equal(result.wrongCount, 10);
    assert.equal(result.classifiedErrorCount, 10);
    assert.equal(result.unclassifiedErrorCount, 0);
    assert.equal(result.emptyState, null);
    assert.equal(result.neverClaimsImprovement, true);

    assert.equal(result.items.length, 3);
    assert.equal(result.items[0].code, 'equivalent_fractions');
    assert.equal(result.items[0].count, 5);
    assert.equal(result.items[0].denominator, 10);
    assert.equal(result.items[0].percentage, 50);
    assert.equal(result.items[0].cumulativePercentage, 50);
    assert.equal(result.items[0].inVitalSet, true);

    assert.equal(result.items[1].code, 'adding_denominators');
    assert.equal(result.items[1].count, 3);
    assert.equal(result.items[1].denominator, 10);
    assert.equal(result.items[1].percentage, 30);
    assert.equal(result.items[1].cumulativePercentage, 80);
    assert.equal(result.items[1].inVitalSet, true);

    assert.equal(result.items[2].code, 'reading_question');
    assert.equal(result.items[2].count, 2);
    assert.equal(result.items[2].cumulativePercentage, 100);
    assert.equal(result.items[2].inVitalSet, false);

    assert.equal(result.vitalSet.length, 2);
    assert.equal(result.vitalSetCount, 8);
    assert.equal(result.vitalSetCoverage, 80);
  });

  it('handles zero-error classes cleanly without NaN and returns explicit empty state', () => {
    const responses = Array.from({ length: 10 }, (_, i) => ({
      enrolmentId: `e-${i + 1}`,
      choice: 'B',
    }));

    const result = computeParetoAnalysis({
      totalRoster: 12,
      responses,
      confirmedCauses: [],
      answerKey: 'B',
    });

    assert.equal(result.answeredCount, 10);
    assert.equal(result.missingCount, 2);
    assert.equal(result.correctCount, 10);
    assert.equal(result.wrongCount, 0);
    assert.equal(result.classifiedErrorCount, 0);
    assert.equal(result.unclassifiedErrorCount, 0);
    assert.equal(result.vitalSetCoverage, 0);
    assert.equal(Number.isNaN(result.responseRate), false);
    assert.equal(Number.isNaN(result.accuracyRate), false);
    assert.equal(Number.isNaN(result.vitalSetCoverage), false);
    assert.deepEqual(result.items, []);
    assert.deepEqual(result.vitalSet, []);
    assert.equal(result.emptyState, 'no_errors');
  });

  it('tracks unclassified wrong answers separately and handles empty roster safely', () => {
    const empty = computeParetoAnalysis({ totalRoster: 0, responses: [], confirmedCauses: [], answerKey: 'A' });
    assert.equal(empty.responseRate, 0);
    assert.equal(empty.accuracyRate, 0);
    assert.equal(empty.emptyState, 'no_errors');

    const partial = computeParetoAnalysis({
      totalRoster: 5,
      responses: [
        { enrolmentId: 'e-1', choice: 'A' },
        { enrolmentId: 'e-2', choice: 'C' },
        { enrolmentId: 'e-3', choice: 'D' },
        { enrolmentId: 'e-4', choice: null, isMissing: true },
      ],
      confirmedCauses: [
        { enrolmentId: 'e-2', causeCode: 'equivalent_fractions', causeLabelEn: 'Equivalent fractions' },
      ],
      answerKey: 'A',
    });

    assert.equal(partial.answeredCount, 3);
    assert.equal(partial.missingCount, 2);
    assert.equal(partial.wrongCount, 2);
    assert.equal(partial.classifiedErrorCount, 1);
    assert.equal(partial.unclassifiedErrorCount, 1);
    assert.equal(partial.items[0].denominator, 1);
    assert.equal(partial.items[0].percentage, 100);
  });
});
