/**
 * Sikau Nepal — Sikau Sathi Explainable Deterministic Support Matcher
 *
 * Rules:
 *  - Priority queue order:
 *      1. Repeated confirmed difficulties across attempts
 *      2. Explicit help requests (including confidence poll C/D)
 *      3. Waiting longest without support
 *      4. Single confirmed difficulty in current check
 *  - Missing evidence ("unknowns") is kept STRICTLY SEPARATE in `checkInList`.
 *  - Peer pairing respects exclusions, opt-outs, maxTutorCount cap, and partner rotation.
 *  - When no suitable peer exists, falls back to `teacherLedGroup`.
 *  - Plain-language explanations only — NEVER permanent ability labels or exposed scores.
 */

function getLearnerId(record) {
  return String(record?.enrolmentId || record?.enrolment_id || record?.learnerId || record?.id || '');
}

function makePairKey(a, b) {
  return a < b ? `${a}::${b}` : `${b}::${a}`;
}

export function buildSupportPlan({
  skillId = 'skill-fractions',
  roster = [],
  responses = [],
  confirmedCauses = [],
  priorAttempts = [],
  helpRequests = [],
  exclusions = [],
  optOuts = [],
  tutorHistory = [],
  maxTutorCount = 2,
} = {}) {
  const safeRoster = Array.isArray(roster) ? roster : [];
  const safeResponses = Array.isArray(responses) ? responses : [];
  const safeCauses = Array.isArray(confirmedCauses) ? confirmedCauses : [];
  const safePrior = Array.isArray(priorAttempts) ? priorAttempts : [];
  const safeHelp = Array.isArray(helpRequests) ? helpRequests : [];
  const safeExclusions = Array.isArray(exclusions) ? exclusions : [];
  const safeOptOuts = new Set((Array.isArray(optOuts) ? optOuts : []).map(String));
  const safeHistory = Array.isArray(tutorHistory) ? tutorHistory : [];

  // Index current responses
  const responseById = new Map();
  for (const r of safeResponses) {
    const id = getLearnerId(r);
    if (id) responseById.set(id, r);
  }

  // Index confirmed causes
  const causeById = new Map();
  for (const c of safeCauses) {
    const id = getLearnerId(c);
    if (id) causeById.set(id, c);
  }

  // Index prior difficulties & waiting metadata per learner
  const priorDiffCount = new Map();
  const waitingDaysById = new Map();
  for (const p of safePrior) {
    const id = getLearnerId(p);
    if (!id) continue;
    if (p.skillId && skillId && p.skillId !== skillId) continue;

    const hadDifficulty =
      p.hadDifficulty === true ||
      p.isCorrect === false ||
      p.status === 'practising' ||
      Boolean(p.causeCode || p.cause_code);

    if (hadDifficulty) {
      priorDiffCount.set(id, (priorDiffCount.get(id) || 0) + (Number(p.count) || 1));
    }
    if (typeof p.waitingDays === 'number' && p.waitingDays > (waitingDaysById.get(id) || 0)) {
      waitingDaysById.set(id, p.waitingDays);
    }
  }

  // Index explicit help requests (including confidence poll C / D)
  const helpMap = new Map();
  for (const h of safeHelp) {
    if (typeof h === 'string') {
      helpMap.set(h, { reason: 'requested_help', source: 'explicit' });
    } else if (h) {
      const id = getLearnerId(h);
      if (id) {
        helpMap.set(id, {
          reason: h.reason || (h.confidenceChoice ? `confidence_${h.confidenceChoice}` : 'requested_help'),
          source: h.source || (h.confidenceChoice ? 'confidence_poll' : 'explicit'),
        });
      }
    }
  }

  // Index exclusions symmetrically
  const excludedPairs = new Set();
  for (const pair of safeExclusions) {
    if (Array.isArray(pair) && pair.length >= 2) {
      excludedPairs.add(makePairKey(String(pair[0]), String(pair[1])));
    } else if (pair && pair.a && pair.b) {
      excludedPairs.add(makePairKey(String(pair.a), String(pair.b)));
    }
  }

  // Index tutor history: load count per tutor & prior pairings count
  const tutorLoadMap = new Map();
  const priorPairCounts = new Map();
  for (const h of safeHistory) {
    if (!h) continue;
    const tId = String(h.tutorEnrolmentId || h.tutor_enrolment_id || h.tutorId || '');
    const lId = String(h.learnerEnrolmentId || h.learner_enrolment_id || h.learnerId || '');
    if (tId) {
      tutorLoadMap.set(tId, (tutorLoadMap.get(tId) || 0) + 1);
    }
    if (tId && lId) {
      const pk = makePairKey(tId, lId);
      priorPairCounts.set(pk, (priorPairCounts.get(pk) || 0) + 1);
    }
  }

  const priorityQueue = [];
  const checkInList = [];
  const eligibleTutors = [];

  for (const learner of safeRoster) {
    const id = getLearnerId(learner);
    if (!id) continue;

    const name = learner.fullName || learner.full_name || learner.name || learner.localAlias || id;
    const localAlias = learner.localAlias || learner.local_alias || name;
    const resp = responseById.get(id) || null;
    const cause = causeById.get(id) || null;
    const helpReq = helpMap.get(id) || null;
    const priorDiffs = priorDiffCount.get(id) || 0;
    const waitingDays =
      typeof learner.waitingDays === 'number'
        ? learner.waitingDays
        : waitingDaysById.get(id) || 0;

    const isMissing =
      !resp ||
      Boolean(resp.isMissing || resp.is_missing) ||
      resp.choice == null ||
      resp.choice === '';

    const isConfidenceHelp =
      resp && (resp.confidenceChoice === 'C' || resp.confidenceChoice === 'D');
    const hasHelpRequest = Boolean(helpReq || isConfidenceHelp);

    const hasCurrentDifficulty =
      Boolean(cause) || (!isMissing && resp.isCorrect === false);
    const hasDemonstrated =
      !isMissing &&
      resp.isCorrect === true &&
      !cause &&
      resp.explanationConfirmed !== false;

    // Missing evidence goes STRICTLY to checkInList (unless they explicitly asked for help or have a confirmed cause)
    if (isMissing && !hasCurrentDifficulty && !hasHelpRequest) {
      checkInList.push({
        enrolmentId: id,
        name,
        localAlias,
        status: 'missing_evidence',
        explanationKey: 'sathi.reason.missingEvidence',
        reasons: ['No response recorded yet — check in before assuming difficulty.'],
      });
      continue;
    }

    if (hasCurrentDifficulty || hasHelpRequest) {
      const reasons = [];
      let priorityRank = 4;
      let priorityTier = 'single_difficulty';
      let explanationKey = 'sathi.reason.singleDifficulty';

      const totalDifficultyCount = priorDiffs + (hasCurrentDifficulty ? 1 : 0);

      if (priorDiffs >= 1 && (hasCurrentDifficulty || hasHelpRequest)) {
        priorityRank = 1;
        priorityTier = 'repeated_difficulty';
        explanationKey = 'sathi.reason.repeatedDifficulty';
        reasons.push(`Confirmed difficulty across ${totalDifficultyCount} checks on this skill.`);
      } else if (hasHelpRequest) {
        priorityRank = 2;
        priorityTier = 'help_request';
        explanationKey = 'sathi.reason.helpRequest';
        reasons.push(
          isConfidenceHelp || helpReq?.source === 'confidence_poll'
            ? 'Signalled need for help on the confidence check.'
            : 'Explicitly requested support.'
        );
      } else if (waitingDays > 0) {
        priorityRank = 3;
        priorityTier = 'waiting_longest';
        explanationKey = 'sathi.reason.waitingLongest';
        reasons.push(`Waiting ${waitingDays} day(s) for guided practice on this skill.`);
      } else {
        priorityRank = 4;
        priorityTier = 'single_difficulty';
        explanationKey = 'sathi.reason.singleDifficulty';
        reasons.push('Confirmed misconception in today’s check.');
      }

      if (hasHelpRequest && priorityRank !== 2) {
        reasons.push('Also requested help.');
      }
      if (waitingDays > 0 && priorityRank !== 3) {
        reasons.push(`Waiting ${waitingDays} day(s) without support.`);
      }
      if (cause) {
        const causeLabel = cause.causeLabelEn || cause.cause_label_en || cause.label || cause.causeCode || cause.cause_code;
        if (causeLabel) {
          reasons.push(`Focus area: ${causeLabel}.`);
        }
      }

      priorityQueue.push({
        enrolmentId: id,
        name,
        localAlias,
        priorityRank,
        priorityTier,
        explanationKey,
        reasons,
        totalDifficultyCount,
        hasHelpRequest,
        waitingDays,
        causeCode: cause?.causeCode || cause?.cause_code || null,
        optedOut: safeOptOuts.has(id),
      });
      continue;
    }

    // Eligible peer supporter: demonstrated skill, did not opt out
    if (hasDemonstrated && !safeOptOuts.has(id)) {
      const priorLoad = tutorLoadMap.get(id) || 0;
      eligibleTutors.push({
        enrolmentId: id,
        name,
        localAlias,
        priorLoad,
        assignedThisSession: false,
      });
    }
  }

  // Deterministic priority sort
  priorityQueue.sort((a, b) => {
    if (a.priorityRank !== b.priorityRank) return a.priorityRank - b.priorityRank;
    if (b.totalDifficultyCount !== a.totalDifficultyCount) return b.totalDifficultyCount - a.totalDifficultyCount;
    if (a.hasHelpRequest !== b.hasHelpRequest) return a.hasHelpRequest ? -1 : 1;
    if (b.waitingDays !== a.waitingDays) return b.waitingDays - a.waitingDays;
    return a.enrolmentId.localeCompare(b.enrolmentId);
  });

  // Deterministic sort for checkInList
  checkInList.sort((a, b) => a.enrolmentId.localeCompare(b.enrolmentId));

  const suggestedPairs = [];
  const teacherLedGroup = [];

  for (const needy of priorityQueue) {
    if (needy.optedOut) {
      teacherLedGroup.push({
        enrolmentId: needy.enrolmentId,
        name: needy.name,
        localAlias: needy.localAlias,
        priorityTier: needy.priorityTier,
        stationType: 'teacher_led_worked_example',
        reasonKey: 'sathi.fallback.optedOut',
        reason: 'Opted out of peer pairing — include in the teacher-led guided worked-example group.',
      });
      continue;
    }

    // Filter available tutors respecting exclusions and maxTutorCount cap
    const candidates = eligibleTutors.filter((t) => {
      if (t.assignedThisSession) return false;
      if (t.enrolmentId === needy.enrolmentId) return false;
      if (t.priorLoad >= maxTutorCount) return false;
      if (excludedPairs.has(makePairKey(needy.enrolmentId, t.enrolmentId))) return false;
      return true;
    });

    if (candidates.length === 0) {
      teacherLedGroup.push({
        enrolmentId: needy.enrolmentId,
        name: needy.name,
        localAlias: needy.localAlias,
        priorityTier: needy.priorityTier,
        stationType: 'teacher_led_worked_example',
        reasonKey: 'sathi.fallback.noEligiblePeer',
        reason: 'No available peer partner within load or exclusion limits — guide in the teacher-led worked-example group.',
      });
      continue;
    }

    // Deterministic candidate ranking: prefer fresh partner (rotation), then lower tutoring load, then ID
    candidates.sort((a, b) => {
      const pairCountA = priorPairCounts.get(makePairKey(needy.enrolmentId, a.enrolmentId)) || 0;
      const pairCountB = priorPairCounts.get(makePairKey(needy.enrolmentId, b.enrolmentId)) || 0;
      if (pairCountA !== pairCountB) return pairCountA - pairCountB;
      if (a.priorLoad !== b.priorLoad) return a.priorLoad - b.priorLoad;
      return a.enrolmentId.localeCompare(b.enrolmentId);
    });

    const chosenTutor = candidates[0];
    chosenTutor.assignedThisSession = true;
    const pairedBeforeCount = priorPairCounts.get(makePairKey(needy.enrolmentId, chosenTutor.enrolmentId)) || 0;

    suggestedPairs.push({
      id: `pair-${needy.enrolmentId}-${chosenTutor.enrolmentId}`,
      skillId,
      learner: {
        enrolmentId: needy.enrolmentId,
        name: needy.name,
        localAlias: needy.localAlias,
        priorityTier: needy.priorityTier,
      },
      tutor: {
        enrolmentId: chosenTutor.enrolmentId,
        name: chosenTutor.name,
        localAlias: chosenTutor.localAlias,
        priorLoad: chosenTutor.priorLoad,
        loadAfter: chosenTutor.priorLoad + 1,
      },
      pairedBeforeCount,
      rotatedPartner: pairedBeforeCount === 0,
      reasonKey: pairedBeforeCount === 0 ? 'sathi.pairReasonFresh' : 'sathi.pairReasonLoadBalanced',
      reason:
        pairedBeforeCount === 0
          ? `${chosenTutor.name} demonstrated this skill today and is a fresh partner for ${needy.name} within the tutoring load cap.`
          : `${chosenTutor.name} demonstrated this skill today and is within the tutoring load cap to practise with ${needy.name}.`,
    });
  }

  return {
    skillId,
    priorityQueue,
    checkInList,
    suggestedPairs,
    teacherLedGroup,
    eligibleTutorCount: eligibleTutors.length,
    noPermanentLabels: true,
    summary: {
      needsSupportCount: priorityQueue.length,
      missingEvidenceCount: checkInList.length,
      pairedCount: suggestedPairs.length,
      teacherLedCount: teacherLedGroup.length,
    },
  };
}
