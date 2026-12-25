/**
 * Sikau Nepal — ClassPulse Understanding Check Domain Logic
 *
 * Distinct from academic Quiz mode:
 *  - No answer key, no marks, no wrong-answer badges, no Pareto error diagnosis.
 *  - Stores an explicit versioned legend per session so legacy Q4 confidence polls
 *    are never silently reinterpreted.
 *  - Paper tally (anonymous totals) NEVER generates individual help assignments.
 *  - Round-to-round comparison is explicitly labelled "reported_understanding",
 *    never academic improvement.
 */

export const UNDERSTANDING_LEGEND_V1 = {
  version: 'understanding_v1',
  choices: {
    A: {
      code: 'A',
      labelEn: 'I understand',
      labelNe: 'मैले बुझेँ',
      shortEn: 'Understood',
      shortNe: 'बुझेँ',
      tone: 'teal',
    },
    B: {
      code: 'B',
      labelEn: 'Please slow down',
      labelNe: 'अलि बिस्तारै बुझाउनुहोस्',
      shortEn: 'Slow down',
      shortNe: 'बिस्तारै',
      tone: 'amber',
    },
    C: {
      code: 'C',
      labelEn: 'Show another example',
      labelNe: 'अर्को उदाहरण दिनुहोस्',
      shortEn: 'Another example',
      shortNe: 'अर्को उदाहरण',
      tone: 'orange',
    },
    D: {
      code: 'D',
      labelEn: 'I need help',
      labelNe: 'मलाई सहयोग चाहिन्छ',
      shortEn: 'Need help',
      shortNe: 'सहयोग चाहिन्छ',
      tone: 'rose',
    },
  },
};

export const LEGACY_CONFIDENCE_LEGEND_V0 = {
  version: 'legacy_confidence_v0',
  choices: {
    A: {
      code: 'A',
      labelEn: 'Very confident',
      labelNe: 'धेरै विश्वस्त',
      shortEn: 'Very confident',
      shortNe: 'धेरै विश्वस्त',
      tone: 'teal',
    },
    B: {
      code: 'B',
      labelEn: 'Mostly sure',
      labelNe: 'लगभग पक्का',
      shortEn: 'Mostly sure',
      shortNe: 'लगभग पक्का',
      tone: 'amber',
    },
    C: {
      code: 'C',
      labelEn: 'Need practice',
      labelNe: 'अभ्यास चाहिन्छ',
      shortEn: 'Need practice',
      shortNe: 'अभ्यास चाहिन्छ',
      tone: 'orange',
    },
    D: {
      code: 'D',
      labelEn: 'Need help',
      labelNe: 'सहयोग चाहिन्छ',
      shortEn: 'Need help',
      shortNe: 'सहयोग चाहिन्छ',
      tone: 'rose',
    },
  },
};

