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
  User,
  Users,
} from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import { useTeacherWorkspace } from '@/components/teacher/TeacherWorkspaceContext';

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

  const [selectedSessionId, setSelectedSessionId] = useState(initialSessionId || '');
  const [selectedSkillId, setSelectedSkillId] = useState(skills[0]?.id || 'skill-frac-equiv');
  const [plan, setPlan] = useState(null);
  const [excludedPairs, setExcludedPairs] = useState([]);
  const [optOutIds, setOptOutIds] = useState([]);
  const [customTutors, setCustomTutors] = useState({});
  const [loadingPlan, setLoadingPlan] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  // Classroom 5-minute activity timer
  const [timerSeconds, setTimerSeconds] = useState(300);
  const [timerRunning, setTimerRunning] = useState(false);

  // Manual group creation form
  const [showManualGroup, setShowManualGroup] = useState(false);
  const [manualLearnerId, setManualLearnerId] = useState('');
  const [manualTutorId, setManualTutorId] = useState('');

  // Follow-up check + review quick state
  const [retestChoice, setRetestChoice] = useState('D');
  const [retestLearnerId, setRetestLearnerId] = useState('');

  useEffect(() => {
    if (initialSessionId && sessions.some((s) => s.id === initialSessionId)) {
      setSelectedSessionId(initialSessionId);
      return;
    }
    setSelectedSessionId((prev) => {
      if (prev && sessions.some((s) => s.id === prev)) return prev;
      // Default to latest understanding check or sample session with help requests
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
          optedOutEnrolmentIds: opts.optOutIds ?? optOutIds,
        });
        setPlan(res);
      } catch (err) {
        setStatusMsg(err?.message || 'Could not suggest pairs.');
      } finally {
        setLoadingPlan(false);
      }
    },
    [activeSession?.id, computeSathi, selectedSkillId, excludedPairs, optOutIds]
  );

  useEffect(() => {
    if (activeSession?.id) {
      loadPlan();
    }
  }, [activeSession?.id, loadPlan]);

  const suggestedPairs = plan?.suggestedPairs || [];
  const teacherLedGroup = plan?.teacherLedGroup || [];
  const checkInList = plan?.checkInList || [];
  const savedActivities = activeSession?.peerActivities || plan?.savedActivities || [];

  const handleChangePair = async (tutorId, learnerId) => {
    const nextExcluded = [...excludedPairs, [tutorId, learnerId]];
    setExcludedPairs(nextExcluded);
    await loadPlan({ excludedPairs: nextExcluded });
    setStatusMsg(isNe ? 'नयाँ जोडी सुझाव निकालियो।' : 'Suggested a different partner.');
  };

  const handleStartPairActivity = async (pair) => {
    const learnerId = pair.learnerEnrolmentId;
    const tutorId = customTutors[learnerId] ?? pair.tutorEnrolmentId ?? null;
    await savePeerActivity({
      sessionId: activeSession.id,
      skillId: activeSkill?.id || 'skill-frac-equiv',
      activityType: tutorId ? 'pair' : 'teacher_group',
      tutorEnrolmentId: tutorId,
      learnerEnrolmentId: learnerId,
      explanationReason: pair.explanationReason || 'Peer learning activity',
      status: 'started',
    });
    setTimerSeconds(300);
    setTimerRunning(true);
    setStatusMsg(isNe ? '५ मिनेटको अभ्यास सुरु भयो।' : '5-minute peer activity started.');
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
    setStatusMsg(isNe ? 'समूह सुरक्षित गरियो।' : 'Manual group saved.');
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
      evidenceEn: `Follow-up check after peer learning: answered ${retestChoice} on 1/2 + 1/6.`,
      nextStepEn: passed
        ? 'Check 1/2 + 1/8 = 5/8 independently next week.'
        : 'Continue guided paper-strip practice with teacher.',
      nextCheckDate: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
    });
    setStatusMsg(
      isNe
        ? `${targetEnrol.fullName} को प्रगति समीक्षा सुरक्षित गरियो।`
        : `Saved progress review for ${targetEnrol.fullName}.`
    );
  };

  const mins = String(Math.floor(timerSeconds / 60)).padStart(2, '0');
  const secs = String(timerSeconds % 60).padStart(2, '0');

  return (
    <div className="space-y-5 max-w-4xl">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-[#122F46] dark:text-white flex items-center gap-2">
            <Users className="w-6 h-6 text-[#006E64] dark:text-[#2AB3A6]" aria-hidden="true" />
            {isNe ? 'सिकाऔँ साथी — साथी सिकाइ' : 'Sikau Sathi — Peer Learning'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
            {isNe
              ? 'सहयोग मागेका विद्यार्थीका लागि उपयुक्त साथी वा शिक्षक-नेतृत्व अभ्यास मिलाउनुहोस्। अङ्क सार्वजनिक हुँदैन।'
              : 'Pair learners who asked for help with willing peers, or run a guided teacher group. Scores are never exposed.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => loadPlan()}
          disabled={loadingPlan}
          className="min-h-[42px] px-4 rounded-xl bg-[#006E64] hover:bg-[#005850] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 self-start cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${loadingPlan ? 'animate-spin' : ''}`} aria-hidden="true" />
          {isNe ? 'जोडी सुझाव दिनुहोस्' : 'Suggest Pairs'}
        </button>
      </div>

      {/* Topic, Session & 5-Minute Classroom Timer */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="md:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#122333] p-4 flex flex-col sm:flex-row gap-3">
          <label className="flex-1 block space-y-1">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
              {isNe ? 'कक्षा जाँच / पाठ' : 'Based on Check / Lesson'}
            </span>
            <select
              value={selectedSessionId}
              onChange={(e) => setSelectedSessionId(e.target.value)}
              className="w-full min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0B1620] px-2.5 text-xs sm:text-sm font-semibold"
            >
              {sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title}
                </option>
              ))}
            </select>
          </label>
          <label className="flex-1 block space-y-1">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
              {isNe ? 'विषय / सीप' : 'Topic'}
            </span>
            <select
              value={selectedSkillId}
              onChange={(e) => {
                setSelectedSkillId(e.target.value);
                loadPlan({ skillId: e.target.value });
              }}
              className="w-full min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0B1620] px-2.5 text-xs sm:text-sm font-semibold"
            >
              {skills.map((sk) => (
                <option key={sk.id} value={sk.id}>
                  {isNe ? sk.titleNe || sk.titleEn : sk.titleEn}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* 5-Minute Classroom Timer */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#122333] p-4 flex items-center justify-between gap-2">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400 flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" aria-hidden="true" />
              {isNe ? 'अभ्यास समय (५ मिनेट)' : 'Activity Timer'}
            </div>
            <div className="text-2xl font-extrabold font-mono text-[#122F46] dark:text-white">
              {mins}:{secs}
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setTimerRunning((r) => !r)}
              aria-label={timerRunning ? 'Pause timer' : 'Start timer'}
              className="min-h-[40px] min-w-[40px] rounded-xl bg-[#006E64] text-white flex items-center justify-center cursor-pointer"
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
              className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-300 dark:border-slate-600 flex items-center justify-center cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {statusMsg ? (
        <div role="status" className="rounded-xl border border-teal-300 dark:border-teal-800 bg-teal-50 dark:bg-teal-950/40 px-4 py-2.5 text-xs sm:text-sm font-semibold">
          {statusMsg}
        </div>
      ) : null}

      {/* Concrete Activity Card */}
      {activeSkill ? (
        <section className="rounded-2xl border border-[#006E64]/30 bg-teal-50/40 dark:bg-teal-950/20 p-4 space-y-1.5">
          <div className="text-xs font-extrabold uppercase tracking-wide text-[#006E64] dark:text-[#2AB3A6]">
            {isNe ? 'सुझाइएको ५ मिनेटको अभ्यास' : 'Suggested 5-Minute Activity'}
          </div>
          <p className="text-sm font-bold text-[#122F46] dark:text-white">
            {isNe ? activeSkill.workedActivityNe || activeSkill.workedActivityEn : activeSkill.workedActivityEn}
          </p>
        </section>
      ) : null}

      {/* Suggested Peer Pair Cards */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-extrabold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            {isNe ? 'सुझाइएका जोडीहरू' : 'Suggested Pairs'}
          </h2>
          <button
            type="button"
            onClick={() => setShowManualGroup((v) => !v)}
            className="text-xs font-bold text-[#006E64] dark:text-[#2AB3A6] inline-flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            {isNe ? 'आफैँ समूह बनाउनुहोस्' : 'Create Group Manually'}
          </button>
        </div>

        {showManualGroup ? (
          <form
            onSubmit={handleCreateManualGroup}
            className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#122333] p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end"
          >
            <label className="block space-y-1">
              <span className="text-xs font-bold">{isNe ? 'सहयोग चाहिने विद्यार्थी' : 'Learner needing practice'}</span>
              <select
                required
                value={manualLearnerId}
                onChange={(e) => setManualLearnerId(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0B1620] px-2.5 text-xs"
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
              <span className="text-xs font-bold">{isNe ? 'सहयोगी साथी (ऐच्छिक)' : 'Helper peer (optional)'}</span>
              <select
                value={manualTutorId}
                onChange={(e) => setManualTutorId(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0B1620] px-2.5 text-xs"
              >
                <option value="">{isNe ? 'शिक्षक-नेतृत्व समूह' : 'Teacher-led group'}</option>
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
              className="min-h-[40px] px-4 rounded-xl bg-[#006E64] text-white text-xs font-bold cursor-pointer"
            >
              {isNe ? 'जोडी सुरक्षित गर्नुहोस्' : 'Save Group'}
            </button>
          </form>
        ) : null}

        {suggestedPairs.length === 0 && teacherLedGroup.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#122333] p-5 text-sm text-slate-600 dark:text-slate-300">
            {isNe
              ? 'अहिले यो पाठमा सहयोग मागेका विद्यार्थी छैनन्। आवश्यक परेमा माथि "आफैँ समूह बनाउनुहोस्" प्रयोग गर्नुहोस्।'
              : 'No learners currently waiting for help on this lesson. Use Create Group Manually above if needed.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {suggestedPairs.map((pair) => (
              <div
                key={pair.learnerEnrolmentId}
                className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#122333] p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex-1 rounded-xl bg-teal-50/70 dark:bg-teal-950/40 p-2.5 text-center">
                    <User className="w-5 h-5 mx-auto text-[#006E64] dark:text-[#2AB3A6]" aria-hidden="true" />
                    <div className="font-bold text-sm text-[#122F46] dark:text-white truncate">
                      {pair.tutorName}
                    </div>
                    <div className="text-[11px] font-semibold text-[#006E64] dark:text-[#2AB3A6]">
                      {isNe ? 'बुझाउन सक्ने' : 'Can explain'}
                    </div>
                  </div>
                  <ArrowLeftRight className="w-5 h-5 text-slate-400 shrink-0" aria-hidden="true" />
                  <div className="flex-1 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 p-2.5 text-center">
                    <User className="w-5 h-5 mx-auto text-amber-700 dark:text-[#FFC47A]" aria-hidden="true" />
                    <div className="font-bold text-sm text-[#122F46] dark:text-white truncate">
                      {pair.learnerName}
                    </div>
                    <div className="text-[11px] font-semibold text-amber-800 dark:text-[#FFC47A]">
                      {isNe ? 'सहयोग चाहिने' : 'Needs help'}
                    </div>
                  </div>
                </div>

                {/* Private teacher-only reason */}
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  <strong className="text-slate-700 dark:text-slate-200">
                    {isNe ? 'शिक्षक नोट (गोप्य):' : 'Teacher note (private):'}
                  </strong>{' '}
                  {pair.explanationReason}
                </p>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => handleChangePair(pair.tutorEnrolmentId, pair.learnerEnrolmentId)}
                    className="flex-1 min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-600 text-xs font-bold cursor-pointer"
                  >
                    {isNe ? 'जोडी बदल्नुहोस्' : 'Change Pair'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStartPairActivity(pair)}
                    className="flex-1 min-h-[40px] px-3 rounded-xl bg-[#006E64] text-white text-xs font-bold cursor-pointer"
                  >
                    {isNe ? 'अभ्यास सुरु गर्नुहोस्' : 'Start Activity'}
                  </button>
                </div>
              </div>
            ))}

            {teacherLedGroup.map((learner) => (
              <div
                key={learner.enrolmentId}
                className="rounded-2xl border border-amber-300 dark:border-amber-700 bg-amber-50/40 dark:bg-amber-950/20 p-4 space-y-2"
              >
                <div className="text-xs font-extrabold uppercase text-amber-900 dark:text-[#FFC47A]">
                  {isNe ? 'शिक्षक-नेतृत्व अभ्यास समूह' : 'Teacher-Led Practice Group'}
                </div>
                <div className="font-bold text-sm text-[#122F46] dark:text-white">
                  {learner.fullName} ({learner.localAlias})
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">{learner.reason}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Active / Saved Activities */}
      {savedActivities.length > 0 ? (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#122333] p-4 space-y-2.5">
          <h2 className="text-xs font-extrabold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            {isNe ? 'सक्रिय र सम्पन्न गतिविधिहरू' : 'Active & Completed Activities'}
          </h2>
          <div className="divide-y divide-slate-200 dark:divide-slate-700">
            {savedActivities.map((act) => {
              const l = rosterById.get(act.learnerEnrolmentId);
              const t = act.tutorEnrolmentId ? rosterById.get(act.tutorEnrolmentId) : null;
              return (
                <div key={act.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
                  <div>
                    <span className="font-bold">{l?.fullName || act.learnerEnrolmentId}</span>
                    {t ? ` ←→ ${t.fullName}` : ` (${isNe ? 'शिक्षक समूह' : 'Teacher group'})`}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-slate-100 dark:bg-slate-800">
                      {act.status}
                    </span>
                    {act.status !== 'completed' ? (
                      <button
                        type="button"
                        onClick={() => updatePeerActivity(act.id, { action: 'finish' })}
                        className="px-3 py-1 rounded-lg bg-[#006E64] text-white text-xs font-bold cursor-pointer"
                      >
                        {isNe ? 'पूरा भयो' : 'Mark Finished'}
                      </button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* Separate Check-In List (not yet captured) */}
      {checkInList.length > 0 ? (
        <details className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#122333] p-4">
          <summary className="text-xs font-extrabold uppercase tracking-wide text-slate-600 dark:text-slate-300 cursor-pointer">
            {isNe
              ? `सम्पर्क गर्नुपर्ने विद्यार्थी (${checkInList.length} — रेकर्ड नभएको)`
              : `Check In (${checkInList.length} not yet captured — kept separate)`}
          </summary>
          <div className="pt-3 flex flex-wrap gap-2">
            {checkInList.map((c) => (
              <span
                key={c.enrolmentId}
                className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold"
              >
                {c.fullName} ({c.localAlias})
              </span>
            ))}
          </div>
        </details>
      ) : null}

      {/* Independent Follow-Up Check & Direct Link to Full E-Passport */}
      <form
        onSubmit={handleQuickFollowUpReview}
        className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#122333] p-5 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-extrabold text-[#122F46] dark:text-white flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-[#006E64] dark:text-[#2AB3A6]" aria-hidden="true" />
              {isNe ? 'स्वतन्त्र फलो-अप जाँच र प्रगति समीक्षा' : 'Independent Follow-Up Check & Review Progress'}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {isNe
                ? 'अभ्यासपछि विद्यार्थीले आफैँ हल गरेको जाँच (जस्तै: १/२ + १/६ = ?) सुरक्षित गरी ई-पासपोर्ट अद्यावधिक गर्नुहोस्।'
                : 'Record an independent follow-up check (e.g. 1/2 + 1/6 = ?) and save a dated review to their E-Passport.'}
            </p>
          </div>
          {onNavigateEmbedded ? (
            <button
              type="button"
              onClick={() => onNavigateEmbedded('passports')}
              className="min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-600 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Award className="w-4 h-4 text-[#006E64] dark:text-[#2AB3A6]" aria-hidden="true" />
              {isNe ? 'पूरा ई-पासपोर्ट खोल्नुहोस्' : 'Open full E-Passport'}
            </button>
          ) : (
            <Link
              href="/teacher/passports/"
              className="min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-600 text-xs font-bold inline-flex items-center gap-1.5 no-underline text-inherit"
            >
              <Award className="w-4 h-4 text-[#006E64] dark:text-[#2AB3A6]" aria-hidden="true" />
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
              className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0B1620] px-3 text-xs sm:text-sm"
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
              className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0B1620] px-3 text-xs sm:text-sm"
            >
              <option value="A">A · 2/8</option>
              <option value="B">B · 3/6</option>
              <option value="C">C · 1/6</option>
              <option value="D">D · 4/6 (Correct)</option>
            </select>
          </label>
          <button
            type="submit"
            className="min-h-[42px] px-4 rounded-xl bg-[#006E64] text-white text-xs sm:text-sm font-bold cursor-pointer"
          >
            {isNe ? 'समीक्षा सुरक्षित गर्नुहोस्' : 'Save Review'}
          </button>
        </div>
      </form>
    </div>
  );
}
