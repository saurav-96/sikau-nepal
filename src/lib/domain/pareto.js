/**
 * Sikau Nepal — Pareto Analysis for Confirmed Classroom Error Causes
 *
 * Key invariants:
 *  - Missing / unanswered pupils ("unknowns") are ALWAYS separated from confirmed errors.
 *  - Wrong answers without a confirmed primary cause are counted in `unclassifiedErrorCount`
 *    and NEVER silently dropped.
 *  - Highlights the smallest prefix of confirmed causes reaching >= 80% of classified errors.
 *  - Handles zero errors cleanly without NaN or division-by-zero.
 *  - Never claims an "80% improvement" — only describes concentration of confirmed causes.
 */

export function computeParetoAnalysis({
  totalRoster = 0,
  responses = [],
  confirmedCauses = [],
  answerKey = null,
} = {}) {
  const safeResponses = Array.isArray(responses) ? responses : [];
  const safeCauses = Array.isArray(confirmedCauses) ? confirmedCauses : [];

  const rosterCount = Math.max(Number(totalRoster) || 0, safeResponses.length);

  let answeredCount = 0;
  let correctCount = 0;
  let wrongCount = 0;

  for (const r of safeResponses) {
    const isMissing = Boolean(r?.isMissing || r?.is_missing) || r?.choice == null || r?.choice === '';
    if (isMissing) continue;

    answeredCount++;
    const isCorrect =
      typeof r.isCorrect === 'boolean'
        ? r.isCorrect
        : typeof r.is_correct === 'boolean'
          ? r.is_correct
          : answerKey != null && String(r.choice).toUpperCase() === String(answerKey).toUpperCase();

    if (isCorrect) {
      correctCount++;
    } else {
      wrongCount++;
    }
  }

  const missingCount = Math.max(0, rosterCount - answeredCount);

  // Aggregate confirmed primary causes (one primary confirmed cause per reviewed wrong attempt)
  const byCode = new Map();
  const seenEnrolments = new Set();

  for (const c of safeCauses) {
    if (!c) continue;
    const learnerKey = c.enrolmentId || c.enrolment_id || c.studentId || c.student_id || null;
    if (learnerKey) {
      if (seenEnrolments.has(learnerKey)) continue;
      seenEnrolments.add(learnerKey);
    }

    const code = String(c.causeCode || c.cause_code || c.code || c.label || 'other').trim();
    const labelEn = c.causeLabelEn || c.cause_label_en || c.labelEn || c.label || code;
    const labelNe = c.causeLabelNe || c.cause_label_ne || c.labelNe || labelEn;
    const increment = typeof c.count === 'number' && c.count > 0 ? c.count : 1;

    const existing = byCode.get(code);
    if (existing) {
      existing.count += increment;
      if (learnerKey) existing.enrolmentIds.push(learnerKey);
    } else {
      byCode.set(code, {
        code,
        labelEn,
        labelNe,
        count: increment,
        enrolmentIds: learnerKey ? [learnerKey] : [],
      });
    }
  }

  const sorted = Array.from(byCode.values()).sort((a, b) => {
    if (b.count !== a.count) return b.count - a.count;
    return a.code.localeCompare(b.code);
  });

  const classifiedErrorCount = sorted.reduce((acc, item) => acc + item.count, 0);
  const effectiveWrongCount = Math.max(wrongCount, classifiedErrorCount);
  const unclassifiedErrorCount = Math.max(0, effectiveWrongCount - classifiedErrorCount);

  const responseRate = rosterCount > 0 ? Number(((answeredCount / rosterCount) * 100).toFixed(1)) : 0;
  const accuracyRate = answeredCount > 0 ? Number(((correctCount / answeredCount) * 100).toFixed(1)) : 0;

  if (classifiedErrorCount === 0) {
    return {
      totalRoster: rosterCount,
      answeredCount,
      missingCount,
      correctCount,
      wrongCount: effectiveWrongCount,
      classifiedErrorCount: 0,
      unclassifiedErrorCount,
      responseRate,
      accuracyRate,
      items: [],
      vitalSet: [],
      vitalSetCount: 0,
      vitalSetCoverage: 0,
      emptyState: effectiveWrongCount === 0 ? 'no_errors' : 'unclassified_errors',
      explanationKey:
        effectiveWrongCount === 0
          ? 'pareto.emptyNoErrors'
          : 'pareto.emptyUnclassified',
      neverClaimsImprovement: true,
    };
  }

  let runningCount = 0;
  const items = [];
  const vitalSet = [];

  for (let i = 0; i < sorted.length; i++) {
    const entry = sorted[i];
    const prevRatio = runningCount / classifiedErrorCount;
    runningCount += entry.count;
    const ratio = entry.count / classifiedErrorCount;
    const cumulativeRatio = runningCount / classifiedErrorCount;
    const percentage = Number((ratio * 100).toFixed(1));
    const cumulativePercentage = Number((cumulativeRatio * 100).toFixed(1));

    // Smallest prefix reaching >= 80%: include item if prefix BEFORE this item was strictly < 80%
    const inVitalSet = prevRatio < 0.8 - 1e-9;

    const item = {
      rank: i + 1,
      code: entry.code,
      labelEn: entry.labelEn,
      labelNe: entry.labelNe,
      count: entry.count,
      numerator: entry.count,
      denominator: classifiedErrorCount,
      ratio,
      percentage,
      cumulativeCount: runningCount,
      cumulativePercentage,
      inVitalSet,
      enrolmentIds: entry.enrolmentIds,
    };

    items.push(item);
    if (inVitalSet) {
      vitalSet.push(item);
    }
  }

  const vitalSetCount = vitalSet.reduce((acc, item) => acc + item.count, 0);
  const vitalSetCoverage = Number(((vitalSetCount / classifiedErrorCount) * 100).toFixed(1));

  return {
    totalRoster: rosterCount,
    answeredCount,
    missingCount,
    correctCount,
    wrongCount: effectiveWrongCount,
    classifiedErrorCount,
    unclassifiedErrorCount,
    responseRate,
    accuracyRate,
    items,
    vitalSet,
    vitalSetCount,
    vitalSetCoverage,
    emptyState: null,
    explanationKey: 'pareto.concentrationExplanation',
    neverClaimsImprovement: true,
  };
}