export function summarizeUnderstandingCheck({
  totalRoster = 0,
  responses = [],
  paperTally = null,
  legend = UNDERSTANDING_LEGEND_V1,
} = {}) {
  const safeLegend = legend?.choices ? legend : UNDERSTANDING_LEGEND_V1;
  const counts = { A: 0, B: 0, C: 0, D: 0 };
  const rosterCount = Math.max(0, Number(totalRoster || 0));

  let isAnonymousTally = false;
  let respondedCount = 0;
  let missingCount = 0;
  const helpRequestEnrolmentIds = [];

  if (paperTally && typeof paperTally === 'object') {
    isAnonymousTally = true;
    counts.A = Math.max(0, Number(paperTally.A || 0));
    counts.B = Math.max(0, Number(paperTally.B || 0));
    counts.C = Math.max(0, Number(paperTally.C || 0));
    counts.D = Math.max(0, Number(paperTally.D || 0));
    respondedCount = counts.A + counts.B + counts.C + counts.D;
    missingCount =
      paperTally.missing !== undefined
        ? Math.max(0, Number(paperTally.missing || 0))
        : Math.max(0, rosterCount - respondedCount);
    // Paper tallies NEVER produce individual learner help assignments
  } else {
    const latestByLearner = new Map();
    for (const r of Array.isArray(responses) ? responses : []) {
      const enrolId = String(r?.enrolmentId || r?.enrolment_id || '');
      if (!enrolId) continue;
      latestByLearner.set(enrolId, r);
    }

    for (const [enrolId, r] of latestByLearner.entries()) {
      if (r.isMissing || !r.choice) continue;
      const choice = String(r.choice).toUpperCase();
      if (counts[choice] !== undefined) {
        counts[choice] += 1;
        respondedCount += 1;
        if (choice === 'D' || r.privateHelpRequested) {
          helpRequestEnrolmentIds.push(enrolId);
        }
      }
    }

    const effectiveRoster = Math.max(rosterCount, respondedCount);
    missingCount = Math.max(0, effectiveRoster - respondedCount);
  }

  let recommendedAction = 'continue';
  let recommendedActionEn = 'Class reports understanding. Move forward or check a brief example.';
  let recommendedActionNe = 'कक्षाको अधिकांश विद्यार्थीले बुझेको बताएका छन्। अघि बढ्नुहोस् वा छोटो उदाहरण हेर्नुहोस्।';

  if (respondedCount === 0) {
    recommendedAction = 'collect_responses';
    recommendedActionEn = 'Scan response cards or enter responses to hear from the class.';
    recommendedActionNe = 'कक्षाको प्रतिक्रिया बुझ्न कार्ड स्क्यान गर्नुहोस् वा उत्तर राख्नुहोस्।';
  } else if (counts.C >= counts.B && counts.C >= counts.D && counts.C > 0) {
    recommendedAction = 'show_another_example';
    recommendedActionEn = 'Explain this topic using a practical example.';
    recommendedActionNe = 'यो विषय व्यावहारिक उदाहरण दिएर फेरि बुझाउनुहोस्।';
  } else if (counts.B > counts.C && counts.B >= counts.D && counts.B > 0) {
    recommendedAction = 'slow_down';
    recommendedActionEn = 'Slow down the explanation and revisit the last step together.';
    recommendedActionNe = 'अलि बिस्तारै पढाउनुहोस् र अघिल्लो चरण सँगै दोहोर्याउनुहोस्।';
  } else if (counts.D > 0) {
    recommendedAction = 'check_privately';
    recommendedActionEn = isAnonymousTally
      ? 'Offer a brief whole-class walkthrough or invite private questions.'
      : 'Check in privately with learners who asked for help.';
    recommendedActionNe = isAnonymousTally
      ? 'समग्र कक्षामा सानो उदाहरण दोहोर्याउनुहोस् वा व्यक्तिगत रूपमा सोध्न भन्नुहोस्।'
      : 'सहयोग मागेका विद्यार्थीहरूसँग व्यक्तिगत रूपमा कुरा गर्नुहोस्।';
  }

  const partsEn = [];
  const partsNe = [];
  if (counts.C > 0) {
    partsEn.push(`${counts.C} asked for another example.`);
    partsNe.push(`${counts.C} जनाले अर्को उदाहरण मागेका छन्।`);
  }
  if (counts.B > 0) {
    partsEn.push(`${counts.B} asked to slow down.`);
    partsNe.push(`${counts.B} जनाले बिस्तारै पढाउन भनेका छन्।`);
  }
  if (counts.D > 0) {
    partsEn.push(`${counts.D} asked for help.`);
    partsNe.push(`${counts.D} जनाले सहयोग मागेका छन्।`);
  }
  if (partsEn.length === 0 && respondedCount > 0) {
    partsEn.push(`${counts.A} of ${respondedCount} reported understanding.`);
    partsNe.push(`${respondedCount} मध्ये ${counts.A} जनाले बुझेको बताएका छन्।`);
  }

  const effectiveTotal = Math.max(rosterCount, respondedCount + missingCount);
  const bars = ['A', 'B', 'C', 'D'].map((code) => {
    const meta = safeLegend.choices[code] || UNDERSTANDING_LEGEND_V1.choices[code];
    const count = counts[code];
    const pctOfResponded = respondedCount > 0 ? Math.round((count / respondedCount) * 100) : 0;
    const pctOfRoster = effectiveTotal > 0 ? Math.round((count / effectiveTotal) * 100) : 0;
    return {
      code,
      labelEn: meta.labelEn,
      labelNe: meta.labelNe,
      shortEn: meta.shortEn,
      shortNe: meta.shortNe,
      tone: meta.tone,
      count,
      pctOfResponded,
      pctOfRoster,
    };
  });

  return {
    metricLabel: 'reported_understanding',
    legendVersion: safeLegend.version || 'understanding_v1',
    legend: safeLegend,
    totalRoster: effectiveTotal,
    respondedCount,
    missingCount,
    counts,
    bars,
    isAnonymousTally,
    helpRequestEnrolmentIds,
    recommendedAction,
    recommendedActionEn,
    recommendedActionNe,
    summaryEn: partsEn.join(' '),
    summaryNe: partsNe.join(' '),
    neverScored: true,
  };
}

