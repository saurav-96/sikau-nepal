'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Ban,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Play,
  RefreshCw,
  UserMinus,
  Users,
} from 'lucide-react';
import { useI18n } from '@/lib/i18n';

export default function SikauSathiPanel({
  session,
  skills = [],
  students = [],
  peerActivities = [],
  sathiPlan,
  onComputePlan,
  onSavePair,
  onUpdateActivity,
  onNextStep,
}) {
  const { lang } = useI18n();
  const isNe = lang === 'ne';

  const [selectedSkillId, setSelectedSkillId] = useState(
    session?.skillId || session?.skill_id || skills[0]?.id || ''
  );
  const [excludedPairs, setExcludedPairs] = useState([]);
  const [optOutIds, setOptOutIds] = useState([]);
  const [helpRequestIds, setHelpRequestIds] = useState([]);
  const [customTutors, setCustomTutors] = useState({});
  const [retestInputs, setRetestInputs] = useState({});
  const [loadingPlan, setLoadingPlan] = useState(false);
  const [savingId, setSavingId] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  useEffect(() => {
    if (!selectedSkillId && (session?.skillId || skills[0]?.id)) {
      setSelectedSkillId(session?.skillId || skills[0]?.id);
    }
  }, [session?.skillId, skills, selectedSkillId]);

  const studentById = useMemo(() => {
    const map = new Map();
    for (const s of students) map.set(s.enrolmentId || s.id, s);
    return map;
  }, [students]);

  const activeSkill = useMemo(
    () => skills.find((s) => s.id === selectedSkillId) || skills[0] || null,
    [skills, selectedSkillId]
  );

  const recompute = async (nextOpts = {}) => {
    if (!session?.id || !onComputePlan) return;
    setLoadingPlan(true);
    setStatusMsg('');
    try {
      await onComputePlan(session.id, nextOpts.skillId || selectedSkillId, {
        excludedPairs: nextOpts.excludedPairs ?? excludedPairs,
        optOutEnrolmentIds: nextOpts.optOutIds ?? optOutIds,
        helpRequestIds: nextOpts.helpRequestIds ?? helpRequestIds,
      });
    } catch (err) {
      setStatusMsg(err?.message || 'Could not compute support plan.');
    } finally {
      setLoadingPlan(false);
    }
  };

  const priorityQueue = useMemo(
    () => sathiPlan?.priorityQueue || sathiPlan?.needsSupport || [],
    [sathiPlan]
  );
  const checkInList = useMemo(
    () => sathiPlan?.checkInList || sathiPlan?.missingEvidence || [],
    [sathiPlan]
  );
  const suggestedPairs = sathiPlan?.pairs || sathiPlan?.suggestedPairs || [];
  const teacherLedGroup = sathiPlan?.teacherLedGroup || [];
  const eligibleTutors = useMemo(() => {
    if (Array.isArray(sathiPlan?.eligibleTutors) && sathiPlan.eligibleTutors.length > 0) {
      return sathiPlan.eligibleTutors;
    }
    const excludedIds = new Set([
      ...priorityQueue.map((p) => p.enrolmentId || p.id),
      ...checkInList.map((c) => c.enrolmentId || c.id),
    ]);
    return students.filter((s) => !excludedIds.has(s.enrolmentId || s.id));
  }, [sathiPlan?.eligibleTutors, priorityQueue, checkInList, students]);

  const handleExcludePair = async (tutorId, learnerId) => {
    const next = [...excludedPairs, [tutorId, learnerId]];
    setExcludedPairs(next);
    await recompute({ excludedPairs: next });
    setStatusMsg(
      isNe
        ? 'यो जोडीलाई स्वतः मिलानबाट हटाइयो र नयाँ सुझाव निकालियो।'
        : 'Excluded this pairing and refreshed recommendations.'
    );
  };

  const handleOptOut = async (learnerId) => {
    const next = optOutIds.includes(learnerId)
      ? optOutIds.filter((id) => id !== learnerId)
      : [...optOutIds, learnerId];
    setOptOutIds(next);
    await recompute({ optOutIds: next });
    setStatusMsg(
      isNe
        ? 'सहयोग प्राथमिकता अद्यावधिक गरियो (शिक्षक-नेतृत्व समूहमा सारियो)।'
        : 'Updated opt-out preference (moved to teacher-led / guided support).'
    );
  };

  const handleSavePair = async (pair) => {
    if (!onSavePair) return;
    const learnerId = pair.learnerEnrolmentId || pair.learnerId;
    const tutorId = customTutors[learnerId] ?? pair.tutorEnrolmentId ?? pair.tutorId ?? null;
    setSavingId(learnerId);
    try {
      await onSavePair({
        sessionId: session.id,
        skillId: selectedSkillId,
        activityType: tutorId ? 'pair' : 'teacher_group',
        tutorEnrolmentId: tutorId,
        learnerEnrolmentId: learnerId,
        reason: pair.reason || (isNe ? 'लक्षित सीप अभ्यास' : 'Targeted skill practice'),
        activityPromptEn:
          'Fold two paper strips into halves and fourths to show 1/2 = 2/4, then combine 1/2 + 1/4 = 3/4.',
        activityPromptNe:
          'दुई कागजका पट्टीलाई आधा र चौथाइमा पट्याएर १/२ = २/४ देखाउनुहोस्, अनि १/२ + १/४ = ३/४ जोड्नुहोस्।',
        status: 'planned',
      });
      setStatusMsg(isNe ? 'सिकाऔँ साथी गतिविधि सुरक्षित गरियो।' : 'Support activity saved.');
    } catch (err) {
      setStatusMsg(err?.message || 'Could not save activity.');
    } finally {
      setSavingId('');
    }
  };

  const handleActivityTransition = async (activityId, action, extra = {}) => {
    if (!onUpdateActivity) return;
    setSavingId(activityId);
    try {
      await onUpdateActivity(activityId, { action, ...extra });
      setStatusMsg(
        action === 'start'
          ? isNe
            ? 'गतिविधि सुरु भयो।'
            : 'Activity started.'
          : action === 'finish'
            ? isNe
              ? 'गतिविधि सम्पन्न भयो। अब स्वतन्त्र पुनः परीक्षण लिनुहोस्।'
              : 'Activity finished. Record the independent equivalent retest below.'
            : isNe
              ? 'पुनः परीक्षण नतिजा सुरक्षित गरियो।'
              : 'Independent retest result saved.'
      );
    } catch (err) {
      setStatusMsg(err?.message || 'Could not update activity.');
    } finally {
      setSavingId('');
    }
  };

  const nextWeekDate = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return d.toISOString().slice(0, 10);
  }, []);

  const sessionActivities = useMemo(
    () =>
      peerActivities.filter(
        (act) => !session?.id || (act.sessionId || act.session_id) === session.id
      ),
    [peerActivities, session?.id]
  );

  return (
    <section className="space-y-4" aria-label={isNe ? 'सिकाऔँ साथी सहयोग' : 'Sikau Sathi Support'}>
      {/* Skill selector & refresh */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#122333] p-4 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[#122F46] dark:text-white flex items-center gap-2">
              <Users className="h-5 w-5 text-[#006E64] dark:text-[#2AB3A6]" aria-hidden="true" />
              {isNe ? '३. सिकाऔँ साथी (व्याख्यायोग्य सहयोग योजना)' : '3. Sikau Sathi — Explainable Targeted Support'}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              {isNe
                ? 'स्थायी "तेज/कमजोर" ट्याग कहिल्यै प्रयोग हुँदैन। हालको सीपमा प्रदर्शन गरेका साथीहरूसँग पालैपालो अभ्यास गरिन्छ।'
                : 'No permanent fast/slow labels. Peers rotate based on recent demonstration of this specific skill, with tutoring-load caps and teacher control.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label={isNe ? 'सीप छान्नुहोस्' : 'Select skill'}
              value={selectedSkillId}
              onChange={(e) => {
                setSelectedSkillId(e.target.value);
                recompute({ skillId: e.target.value });
              }}
              className="min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0B1620] px-3 text-xs sm:text-sm"
            >
              {skills.map((sk) => (
                <option key={sk.id} value={sk.id}>
                  {isNe ? sk.titleNe || sk.title_ne || sk.titleEn : sk.titleEn || sk.title_en}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={loadingPlan}
              onClick={() => recompute()}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-lg bg-[#006E64] hover:bg-[#005951] text-white text-xs sm:text-sm font-medium"
            >
              <RefreshCw className={`h-4 w-4 ${loadingPlan ? 'animate-spin' : ''}`} aria-hidden="true" />
              {isNe ? 'सुझाव ताजा गर्नुहोस्' : 'Recompute Matches'}
            </button>
          </div>
        </div>

        {statusMsg && (
          <p role="status" className="text-xs sm:text-sm text-[#006E64] dark:text-[#2AB3A6] font-medium">
            {statusMsg}
          </p>
        )}

        {/* Priority Queue vs Check-In (Missing Evidence) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="rounded-lg border border-amber-300/70 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-950/20 p-3 space-y-2">
            <h3 className="text-xs sm:text-sm font-semibold text-amber-950 dark:text-amber-200">
              {isNe ? 'सहयोग आवश्यक (प्राथमिकता क्रम)' : 'Needs Support (Priority Queue)'} ({priorityQueue.length})
            </h3>
            {priorityQueue.length === 0 ? (
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {isNe ? 'हाल कसैलाई अतिरिक्त अभ्यास आवश्यक देखिएको छैन।' : 'No learners currently queued for extra practice on this check.'}
              </p>
            ) : (
              <ul className="space-y-1.5 text-xs">
                {priorityQueue.map((item, idx) => {
                  const id = item.enrolmentId || item.id;
                  const student = studentById.get(id);
                  const requestedHelp = helpRequestIds.includes(id);
                  return (
                    <li
                      key={id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded bg-white dark:bg-[#122333] p-2 border border-amber-200/60 dark:border-slate-700"
                    >
                      <div>
                        <span className="font-semibold text-[#122F46] dark:text-white">
                          {idx + 1}. {item.fullName || student?.fullName || id}
                        </span>
                        <span className="block text-[11px] text-slate-600 dark:text-slate-300">
                          {item.priorityReason || item.reason || (isNe ? 'हालको जाँचमा कठिनाइ' : 'Difficulty on current check')}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const next = requestedHelp
                            ? helpRequestIds.filter((x) => x !== id)
                            : [...helpRequestIds, id];
                          setHelpRequestIds(next);
                          recompute({ helpRequestIds: next });
                        }}
                        className={`px-2 py-1 rounded text-[11px] border ${
                          requestedHelp
                            ? 'bg-[#FFB460]/40 border-[#FFB460] text-[#122F46] font-semibold'
                            : 'border-slate-300 dark:border-slate-600'
                        }`}
                      >
                        {requestedHelp
                          ? isNe
                            ? 'सहयोग अनुरोध ✓'
                            : 'Help Requested ✓'
                          : isNe
                            ? 'सहयोग अनुरोध'
                            : 'Flag Help Request'}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#183044] p-3 space-y-2">
            <h3 className="text-xs sm:text-sm font-semibold text-[#122F46] dark:text-white">
              {isNe ? 'भेटेर जाँच गर्नुहोस् (प्रमाण अनुपलब्ध)' : 'Check In (Missing Evidence)'} ({checkInList.length})
            </h3>
            <p className="text-[11px] text-slate-600 dark:text-slate-300">
              {isNe
                ? 'अनुपस्थित वा कार्ड नउठाएका विद्यार्थीलाई कहिल्यै कमजोर दक्षतामा मिसाइँदैन।'
                : 'Missing/absent responses are tracked separately and never conflated with low mastery.'}
            </p>
            {checkInList.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isNe ? 'कुनै अनुपस्थित वा छुटेको उत्तर छैन।' : 'No missing responses in this check.'}
              </p>
            ) : (
              <ul className="space-y-1.5 text-xs">
                {checkInList.map((item) => {
                  const id = item.enrolmentId || item.id;
                  const student = studentById.get(id);
                  return (
                    <li
                      key={id}
                      className="rounded bg-white dark:bg-[#122333] p-2 border border-slate-200 dark:border-slate-700 flex items-center justify-between"
                    >
                      <span className="font-medium text-[#122F46] dark:text-white">
                        {item.fullName || student?.fullName || id}
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        {isNe ? 'निजी जाँच आवश्यक' : 'Quick check-in needed'}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>

      {/* Concrete Multilingual Paper-Strip Folding Activity */}
      <div className="rounded-xl border border-[#006E64]/40 bg-[#006E64]/5 dark:bg-[#2AB3A6]/10 p-4 space-y-2">
        <h3 className="text-sm sm:text-base font-semibold text-[#122F46] dark:text-white flex items-center gap-2">
          <BookOpen className="h-4 w-4 text-[#006E64] dark:text-[#2AB3A6]" aria-hidden="true" />
          {isNe
            ? 'व्यावहारिक गतिविधि: कागजको पट्टी पट्याउने अभ्यास (५ मिनेट)'
            : 'Worked Classroom Activity: Paper-Strip Folding (5 min)'}
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs sm:text-sm">
          <div className="rounded-lg bg-white dark:bg-[#122333] p-3 border border-slate-200 dark:border-slate-700 space-y-1">
            <p className="font-semibold text-[#006E64] dark:text-[#2AB3A6]">English</p>
            <p className="text-slate-700 dark:text-slate-200">
              {activeSkill?.workedActivityEn ||
                activeSkill?.worked_activity_en ||
                '1. Fold Strip A in half (1/2). 2. Fold Strip B in half twice (fourths) and line it up to see 1/2 = 2/4. 3. Shade 2/4 + 1/4 = 3/4 together, then try 1/2 + 1/6 independently.'}
            </p>
          </div>
          <div className="rounded-lg bg-white dark:bg-[#122333] p-3 border border-slate-200 dark:border-slate-700 space-y-1">
            <p className="font-semibold text-[#006E64] dark:text-[#2AB3A6]">नेपाली</p>
            <p className="text-slate-700 dark:text-slate-200">
              {activeSkill?.workedActivityNe ||
                activeSkill?.worked_activity_ne ||
                '१. पट्टी क लाई बीचबाट पट्याएर १/२ बनाउनुहोस्। २. पट्टी ख लाई दुईपटक पट्याएर चौथाइ बनाउनुहोस् र १/२ = २/४ बराबर हुन्छ भनी मिलाएर हेर्नुहोस्। ३. २/४ + १/४ = ३/४ सँगै रंगाउनुहोस्, अनि स्वतन्त्र रूपमा १/२ + १/६ हल गर्नुहोस्।'}
            </p>
          </div>
        </div>
      </div>

      {/* Suggested Peer Pairs + Teacher-Led Group Fallback */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#122333] p-4 shadow-sm space-y-3">
        <h3 className="text-sm sm:text-base font-semibold text-[#122F46] dark:text-white">
          {isNe ? 'सुझाव गरिएका साथी जोडी र शिक्षक समूह' : 'Suggested Peer Pairs & Teacher-Led Fallback'}
        </h3>

        {suggestedPairs.length > 0 && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {suggestedPairs.map((pair) => {
              const learnerId = pair.learnerEnrolmentId || pair.learnerId;
              const tutorId = customTutors[learnerId] ?? pair.tutorEnrolmentId ?? pair.tutorId;
              const learnerName = pair.learnerName || studentById.get(learnerId)?.fullName || learnerId;
              const tutorName = pair.tutorName || studentById.get(tutorId)?.fullName || tutorId;
              return (
                <div
                  key={`${learnerId}-${tutorId}`}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 p-3 bg-slate-50 dark:bg-[#183044] space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-[#122F46] dark:text-white">
                        {learnerName}{' '}
                        <span className="text-slate-400 font-normal">↔</span>{' '}
                        <span className="text-[#006E64] dark:text-[#2AB3A6]">{tutorName}</span>
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                        {pair.explanationReason ||
                          pair.reason ||
                          (isNe ? 'हालको सीपमा प्रदर्शन र कम ट्युटरिङ भार' : 'Recent skill demonstration & balanced peer load')}
                      </p>
                    </div>
                    <span className="px-2 py-0.5 rounded-full text-[11px] bg-[#006E64]/15 text-[#006E64] dark:text-[#2AB3A6] font-medium">
                      {isNe ? 'साथी जोडी' : 'Peer Pair'}
                    </span>
                  </div>

                  {eligibleTutors.length > 0 && (
                    <div>
                      <label className="block text-[11px] text-slate-600 dark:text-slate-300 mb-1">
                        {isNe ? 'साथी बदल्नुहोस् (शिक्षक नियन्त्रण):' : 'Swap peer partner (teacher override):'}
                      </label>
                      <select
                        value={tutorId || ''}
                        onChange={(e) =>
                          setCustomTutors((prev) => ({ ...prev, [learnerId]: e.target.value }))
                        }
                        className="w-full min-h-[40px] rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0B1620] px-2 text-xs"
                      >
                        {eligibleTutors.map((tut) => {
                          const tId = tut.enrolmentId || tut.id;
                          return (
                            <option key={tId} value={tId}>
                              {tut.fullName || studentById.get(tId)?.fullName || tId}
                            </option>
                          );
                        })}
                      </select>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={savingId === learnerId}
                      onClick={() => handleSavePair(pair)}
                      className="min-h-[40px] px-3 rounded-lg bg-[#006E64] hover:bg-[#005951] text-white text-xs font-medium"
                    >
                      {isNe ? 'जोडी सुरक्षित गर्नुहोस्' : 'Save Pair'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExcludePair(tutorId, learnerId)}
                      className="inline-flex items-center gap-1 min-h-[40px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 text-xs"
                    >
                      <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                      {isNe ? 'यो जोडी नराख्ने' : 'Exclude Pair'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOptOut(learnerId)}
                      className="inline-flex items-center gap-1 min-h-[40px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 text-xs"
                    >
                      <UserMinus className="h-3.5 w-3.5" aria-hidden="true" />
                      {isNe ? 'शिक्षक समूहमा सार्ने' : 'Opt-Out to Teacher Group'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Teacher-led group / No-match fallback */}
        {teacherLedGroup.length > 0 && (
          <div className="rounded-lg border border-[#122F46]/30 dark:border-slate-600 bg-[#122F46]/5 dark:bg-[#183044] p-3 space-y-2">
            <h4 className="text-xs sm:text-sm font-semibold text-[#122F46] dark:text-white">
              {isNe
                ? 'शिक्षक-नेतृत्व समूह / निर्देशित अभ्यास (कुनै उपयुक्त साथी जोडी नहुँदा वा अप्ट-आउट हुँदा)'
                : 'Teacher-Led Group / Guided Worked-Example Station (Fallback & Opt-Outs)'}
            </h4>
            <div className="flex flex-wrap gap-2">
              {teacherLedGroup.map((item) => {
                const id = item.enrolmentId || item.learnerEnrolmentId || item.id;
                return (
                  <div
                    key={id}
                    className="rounded-md bg-white dark:bg-[#122333] border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs flex items-center gap-2"
                  >
                    <span className="font-semibold text-[#122F46] dark:text-white">
                      {item.fullName || item.learnerName || studentById.get(id)?.fullName || id}
                    </span>
                    <span className="text-slate-500">({item.reason || 'Teacher station'})</span>
                    <button
                      type="button"
                      onClick={() =>
                        handleSavePair({
                          learnerEnrolmentId: id,
                          tutorEnrolmentId: null,
                          reason: item.reason || 'Teacher-led worked example group',
                        })
                      }
                      className="px-2 py-1 rounded bg-[#122F46] text-white text-[11px]"
                    >
                      {isNe ? 'सुरक्षित' : 'Save'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Active & Saved Support Activities + Independent Equivalent Retest */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#122333] p-4 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm sm:text-base font-semibold text-[#122F46] dark:text-white flex items-center gap-2">
              <ClipboardCheck className="h-5 w-5 text-[#006E64] dark:text-[#2AB3A6]" aria-hidden="true" />
              {isNe
                ? 'सक्रिय सहयोग गतिविधि र स्वतन्त्र पुनः परीक्षण (1/2 + 1/6 = 4/6)'
                : 'Saved Support Activities & Independent Equivalent Retest (1/2 + 1/6 = 4/6)'}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {isNe
                ? 'अभ्यासपछि विद्यार्थीले एक्लै समतुल्य प्रश्न (1/2 + 1/6 = 4/6) हल गर्छन्, र अर्को हप्ता (1/2 + 1/8 = 5/8) पुनः जाँच तोकिन्छ।'
                : 'After practice, each learner completes an independent equivalent check (1/2 + 1/6 = 4/6) and schedules a next-week retention check (1/2 + 1/8 = 5/8).'}
            </p>
          </div>
          {onNextStep && (
            <button
              type="button"
              onClick={onNextStep}
              className="min-h-[44px] px-4 rounded-lg bg-[#006E64] hover:bg-[#005951] text-white text-sm font-semibold"
            >
              {isNe ? 'अर्को: पासपोर्ट समीक्षा सुरक्षित गर्नुहोस् →' : 'Next: Passport Review →'}
            </button>
          )}
        </div>

        <div className="space-y-3">
          {sessionActivities.map((act) => {
            const learner = studentById.get(act.learnerEnrolmentId || act.learner_enrolment_id);
            const tutor = studentById.get(act.tutorEnrolmentId || act.tutor_enrolment_id);
            const retestVal = retestInputs[act.id] || {
              choice: act.retestAfterChoice || act.retestChoice || act.retest_choice || '4/6 (Correct)',
              correct: act.retestPassed ?? act.retestCorrect ?? act.retest_correct ?? true,
              nextDate: act.nextReviewDate || act.next_review_date || nextWeekDate,
            };
            const hasRetest =
              (act.retestPassed !== null && act.retestPassed !== undefined) ||
              (act.retestCorrect !== null && act.retestCorrect !== undefined) ||
              (act.retest_correct !== null && act.retest_correct !== undefined);
            const retestPassed = Boolean(act.retestPassed ?? act.retestCorrect ?? act.retest_correct);

            return (
              <div
                key={act.id}
                className="rounded-lg border border-slate-200 dark:border-slate-700 p-3.5 bg-slate-50 dark:bg-[#183044] space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-[#122F46] dark:text-white">
                      {learner?.fullName || act.learnerName || act.learnerEnrolmentId}
                      {tutor && (
                        <span className="font-normal text-slate-600 dark:text-slate-300">
                          {' '}
                          + {isNe ? 'साथी:' : 'Peer:'} <strong>{tutor.fullName}</strong>
                        </span>
                      )}
                      {!tutor && (
                        <span className="font-normal text-slate-600 dark:text-slate-300">
                          {' '}
                          ({isNe ? 'शिक्षक-नेतृत्व समूह' : 'Teacher-led group'})
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      {isNe ? 'स्थिति:' : 'Status:'}{' '}
                      <strong className="uppercase">{act.status || 'planned'}</strong>
                      {hasRetest && (
                        <span
                          className={`ml-2 px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                            retestPassed
                              ? 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-200'
                              : 'bg-amber-100 dark:bg-amber-900/40 text-amber-900 dark:text-amber-200'
                          }`}
                        >
                          {isNe ? 'पहिले: गलत → पुनः परीक्षण:' : 'Before: Wrong → Retest:'}{' '}
                          {retestPassed ? (isNe ? 'सही (4/6)' : 'Correct (4/6)') : isNe ? 'थप अभ्यास आवश्यक' : 'Needs more practice'}
                        </span>
                      )}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {act.status !== 'started' && act.status !== 'in_progress' && act.status !== 'completed' && (
                      <button
                        type="button"
                        disabled={savingId === act.id}
                        onClick={() => handleActivityTransition(act.id, 'start', { status: 'started' })}
                        className="inline-flex items-center gap-1 min-h-[40px] px-3 rounded-lg bg-[#122F46] text-white text-xs font-medium"
                      >
                        <Play className="h-3.5 w-3.5" aria-hidden="true" />
                        {isNe ? 'सुरु गर्नुहोस्' : 'Start Activity'}
                      </button>
                    )}
                    {act.status !== 'completed' && (
                      <button
                        type="button"
                        disabled={savingId === act.id}
                        onClick={() => handleActivityTransition(act.id, 'finish', { status: 'completed' })}
                        className="inline-flex items-center gap-1 min-h-[40px] px-3 rounded-lg bg-[#006E64] text-white text-xs font-medium"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        {isNe ? 'सम्पन्न गर्नुहोस्' : 'Finish Activity'}
                      </button>
                    )}
                  </div>
                </div>

                {/* Independent equivalent retest form */}
                <div className="pt-2.5 border-t border-slate-200 dark:border-slate-700 grid grid-cols-1 sm:grid-cols-4 gap-2 items-end">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-700 dark:text-slate-200 mb-1">
                      {isNe ? 'स्वतन्त्र पुनः परीक्षण (1/2 + 1/6)' : 'Independent Retest (1/2 + 1/6)'}
                    </label>
                    <select
                      value={retestVal.correct ? 'correct' : 'incorrect'}
                      onChange={(e) => {
                        const isOk = e.target.value === 'correct';
                        setRetestInputs((prev) => ({
                          ...prev,
                          [act.id]: {
                            ...retestVal,
                            correct: isOk,
                            choice: isOk ? '4/6 (Correct)' : '2/8 (Added denominators)',
                          },
                        }));
                      }}
                      className="w-full min-h-[40px] rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0B1620] px-2 text-xs"
                    >
                      <option value="correct">{isNe ? 'सही — 4/6 (वा 2/3)' : 'Correct — 4/6 (or 2/3)'}</option>
                      <option value="incorrect">{isNe ? 'अझै गलत — थप सहयोग आवश्यक' : 'Not yet — needs follow-up'}</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-medium text-slate-700 dark:text-slate-200 mb-1 flex items-center gap-1">
                      <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                      {isNe ? 'अर्को हप्ताको समीक्षा मिति (1/2 + 1/8 = 5/8)' : 'Next-week review date (1/2 + 1/8 = 5/8)'}
                    </label>
                    <input
                      type="date"
                      value={retestVal.nextDate}
                      onChange={(e) =>
                        setRetestInputs((prev) => ({
                          ...prev,
                          [act.id]: { ...retestVal, nextDate: e.target.value },
                        }))
                      }
                      className="w-full min-h-[40px] rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0B1620] px-2 text-xs"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={savingId === act.id}
                    onClick={() =>
                      handleActivityTransition(act.id, 'retest', {
                        status: 'completed',
                        retestQuestionPrompt: '1/2 + 1/6 = ?',
                        retestChoice: retestVal.choice,
                        retestCorrect: retestVal.correct,
                        nextReviewDate: retestVal.nextDate,
                      })
                    }
                    className="min-h-[40px] px-3 rounded-lg bg-[#FFB460] hover:bg-[#f3a349] text-[#122F46] text-xs font-bold"
                  >
                    {isNe ? 'पुनः परीक्षण सुरक्षित' : 'Save Retest'}
                  </button>
                </div>
              </div>
            );
          })}

          {sessionActivities.length === 0 && (
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              {isNe
                ? 'माथिबाट कुनै जोडी वा शिक्षक समूह सुरक्षित गरेपछि यहाँ सुरु/सम्पन्न र पुनः परीक्षण रेकर्ड गर्न सकिन्छ।'
                : 'Save a suggested peer pair or teacher-led group above to track start/finish and record the independent retest.'}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
