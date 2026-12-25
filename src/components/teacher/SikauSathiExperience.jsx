'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeftRight,
  Award,
  CheckCircle2,
  Clock,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Users,
} from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import { useTeacherWorkspace } from '@/components/teacher/TeacherWorkspaceContext';

function initials(name) {
  const parts = String(name || 'S').trim().split(/\s+/);
  return (parts[0]?.[0] || '') + (parts[1]?.[0] || '');
}

export default function SikauSathiExperience({
  initialSessionId = '',
  onNavigateEmbedded = null,
}) {
  const { lang } = useI18n();
  const isNe = lang === 'ne';
  const {
    workspace,
    computeSathi,
    savePeerActivity,
    updatePeerActivity,
    saveSkillReview,
  } = useTeacherWorkspace();

  const sessions = useMemo(() => workspace?.sessions || [], [workspace]);
  const skills = useMemo(() => workspace?.skills || [], [workspace]);
  const roster = useMemo(() => workspace?.roster || [], [workspace]);
  const skillReviews = useMemo(() => workspace?.skillReviews || [], [workspace]);

  const [selectedSessionId, setSelectedSessionId] = useState(initialSessionId || '');
  const [selectedSkillId, setSelectedSkillId] = useState(skills[0]?.id || 'skill-frac-equiv');
  const [plan, setPlan] = useState(null);
  const [excludedPairs, setExcludedPairs] = useState([]);
  const [loadingPlan, setLoadingPlan] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  // Classroom 5-minute activity timer
  const [timerSeconds, setTimerSeconds] = useState(300);
  const [timerRunning, setTimerRunning] = useState(false);

  // Manual group creation form
  const [showManualGroup, setShowManualGroup] = useState(false);
  const [manualLearnerId, setManualLearnerId] = useState('');
  const [manualTutorId, setManualTutorId] = useState('');

  // Follow-up reassessment state
  const [retestChoice, setRetestChoice] = useState('D');
  const [retestLearnerId, setRetestLearnerId] = useState('');

  useEffect(() => {
    if (initialSessionId && sessions.some((s) => s.id === initialSessionId)) {
      setSelectedSessionId(initialSessionId);
      return;
    }
    setSelectedSessionId((prev) => {
      if (prev && sessions.some((s) => s.id === prev)) return prev;
      const uLive = sessions.find((s) => s.sessionType === 'understanding_check' && s.mode === 'live');
      if (uLive) return uLive.id;
      return sessions[0]?.id || '';
    });
  }, [initialSessionId, sessions]);

  useEffect(() => {
    if (!timerRunning) return;
    const id = setInterval(() => {
      setTimerSeconds((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [timerRunning]);

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === selectedSessionId) || sessions[0] || null,
    [sessions, selectedSessionId]
  );

  const activeSkill = useMemo(
    () => skills.find((s) => s.id === (selectedSkillId || activeSession?.skillId)) || skills[0] || null,
    [skills, selectedSkillId, activeSession]
  );

  const rosterById = useMemo(() => {
    const m = new Map();
    for (const r of roster) m.set(r.id, r);
    return m;
  }, [roster]);

  const loadPlan = useCallback(
    async (opts = {}) => {
      if (!activeSession?.id) return;
      setLoadingPlan(true);
      try {
        const res = await computeSathi(activeSession.id, opts.skillId || selectedSkillId, {
          excludedPairs: opts.excludedPairs ?? excludedPairs,
        });
        setPlan(res);
      } catch (err) {
        setStatusMsg(err?.message || 'Could not suggest pairs.');
      } finally {
        setLoadingPlan(false);
      }
    },
    [activeSession?.id, computeSathi, selectedSkillId, excludedPairs]
  );

  useEffect(() => {
    if (activeSession?.id) {
      loadPlan();
    }
  }, [activeSession?.id, loadPlan]);

  const suggestedPairs = useMemo(() => plan?.suggestedPairs || [], [plan]);
  const teacherLedGroup = useMemo(() => plan?.teacherLedGroup || [], [plan]);
  const checkInList = useMemo(() => plan?.checkInList || [], [plan]);
  const savedActivities = activeSession?.peerActivities || plan?.savedActivities || [];

  // Derive Section 1 (Students requiring support) and Section 2 (Students available to help)
  const studentsRequiringSupport = useMemo(() => {
    const map = new Map();
    for (const p of suggestedPairs) {
      map.set(p.learnerEnrolmentId, {
        enrolmentId: p.learnerEnrolmentId,
        name: p.learnerName,
        reason: p.explanationReason,
      });
    }
    for (const t of teacherLedGroup) {
      map.set(t.enrolmentId, {
        enrolmentId: t.enrolmentId,
        name: t.fullName,
        reason: t.reason,
      });
    }
    return Array.from(map.values());
  }, [suggestedPairs, teacherLedGroup]);

  const studentsAvailableToHelp = useMemo(() => {
    const pairedHelpers = new Map();
    for (const p of suggestedPairs) {
      if (p.tutorEnrolmentId) {
        pairedHelpers.set(p.tutorEnrolmentId, {
          enrolmentId: p.tutorEnrolmentId,
          name: p.tutorName,
          source: isNe ? 'सीप प्रदर्शन गरेको' : 'Demonstrated skill',
        });
      }
    }
    for (const rev of skillReviews) {
      if (rev.status === 'demonstrated' && (!activeSkill || rev.skillId === activeSkill.id)) {
        const match = roster.find((r) => r.learnerId === rev.learnerId);
        if (match && !pairedHelpers.has(match.id)) {
          pairedHelpers.set(match.id, {
            enrolmentId: match.id,
            name: match.fullName,
            source: isNe ? 'सीप प्रदर्शन गरेको' : 'Demonstrated skill',
          });
        }
      }
    }
    return Array.from(pairedHelpers.values());
  }, [suggestedPairs, skillReviews, activeSkill, roster, isNe]);

  const handleChangePair = async (tutorId, learnerId) => {
    const nextExcluded = [...excludedPairs, [tutorId, learnerId]];
    setExcludedPairs(nextExcluded);
    await loadPlan({ excludedPairs: nextExcluded });
    setStatusMsg(isNe ? 'नयाँ जोडी सुझाव निकालियो।' : 'Suggested an alternative helper.');
  };

  const handleStartPairActivity = async (pair) => {
    await savePeerActivity({
      sessionId: activeSession.id,
      skillId: activeSkill?.id || 'skill-frac-equiv',
      activityType: pair.tutorEnrolmentId ? 'pair' : 'teacher_group',
      tutorEnrolmentId: pair.tutorEnrolmentId || null,
      learnerEnrolmentId: pair.learnerEnrolmentId,
      explanationReason: pair.explanationReason || 'Peer learning activity',
      status: 'started',
    });
    setTimerSeconds(300);
    setTimerRunning(true);
    setStatusMsg(isNe ? '५ मिनेटको साथी सिकाइ सुरु भयो।' : '5-minute peer activity started.');
    await loadPlan();
  };

  const handleCreateManualGroup = async (e) => {
    e.preventDefault();
    if (!manualLearnerId || !activeSession?.id) return;
    await savePeerActivity({
      sessionId: activeSession.id,
      skillId: activeSkill?.id || 'skill-frac-equiv',
      activityType: manualTutorId ? 'pair' : 'teacher_group',
      tutorEnrolmentId: manualTutorId || null,
      learnerEnrolmentId: manualLearnerId,
      explanationReason: 'Teacher-created group',
      status: 'started',
      teacherEdited: true,
    });
    setShowManualGroup(false);
    setManualLearnerId('');
    setManualTutorId('');
    setStatusMsg(isNe ? 'समूह सुरक्षित गरियो।' : 'Group assignment saved.');
    await loadPlan();
  };

  const handleQuickFollowUpReview = async (e) => {
    e.preventDefault();
    const targetEnrol =
      rosterById.get(retestLearnerId) ||
      roster.find((r) => String(r.fullName || '').toLowerCase().includes('asha')) ||
      roster[0];
    if (!targetEnrol) return;
    const passed = retestChoice === 'D';
    await saveSkillReview({
      learnerId: targetEnrol.learnerId,
      enrolmentId: targetEnrol.id,
      skillId: activeSkill?.id || 'skill-frac-equiv',
      sessionId: activeSession?.id || null,
      status: passed ? 'practising' : 'not_checked',
      strengthEn: 'Explains fraction ideas with folded paper strips.',
      evidenceEn: `Independent reassessment after peer learning: answered ${retestChoice} on 1/2 + 1/6.`,
      nextStepEn: passed
        ? 'Check 1/2 + 1/8 = 5/8 independently next week.'
        : 'Continue guided paper-strip practice with teacher.',
      nextCheckDate: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
    });
    setStatusMsg(
      isNe
        ? `${targetEnrol.fullName} को स्वतन्त्र पुनः जाँच सुरक्षित गरियो।`
        : `Saved independent reassessment for ${targetEnrol.fullName}.`
    );
  };

  const mins = String(Math.floor(timerSeconds / 60)).padStart(2, '0');
  const secs = String(timerSeconds % 60).padStart(2, '0');

  return (
    <div className="space-y-5 max-w-5xl">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-[#161736] dark:text-white flex items-center gap-2">
            <Users className="w-6 h-6 text-[#6941D9] dark:text-[#8B5CF6]" aria-hidden="true" />
            <span>{isNe ? 'सिकाऔँ साथी — साथी सिकाइ' : 'Sikau Sathi — Peer Learning'}</span>
          </h1>
          <p className="text-xs sm:text-sm text-[#59627A] dark:text-[#B8C1E0]">
            {isNe
              ? 'सीपमा आधारित जोडी सुझाव। एक विषयमा सहयोग गर्ने विद्यार्थीले अर्को विषयमा सहयोग लिन पनि सक्छन्।'
              : 'Skill-based matching without permanent labels — learners can help in one skill and receive support in another.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => loadPlan()}
          disabled={loadingPlan}
          className="min-h-[42px] px-4 rounded-xl bg-gradient-to-r from-[#9333EA] via-[#4F46E5] to-[#2563EB] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 self-start cursor-pointer shadow-sm"
        >
          <RefreshCw className={`w-4 h-4 ${loadingPlan ? 'animate-spin' : ''}`} aria-hidden="true" />
          {isNe ? 'जोडी सुझाव दिनुहोस्' : 'Suggest Pairs'}
        </button>
      </div>

      {/* Controls: Session, Skill, Activity Timer */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="md:col-span-2 rounded-2xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] p-4 flex flex-col sm:flex-row gap-3">
          <label className="flex-1 block space-y-1">
            <span className="text-xs font-bold text-[#59627A] dark:text-[#B8C1E0]">
              {isNe ? 'कक्षा जाँच / पाठ' : 'Classroom Check'}
            </span>
            <select
              value={selectedSessionId}
              onChange={(e) => setSelectedSessionId(e.target.value)}
              className="w-full min-h-[40px] rounded-xl border border-[#E2E6F8] dark:border-[#252E63] bg-[#F7F8FF] dark:bg-[#0D1235] px-2.5 text-xs sm:text-sm font-semibold"
            >
              {sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title}
                </option>
              ))}
            </select>
          </label>
          <label className="flex-1 block space-y-1">
            <span className="text-xs font-bold text-[#59627A] dark:text-[#B8C1E0]">
              {isNe ? 'सीप / विषय' : 'Selected Skill'}
            </span>
            <select
              value={selectedSkillId}
              onChange={(e) => {
                setSelectedSkillId(e.target.value);
                loadPlan({ skillId: e.target.value });
              }}
              className="w-full min-h-[40px] rounded-xl border border-[#E2E6F8] dark:border-[#252E63] bg-[#F7F8FF] dark:bg-[#0D1235] px-2.5 text-xs sm:text-sm font-semibold"
            >
              {skills.map((sk) => (
                <option key={sk.id} value={sk.id}>
                  {isNe ? sk.titleNe || sk.titleEn : sk.titleEn}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="rounded-2xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] p-4 flex items-center justify-between gap-2">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wide text-[#59627A] dark:text-[#B8C1E0] flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-[#6941D9] dark:text-[#22D3EE]" aria-hidden="true" />
              {isNe ? 'अभ्यास समय' : 'Activity Timer'}
            </div>
            <div className="text-2xl font-extrabold font-mono text-[#161736] dark:text-white">
              {mins}:{secs}
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setTimerRunning((r) => !r)}
              aria-label={timerRunning ? 'Pause timer' : 'Start timer'}
              className="min-h-[40px] min-w-[40px] rounded-xl bg-gradient-to-r from-[#9333EA] to-[#2563EB] text-white flex items-center justify-center cursor-pointer"
            >
              {timerRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => {
                setTimerRunning(false);
                setTimerSeconds(300);
              }}
              aria-label="Reset timer"
              className="min-h-[40px] min-w-[40px] rounded-xl border border-[#E2E6F8] dark:border-[#252E63] flex items-center justify-center cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {statusMsg ? (
        <div role="status" className="rounded-xl border border-[#6941D9]/30 dark:border-[#8B5CF6]/40 bg-[#6941D9]/8 dark:bg-[#8B5CF6]/15 px-4 py-2.5 text-xs sm:text-sm font-semibold">
          {statusMsg}
        </div>
      ) : null}

      {/* Concrete Activity Prompt */}
      {activeSkill ? (
        <section className="rounded-2xl border border-[#6941D9]/25 dark:border-[#8B5CF6]/35 bg-[#6941D9]/6 dark:bg-[#111638] p-4 space-y-1">
          <div className="text-xs font-extrabold uppercase tracking-wide text-[#6941D9] dark:text-[#22D3EE]">
            {isNe ? 'सुझाइएको ५ मिनेटको अभ्यास' : 'Suggested 5-Minute Learning Activity'}
          </div>
          <p className="text-sm font-bold text-[#161736] dark:text-white m-0">
            {isNe ? activeSkill.workedActivityNe || activeSkill.workedActivityEn : activeSkill.workedActivityEn}
          </p>
        </section>
      ) : null}

      {/* Two Summary Lists: Section 1 (Requiring Support) & Section 2 (Available to Help) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <section className="rounded-2xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] p-4 space-y-2.5">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#59627A] dark:text-[#B8C1E0]">
            {isNe ? '१. सहयोग आवश्यक विद्यार्थी (गोप्य)' : '1. Students Requiring Support (Private)'}
          </h2>
          {studentsRequiringSupport.length === 0 ? (
            <p className="text-xs text-[#59627A] dark:text-[#B8C1E0]">
              {isNe ? 'अहिले सहयोग अनुरोध गर्ने विद्यार्थी छैनन्।' : 'No students requesting support for this check.'}
            </p>
          ) : (
            <ul className="space-y-1.5 text-xs">
              {studentsRequiringSupport.map((st) => (
                <li key={st.enrolmentId} className="rounded-xl bg-[#F7F8FF] dark:bg-[#0D1235] px-3 py-2 border border-[#E2E6F8] dark:border-[#252E63]">
                  <div className="font-bold text-[#161736] dark:text-white">{st.name}</div>
                  <div className="text-[#59627A] dark:text-[#B8C1E0]">{st.reason}</div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-2xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] p-4 space-y-2.5">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#59627A] dark:text-[#B8C1E0]">
            {isNe ? '२. सहयोग गर्न तयार विद्यार्थी' : '2. Students Available to Help'}
          </h2>
          {studentsAvailableToHelp.length === 0 ? (
            <p className="text-xs text-[#59627A] dark:text-[#B8C1E0]">
              {isNe ? 'यस सीपमा शिक्षक-नेतृत्व समूह उपयुक्त हुन्छ।' : 'Teacher-led group recommended for this skill right now.'}
            </p>
          ) : (
            <ul className="space-y-1.5 text-xs">
              {studentsAvailableToHelp.map((hlp) => (
                <li key={hlp.enrolmentId} className="rounded-xl bg-emerald-50/70 dark:bg-emerald-950/25 px-3 py-2 border border-emerald-200 dark:border-emerald-800/60 flex items-center justify-between gap-2">
                  <span className="font-bold text-[#161736] dark:text-white">{hlp.name}</span>
                  <span className="text-emerald-800 dark:text-[#34D399] font-semibold">{hlp.source}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Section 3: Suggested Learning Pairs */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#59627A] dark:text-[#B8C1E0]">
            {isNe ? '३. सुझाइएका सिकाइ जोडी र समूह' : '3. Suggested Learning Pairs & Teacher-Led Groups'}
          </h2>
          <button
            type="button"
            onClick={() => setShowManualGroup((v) => !v)}
            className="text-xs font-bold text-[#6941D9] dark:text-[#22D3EE] inline-flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            {isNe ? 'समूह बनाउनुहोस्' : 'Create Group'}
          </button>
        </div>

        {showManualGroup ? (
          <form
            onSubmit={handleCreateManualGroup}
            className="rounded-2xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end"
          >
            <label className="block space-y-1">
              <span className="text-xs font-bold">{isNe ? 'अभ्यास गर्ने विद्यार्थी' : 'Learner needing practice'}</span>
              <select
                required
                value={manualLearnerId}
                onChange={(e) => setManualLearnerId(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-[#E2E6F8] dark:border-[#252E63] bg-[#F7F8FF] dark:bg-[#0D1235] px-2.5 text-xs"
              >
                <option value="">{isNe ? 'छान्नुहोस्...' : 'Select learner...'}</option>
                {roster.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.fullName} ({r.localAlias})
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-bold">{isNe ? 'सहयोगी साथी वा शिक्षक समूह' : 'Helper peer or Teacher-led Group'}</span>
              <select
                value={manualTutorId}
                onChange={(e) => setManualTutorId(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-[#E2E6F8] dark:border-[#252E63] bg-[#F7F8FF] dark:bg-[#0D1235] px-2.5 text-xs"
              >
                <option value="">{isNe ? 'शिक्षक-नेतृत्व समूह' : 'Teacher-led Group'}</option>
                {roster
                  .filter((r) => r.id !== manualLearnerId)
                  .map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.fullName} ({r.localAlias})
                    </option>
                  ))}
              </select>
            </label>
            <button
              type="submit"
              className="min-h-[40px] px-4 rounded-xl bg-gradient-to-r from-[#9333EA] to-[#2563EB] text-white text-xs font-bold cursor-pointer"
            >
              {isNe ? 'सुरक्षित गर्नुहोस्' : 'Save Group'}
            </button>
          </form>
        ) : null}

        {suggestedPairs.length === 0 && teacherLedGroup.length === 0 ? (
          <div className="rounded-2xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] p-5 text-sm text-[#59627A] dark:text-[#B8C1E0]">
            {isNe
              ? 'अहिले स्वचालित जोडी सुझाव छैन। आवश्यकता अनुसार माथि "समूह बनाउनुहोस्" प्रयोग गर्नुहोस्।'
              : 'No automatic pairs suggested right now. Use Create Group above if needed.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {suggestedPairs.map((pair) => (
              <div
                key={pair.learnerEnrolmentId}
                className="rounded-2xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex-1 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 p-3 text-center">
                    <div className="w-9 h-9 mx-auto rounded-full bg-emerald-600 dark:bg-[#34D399] text-white dark:text-[#080B27] font-extrabold text-xs flex items-center justify-center mb-1">
                      {initials(pair.tutorName)}
                    </div>
                    <div className="font-bold text-sm text-[#161736] dark:text-white truncate">
                      {pair.tutorName}
                    </div>
                    <div className="text-[11px] font-semibold text-emerald-700 dark:text-[#34D399]">
                      {isNe ? 'बुझाउन सक्ने' : 'Can explain'}
                    </div>
                  </div>
                  <ArrowLeftRight className="w-5 h-5 text-[#6941D9] dark:text-[#22D3EE] shrink-0" aria-hidden="true" />
                  <div className="flex-1 rounded-xl bg-[#6941D9]/8 dark:bg-[#8B5CF6]/15 p-3 text-center">
                    <div className="w-9 h-9 mx-auto rounded-full bg-gradient-to-br from-[#9333EA] to-[#2563EB] text-white font-extrabold text-xs flex items-center justify-center mb-1">
                      {initials(pair.learnerName)}
                    </div>
                    <div className="font-bold text-sm text-[#161736] dark:text-white truncate">
                      {pair.learnerName}
                    </div>
                    <div className="text-[11px] font-semibold text-[#6941D9] dark:text-[#C4B5FD]">
                      {isNe ? 'अभ्यास गर्ने' : 'Practising'}
                    </div>
                  </div>
                </div>

                <p className="text-xs text-[#59627A] dark:text-[#B8C1E0] m-0">
                  <strong className="text-[#161736] dark:text-white">
                    {isNe ? 'निजी कारण:' : 'Private note:'}
                  </strong>{' '}
                  {pair.explanationReason}
                </p>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => handleChangePair(pair.tutorEnrolmentId, pair.learnerEnrolmentId)}
                    className="flex-1 min-h-[40px] px-3 rounded-xl border border-[#E2E6F8] dark:border-[#252E63] text-xs font-bold cursor-pointer"
                  >
                    {isNe ? 'जोडी बदल्नुहोस्' : 'Change Pair'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStartPairActivity(pair)}
                    className="flex-1 min-h-[40px] px-3 rounded-xl bg-gradient-to-r from-[#9333EA] via-[#4F46E5] to-[#2563EB] text-white text-xs font-bold cursor-pointer"
                  >
                    {isNe ? 'अभ्यास सुरु गर्नुहोस्' : 'Start Activity'}
                  </button>
                </div>
              </div>
            ))}

            {teacherLedGroup.map((learner) => (
              <div
                key={learner.enrolmentId}
                className="rounded-2xl border border-amber-300 dark:border-amber-700 bg-amber-50/50 dark:bg-amber-950/20 p-4 space-y-2"
              >
                <div className="text-xs font-extrabold uppercase text-amber-900 dark:text-[#FBBF24]">
                  {isNe ? 'शिक्षक-नेतृत्व समूह' : 'Teacher-Led Group'}
                </div>
                <div className="font-bold text-sm text-[#161736] dark:text-white">
                  {learner.fullName} ({learner.localAlias})
                </div>
                <p className="text-xs text-[#59627A] dark:text-[#B8C1E0] m-0">{learner.reason}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Active / Completed Activities */}
      {savedActivities.length > 0 ? (
        <section className="rounded-2xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] p-4 space-y-2.5">
          <h2 className="text-xs font-extrabold uppercase tracking-wide text-[#59627A] dark:text-[#B8C1E0]">
            {isNe ? 'सक्रिय र सम्पन्न गतिविधिहरू' : 'Active & Completed Activities'}
          </h2>
          <div className="divide-y divide-[#E2E6F8] dark:divide-[#252E63]">
            {savedActivities.map((act) => {
              const l = rosterById.get(act.learnerEnrolmentId);
              const t = act.tutorEnrolmentId ? rosterById.get(act.tutorEnrolmentId) : null;
              return (
                <div key={act.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
                  <div>
                    <span className="font-bold">{l?.fullName || act.learnerEnrolmentId}</span>
                    {t ? ` ←→ ${t.fullName}` : ` (${isNe ? 'शिक्षक समूह' : 'Teacher-led Group'})`}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-[#F7F8FF] dark:bg-[#18204D]">
                      {act.status}
                    </span>
                    {act.status !== 'completed' ? (
                      <button
                        type="button"
                        onClick={() => updatePeerActivity(act.id, { action: 'finish' })}
                        className="px-3 py-1 rounded-lg bg-gradient-to-r from-[#9333EA] to-[#2563EB] text-white text-xs font-bold cursor-pointer"
                      >
                        {isNe ? 'अभ्यास पूरा गर्नुहोस्' : 'Complete Activity'}
                      </button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      {checkInList.length > 0 ? (
        <details className="rounded-2xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] p-4">
          <summary className="text-xs font-extrabold uppercase tracking-wide text-[#59627A] dark:text-[#B8C1E0] cursor-pointer">
            {isNe
              ? `सम्पर्क गर्नुपर्ने विद्यार्थी (${checkInList.length} — रेकर्ड नभएको)`
              : `Not Yet Captured (${checkInList.length} learners)`}
          </summary>
          <div className="pt-3 flex flex-wrap gap-2">
            {checkInList.map((c) => (
              <span
                key={c.enrolmentId}
                className="px-2.5 py-1 rounded-lg bg-[#F7F8FF] dark:bg-[#0D1235] border border-[#E2E6F8] dark:border-[#252E63] text-xs font-semibold"
              >
                {c.fullName} ({c.localAlias})
              </span>
            ))}
          </div>
        </details>
      ) : null}

      {/* Independent Reassessment */}
      <form
        onSubmit={handleQuickFollowUpReview}
        className="rounded-2xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] p-5 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-extrabold text-[#161736] dark:text-white flex items-center gap-2 m-0">
              <CheckCircle2 className="w-5 h-5 text-[#059669] dark:text-[#34D399]" aria-hidden="true" />
              <span>{isNe ? 'स्वतन्त्र पुनः मूल्याङ्कन र प्रगति समीक्षा' : 'Independent Reassessment'}</span>
            </h2>
            <p className="text-xs text-[#59627A] dark:text-[#B8C1E0] m-0 mt-0.5">
              {isNe
                ? 'अभ्यासपछि विद्यार्थीले आफैँ हल गरेको जाँच (जस्तै: १/२ + १/६ = ?) सुरक्षित गरी ई-पासपोर्ट अद्यावधिक गर्नुहोस्।'
                : 'Verify what the learner can solve alone (e.g. 1/2 + 1/6 = ?) and save a dated review to their E-Passport.'}
            </p>
          </div>
          {onNavigateEmbedded ? (
            <button
              type="button"
              onClick={() => onNavigateEmbedded('passports')}
              className="min-h-[38px] px-3 rounded-xl border border-[#E2E6F8] dark:border-[#252E63] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Award className="w-4 h-4 text-[#6941D9] dark:text-[#22D3EE]" aria-hidden="true" />
              {isNe ? 'पूरा ई-पासपोर्ट खोल्नुहोस्' : 'Open full E-Passport'}
            </button>
          ) : (
            <Link
              href="/teacher/passports/"
              className="min-h-[38px] px-3 rounded-xl border border-[#E2E6F8] dark:border-[#252E63] text-xs font-bold inline-flex items-center gap-1.5 no-underline text-inherit"
            >
              <Award className="w-4 h-4 text-[#6941D9] dark:text-[#22D3EE]" aria-hidden="true" />
              {isNe ? 'पूरा ई-पासपोर्ट खोल्नुहोस्' : 'Open full E-Passport'}
            </Link>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <label className="block space-y-1">
            <span className="text-xs font-bold">{isNe ? 'विद्यार्थी' : 'Student'}</span>
            <select
              value={retestLearnerId}
              onChange={(e) => setRetestLearnerId(e.target.value)}
              className="w-full min-h-[42px] rounded-xl border border-[#E2E6F8] dark:border-[#252E63] bg-[#F7F8FF] dark:bg-[#0D1235] px-3 text-xs sm:text-sm"
            >
              <option value="">{isNe ? 'आशा तामाङ (वा पहिलो विद्यार्थी)' : 'Asha Tamang (default)'}</option>
              {roster.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.fullName} ({r.localAlias})
                </option>
              ))}
            </select>
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-bold">{isNe ? '१/२ + १/६ = ? को उत्तर' : 'Answer to 1/2 + 1/6 = ?'}</span>
            <select
              value={retestChoice}
              onChange={(e) => setRetestChoice(e.target.value)}
              className="w-full min-h-[42px] rounded-xl border border-[#E2E6F8] dark:border-[#252E63] bg-[#F7F8FF] dark:bg-[#0D1235] px-3 text-xs sm:text-sm"
            >
              <option value="A">A · 2/8</option>
              <option value="B">B · 3/6</option>
              <option value="C">C · 1/6</option>
              <option value="D">D · 4/6 (Correct)</option>
            </select>
          </label>
          <button
            type="submit"
            className="min-h-[42px] px-4 rounded-xl bg-gradient-to-r from-[#9333EA] via-[#4F46E5] to-[#2563EB] text-white text-xs sm:text-sm font-bold cursor-pointer"
          >
            {isNe ? 'समीक्षा सुरक्षित गर्नुहोस्' : 'Save Review'}
          </button>
        </div>
      </form>
    </div>
  );
}