export function compareUnderstandingRounds({
  round1Summary,
  round2Summary,
  round1Responses = [],
  round2Responses = [],
}) {
  if (!round1Summary || !round2Summary) return null;

  const r1Map = new Map();
  for (const r of Array.isArray(round1Responses) ? round1Responses : []) {
    const id = String(r?.enrolmentId || r?.enrolment_id || '');
    if (id && !r.isMissing && r.choice) r1Map.set(id, String(r.choice).toUpperCase());
  }

  const r2Map = new Map();
  for (const r of Array.isArray(round2Responses) ? round2Responses : []) {
    const id = String(r?.enrolmentId || r?.enrolment_id || '');
    if (id && !r.isMissing && r.choice) r2Map.set(id, String(r.choice).toUpperCase());
  }

  let matchedCount = 0;
  let matchedUnderstoodBefore = 0;
  let matchedUnderstoodAfter = 0;
  let shiftedToUnderstood = 0;

  if (!round1Summary.isAnonymousTally && !round2Summary.isAnonymousTally) {
    for (const [id, c1] of r1Map.entries()) {
      if (!r2Map.has(id)) continue;
      const c2 = r2Map.get(id);
      matchedCount += 1;
      if (c1 === 'A') matchedUnderstoodBefore += 1;
      if (c2 === 'A') matchedUnderstoodAfter += 1;
      if (c1 !== 'A' && c2 === 'A') shiftedToUnderstood += 1;
    }
  }

  return {
    metricLabel: 'reported_understanding',
    neverAcademicImprovement: true,
    round1: {
      respondedCount: round1Summary.respondedCount,
      totalRoster: round1Summary.totalRoster,
      missingCount: round1Summary.missingCount,
      counts: round1Summary.counts,
      understoodPctOfResponded:
        round1Summary.respondedCount > 0
          ? Math.round((round1Summary.counts.A / round1Summary.respondedCount) * 100)
          : 0,
      understoodPctOfRoster:
        round1Summary.totalRoster > 0
          ? Math.round((round1Summary.counts.A / round1Summary.totalRoster) * 100)
          : 0,
    },
    round2: {
      respondedCount: round2Summary.respondedCount,
      totalRoster: round2Summary.totalRoster,
      missingCount: round2Summary.missingCount,
      counts: round2Summary.counts,
      understoodPctOfResponded:
        round2Summary.respondedCount > 0
          ? Math.round((round2Summary.counts.A / round2Summary.respondedCount) * 100)
          : 0,
      understoodPctOfRoster:
        round2Summary.totalRoster > 0
          ? Math.round((round2Summary.counts.A / round2Summary.totalRoster) * 100)
          : 0,
    },
    matched: matchedCount > 0
      ? {
          matchedCount,
          understoodBefore: matchedUnderstoodBefore,
          understoodAfter: matchedUnderstoodAfter,
          shiftedToUnderstood,
        }
      : null,
  };
}

export function buildProjectionSafeSummary(summary, { minGroupSize = 3 } = {}) {
  if (!summary) return null;
  const threshold = Math.max(1, Number(minGroupSize || 3));
  let suppressedSmallGroups = false;

  const safeBars = (summary.bars || []).map((bar) => {
    const isSmall = bar.count > 0 && bar.count < threshold;
    if (isSmall) suppressedSmallGroups = true;
    return {
      code: bar.code,
      labelEn: bar.labelEn,
      labelNe: bar.labelNe,
      shortEn: bar.shortEn,
      shortNe: bar.shortNe,
      tone: bar.tone,
      displayCount: isSmall ? `< ${threshold}` : String(bar.count),
      suppressed: isSmall,
      pctOfResponded: isSmall ? null : bar.pctOfResponded,
    };
  });

  return {
    projectionSafe: true,
    hidesStudentNames: true,
    hidesCardNumbers: true,
    minGroupSize: threshold,
    suppressedSmallGroups,
    respondedCount: summary.respondedCount,
    totalRoster: summary.totalRoster,
    missingCount: summary.missingCount,
    bars: safeBars,
    recommendedActionEn: summary.recommendedActionEn,
    recommendedActionNe: summary.recommendedActionNe,
  };
}
