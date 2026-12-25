export class RepositoryError extends Error {
  constructor(code, status, message, details = null) {
    super(message || code);
    this.name = 'RepositoryError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

export const REPOSITORY_METHODS = [
  // Auth & directory
  'authenticateDemoUser',
  'getUserAuthContext',
  'lookupSchoolDirectory',
  'submitSchoolClaim',
  'approveSchoolClaimByOperator',
  'registerTeacher',
  'activateStudent',
  // School Admin
  'getSchoolOverview',
  'listSchoolClasses',
  'createClass',
  'updateClass',
  'archiveClass',
  'listSchoolTeachers',
  'reviewTeacherRequest',
  'listSchoolStudents',
  'enrolStudent',
  'updateStudent',
  'archiveEnrolment',
  'importStudentsCsv',
  'issueStudentInvitation',
  'listTermResults',
  'upsertTermResult',
  'listCredentials',
  'reissueCredential',
  'getIntegrationSettings',
  'updateIntegrationSettings',
  'listAuditEvents',
  // Teacher
  'listTeacherClasses',
  'getClassWorkspace',
  'listSessions',
  'createSession',
  'updateSession',
  'createQuestion',
  'recordResponses',
  'confirmCauses',
  'getSathiRecommendations',
  'savePeerActivity',
  'updatePeerActivity',
  'saveSkillReview',
  'getOfflinePack',
  'processSyncBatch',
  'pullChanges',
  // Student
  'getStudentOverview',
  'createCorrectionRequest',
  'listCorrectionRequests',
  'resolveCorrectionRequest',
  // Passport & Transfers
  'resolvePassportToken',
  'createTransferRequest',
  'listTransfers',
  'reviewTransferRequest',
  'redeemTransferGrant',
  // Demo
  'resetDemoData',
];

export function assertRepositoryContract(adapter) {
  for (const method of REPOSITORY_METHODS) {
    if (typeof adapter?.[method] !== 'function') {
      throw new Error(`Repository adapter is missing required method: ${method}`);
    }
  }
  return adapter;
}

export function computeParetoFromRecords({ totalRoster, responses, confirmedCauses, answerKey }) {
  const safeResponses = Array.isArray(responses) ? responses : [];
  const safeCauses = Array.isArray(confirmedCauses) ? confirmedCauses : [];

  const answered = safeResponses.filter((r) => !r.isMissing && r.choice);
  const answeredCount = answered.length;
  const missingCount = Math.max(0, Number(totalRoster || 0) - answeredCount);

  let correctCount = 0;
  let wrongCount = 0;
  const wrongEnrolmentIds = new Set();

  for (const r of answered) {
    if (answerKey && r.choice === answerKey) {
      correctCount += 1;
    } else if (answerKey) {
      wrongCount += 1;
      wrongEnrolmentIds.add(r.enrolmentId);
    }
  }

  if (wrongCount === 0) {
    return {
      totalRoster: Number(totalRoster || 0),
      answeredCount,
      missingCount,
      correctCount,
      wrongCount: 0,
      confirmedErrorCount: 0,
      unconfirmedWrongCount: 0,
      causes: [],
      topCauses: [],
      topCoveragePct: 0,
      reachesThreshold: false,
      thresholdPct: 80,
      hasZeroErrors: true,
    };
  }

  const byCause = new Map();
  const confirmedEnrolments = new Set();

  for (const c of safeCauses) {
    if (!wrongEnrolmentIds.has(c.enrolmentId)) continue;
    confirmedEnrolments.add(c.enrolmentId);
    const key = c.causeCode || 'other';
    if (!byCause.has(key)) {
      byCause.set(key, {
        causeCode: key,
        labelEn: c.causeLabelEn || key,
        labelNe: c.causeLabelNe || c.causeLabelEn || key,
        count: 0,
        enrolmentIds: [],
      });
    }
    const bucket = byCause.get(key);
    bucket.count += 1;
    bucket.enrolmentIds.push(c.enrolmentId);
  }

  const confirmedErrorCount = confirmedEnrolments.size;
  const unconfirmedWrongCount = Math.max(0, wrongCount - confirmedErrorCount);
  const denominator = confirmedErrorCount > 0 ? confirmedErrorCount : wrongCount;

  const sorted = [...byCause.values()].sort((a, b) => {
    if (b.count !== a.count) return b.count - a.count;
    return a.causeCode.localeCompare(b.causeCode);
  });

  let running = 0;
  const causes = sorted.map((item) => {
    running += item.count;
    const sharePct = denominator > 0 ? Math.round((item.count / denominator) * 1000) / 10 : 0;
    const cumulativePct = denominator > 0 ? Math.round((running / denominator) * 1000) / 10 : 0;
    return {
      ...item,
      sharePct,
      cumulativePct,
    };
  });

  const topCauses = [];
  let topCount = 0;
  for (const item of causes) {
    topCauses.push(item);
    topCount += item.count;
    if (denominator > 0 && (topCount / denominator) * 100 >= 80) {
      break;
    }
  }
  const topCoveragePct = denominator > 0 ? Math.round((topCount / denominator) * 1000) / 10 : 0;

  return {
    totalRoster: Number(totalRoster || 0),
    answeredCount,
    missingCount,
    correctCount,
    wrongCount,
    confirmedErrorCount,
    unconfirmedWrongCount,
    causes,
    topCauses,
    topCoveragePct,
    reachesThreshold: topCoveragePct >= 80,
    thresholdPct: 80,
    hasZeroErrors: false,
  };
}

export function computeSathiRecommendations({
  enrolments,
  responses,
  confirmedCauses,
  existingActivities,
  answerKey,
  options = {},
}) {
  const excludedPairs = new Set(
    (options.excludedPairs || []).map((pair) => [pair[0], pair[1]].sort().join('::'))
  );
  const optedOutIds = new Set(options.optedOutEnrolmentIds || []);
  const explicitHelpIds = new Set(options.helpRequestIds || []);
  const verifiedTutorIds = Array.isArray(options.verifiedTutorEnrolmentIds)
    ? new Set(options.verifiedTutorEnrolmentIds)
    : null;
  const maxTutorLoad = Number(options.maxTutorLoad ?? 2);

  const responseByEnrolment = new Map();
  for (const r of responses || []) {
    responseByEnrolment.set(r.enrolmentId, r);
  }
  const causeByEnrolment = new Map();
  for (const c of confirmedCauses || []) {
    causeByEnrolment.set(c.enrolmentId, c);
  }

  const recentPartnerMap = new Map();
  const tutorLoadMap = new Map();
  for (const act of existingActivities || []) {
    if (act.tutorEnrolmentId && act.status !== 'opted_out') {
      tutorLoadMap.set(act.tutorEnrolmentId, (tutorLoadMap.get(act.tutorEnrolmentId) || 0) + 1);
      const key = [act.tutorEnrolmentId, act.learnerEnrolmentId].sort().join('::');
      recentPartnerMap.set(key, (recentPartnerMap.get(key) || 0) + 1);
    }
  }

  const priorityQueue = [];
  const checkInList = [];
  const tutorPool = [];

  for (const enrol of enrolments || []) {
    if (enrol.status !== 'active') continue;
    const resp = responseByEnrolment.get(enrol.id);
    const explicitlyRequestedHelp = explicitHelpIds.has(enrol.id);

    // Understanding checks (answerKey == null): NEVER treat B/C as failure or A as competence.
    // Only confirmed explicit help requests enter priorityQueue; verified tutors come strictly from verifiedTutorIds.
    if (!answerKey) {
      if (explicitlyRequestedHelp) {
        priorityQueue.push({
          enrolmentId: enrol.id,
          learnerId: enrol.learnerId,
          localAlias: enrol.localAlias,
          fullName: enrol.fullName,
          choice: resp?.choice || 'D',
          causeCode: 'requested_help',
          causeLabelEn: 'Requested individual help',
          priorityScore: 35,
          optedOut: optedOutIds.has(enrol.id),
        });
      } else if (verifiedTutorIds && verifiedTutorIds.has(enrol.id) && !optedOutIds.has(enrol.id)) {
        tutorPool.push({
          enrolmentId: enrol.id,
          learnerId: enrol.learnerId,
          localAlias: enrol.localAlias,
          fullName: enrol.fullName,
          currentLoad: tutorLoadMap.get(enrol.id) || 0,
        });
      } else if (!resp || resp.isMissing || !resp.choice) {
        checkInList.push({
          enrolmentId: enrol.id,
          learnerId: enrol.learnerId,
          localAlias: enrol.localAlias,
          fullName: enrol.fullName,
          reason: 'Not captured yet — check in gently in person.',
        });
      }
      continue;
    }

    if (!resp || resp.isMissing || !resp.choice) {
      if (explicitlyRequestedHelp) {
        priorityQueue.push({
          enrolmentId: enrol.id,
          learnerId: enrol.learnerId,
          localAlias: enrol.localAlias,
          fullName: enrol.fullName,
          choice: null,
          causeCode: 'requested_help',
          causeLabelEn: 'Requested individual help',
          priorityScore: 25,
          optedOut: optedOutIds.has(enrol.id),
        });
      } else {
        checkInList.push({
          enrolmentId: enrol.id,
          learnerId: enrol.learnerId,
          localAlias: enrol.localAlias,
          fullName: enrol.fullName,
          reason: 'Missing response evidence — check in privately before pairing.',
        });
      }
      continue;
    }

    if (resp.choice === answerKey && !explicitlyRequestedHelp) {
      if (!optedOutIds.has(enrol.id)) {
        tutorPool.push({
          enrolmentId: enrol.id,
          learnerId: enrol.learnerId,
          localAlias: enrol.localAlias,
          fullName: enrol.fullName,
          currentLoad: tutorLoadMap.get(enrol.id) || 0,
        });
      }
    } else {
      const cause = causeByEnrolment.get(enrol.id);
      const priorityScore =
        (explicitlyRequestedHelp ? 35 : 0) +
        (cause?.causeCode === 'equivalent_fractions' ? 30 : 20) +
        (resp.evidenceType === 'private' ? 10 : 0);
      priorityQueue.push({
        enrolmentId: enrol.id,
        learnerId: enrol.learnerId,
        localAlias: enrol.localAlias,
        fullName: enrol.fullName,
        choice: resp.choice,
        causeCode: cause?.causeCode || (explicitlyRequestedHelp ? 'requested_help' : 'unconfirmed'),
        causeLabelEn:
          cause?.causeLabelEn ||
          (explicitlyRequestedHelp ? 'Requested help' : 'Needs teacher check'),
        priorityScore,
        optedOut: optedOutIds.has(enrol.id),
      });
    }
  }

  priorityQueue.sort((a, b) => {
    if (b.priorityScore !== a.priorityScore) return b.priorityScore - a.priorityScore;
    return a.localAlias.localeCompare(b.localAlias);
  });

  const usedTutorSessionLoad = new Map();
  const suggestedPairs = [];
  const teacherLedGroup = [];

  for (const needer of priorityQueue) {
    if (needer.optedOut) {
      teacherLedGroup.push({
        ...needer,
        activityType: 'teacher_group',
        reason: 'Student opted out of peer pairing — include in teacher-led worked example station.',
      });
      continue;
    }

    const candidates = tutorPool
      .filter((t) => {
        if (t.enrolmentId === needer.enrolmentId) return false;
        const totalLoad = t.currentLoad + (usedTutorSessionLoad.get(t.enrolmentId) || 0);
        if (totalLoad >= maxTutorLoad) return false;
        const pairKey = [t.enrolmentId, needer.enrolmentId].sort().join('::');
        if (excludedPairs.has(pairKey)) return false;
        return true;
      })
      .sort((a, b) => {
        const loadA = a.currentLoad + (usedTutorSessionLoad.get(a.enrolmentId) || 0);
        const loadB = b.currentLoad + (usedTutorSessionLoad.get(b.enrolmentId) || 0);
        const repeatA = recentPartnerMap.get([a.enrolmentId, needer.enrolmentId].sort().join('::')) || 0;
        const repeatB = recentPartnerMap.get([b.enrolmentId, needer.enrolmentId].sort().join('::')) || 0;
        if (repeatA !== repeatB) return repeatA - repeatB;
        if (loadA !== loadB) return loadA - loadB;
        return a.localAlias.localeCompare(b.localAlias);
      });

    if (candidates.length === 0) {
      teacherLedGroup.push({
        ...needer,
        activityType: 'teacher_group',
        reason: 'No available peer partner within load cap — assign to guided teacher-led group.',
      });
      continue;
    }

    const chosen = candidates[0];
    usedTutorSessionLoad.set(chosen.enrolmentId, (usedTutorSessionLoad.get(chosen.enrolmentId) || 0) + 1);
    suggestedPairs.push({
      activityType: 'pair',
      learnerEnrolmentId: needer.enrolmentId,
      learnerName: needer.fullName,
      learnerAlias: needer.localAlias,
      tutorEnrolmentId: chosen.enrolmentId,
      tutorName: chosen.fullName,
      tutorAlias: chosen.localAlias,
      causeCode: needer.causeCode,
      explanationReason: `Matched for this task only: ${chosen.localAlias} demonstrated this skill today with light tutoring load (${chosen.currentLoad}/${maxTutorLoad}), while ${needer.localAlias} is practising ${needer.causeLabelEn}.`,
    });
  }

  return {
    priorityQueue,
    checkInList,
    suggestedPairs,
    teacherLedGroup,
    noPermanentLabels: true,
  };
}

export function buildScopedTransferSnapshot({ learner, sourceSchool, skillReviews, termResults, selectedFields }) {
  const allowed = new Set(
    Array.isArray(selectedFields) && selectedFields.length > 0
      ? selectedFields
      : ['learner_ref', 'full_name', 'skill_reviews', 'term_results']
  );

  // Peer histories and raw classroom confidence polls are STRICTLY excluded from transfer snapshots.
  const snapshot = {
    sourceSchoolId: sourceSchool.id,
    sourceSchoolName: sourceSchool.name,
    selectedFields: [...allowed],
    learnerId: learner.id,
    learnerRef: learner.learnerRef,
    fullName: allowed.has('full_name') ? learner.fullName : undefined,
    birthYear: allowed.has('birth_year') ? learner.birthYear : undefined,
    skillReviews: allowed.has('skill_reviews')
      ? (skillReviews || []).map((sr) => ({
          skillId: sr.skillId,
          status: sr.status,
          strengthEn: sr.strengthEn,
          strengthNe: sr.strengthNe,
          evidenceEn: sr.evidenceEn,
          evidenceNe: sr.evidenceNe,
          nextStepEn: sr.nextStepEn,
          nextStepNe: sr.nextStepNe,
          nextCheckDate: sr.nextCheckDate,
          updatedAt: sr.updatedAt,
          provenanceSchoolName: sourceSchool.name,
        }))
      : [],
    termResults: allowed.has('term_results')
      ? (termResults || [])
          .filter((tr) => tr.verificationStatus === 'verified')
          .map((tr) => ({
            academicYear: tr.academicYear,
            termName: tr.termName,
            subjectName: tr.subjectName,
            marksObtained: tr.marksObtained,
            maxMarks: tr.maxMarks,
            sourceType: tr.sourceType,
            verificationStatus: tr.verificationStatus,
          }))
      : [],
  };

  return snapshot;
}
