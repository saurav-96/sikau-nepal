'use client';

import { useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import {
  Award,
  BarChart3,
  Camera,
  ClipboardCheck,
  Plus,
  Users,
} from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import { useTeacherWorkspace } from '@/components/teacher/TeacherWorkspaceContext';
import UnderstandingCheckView from '@/components/teacher/UnderstandingCheckView';

const LazyQuizPanel = dynamic(() => import('@/components/teacher/ClassPulsePanel'), {
  ssr: false,
  loading: () => (
    <div className="rounded-2xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] p-6 text-sm text-[#59627A] dark:text-[#B8C1E0]">
      Loading quiz scanner...
    </div>
  ),
});

const LazyParetoPanel = dynamic(() => import('@/components/teacher/ParetoPanel'), {
  ssr: false,
  loading: () => (
    <div className="rounded-2xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] p-6 text-sm text-[#59627A] dark:text-[#B8C1E0]">
      Loading difficulty analysis...
    </div>
  ),
});

export default function ClassPulseExperience({
  initialMode = 'understanding',
  initialSessionId = '',
  autoStart = false,
  onNavigateEmbedded = null,
}) {
  const { lang } = useI18n();
  const isNe = lang === 'ne';
  const {
    selectedClassId,
    workspace,
    createSession,
    createQuestion,
    recordResponses,
    confirmCauses,
  } = useTeacherWorkspace();

  const [mode, setMode] = useState(initialMode === 'quiz' ? 'quiz' : 'understanding');
  const [quizStep, setQuizStep] = useState('questions'); // questions | difficulties
  const [selectedQuizSessionId, setSelectedQuizSessionId] = useState(
    initialMode === 'quiz' ? initialSessionId : ''
  );
  const [selectedQuestionId, setSelectedQuestionId] = useState('');
  const [showNewQuizForm, setShowNewQuizForm] = useState(false);
  const [newQuizTitle, setNewQuizTitle] = useState('');
  const [creatingQuiz, setCreatingQuiz] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const qs = new URLSearchParams(window.location.search);
      const qMode = qs.get('mode');
      const qSes = qs.get('sessionId');
      if (qMode === 'quiz') setMode('quiz');
      else if (qMode === 'understanding') setMode('understanding');
      if (qMode === 'quiz' && qSes) setSelectedQuizSessionId(qSes);
    } catch {
      // Ignore query errors
    }
  }, []);

  const sessions = useMemo(() => workspace?.sessions || [], [workspace]);
  const quizSessions = useMemo(
    () => sessions.filter((s) => (s.sessionType || s.session_type || 'quiz') === 'quiz'),
    [sessions]
  );

  const sampleQuizzes = useMemo(
    () => quizSessions.filter((s) => s.mode === 'fixture'),
    [quizSessions]
  );
  const liveQuizzes = useMemo(
    () => quizSessions.filter((s) => s.mode !== 'fixture'),
    [quizSessions]
  );

  useEffect(() => {
    if (quizSessions.length === 0) {
      setSelectedQuizSessionId('');
      return;
    }
    setSelectedQuizSessionId((prev) =>
      prev && quizSessions.some((s) => s.id === prev) ? prev : quizSessions[0].id
    );
  }, [quizSessions]);

  const activeQuizSession = useMemo(
    () => quizSessions.find((s) => s.id === selectedQuizSessionId) || quizSessions[0] || null,
    [quizSessions, selectedQuizSessionId]
  );

  const quizQuestions = useMemo(
    () => activeQuizSession?.questions || [],
    [activeQuizSession]
  );

  useEffect(() => {
    if (quizQuestions.length > 0) {
      setSelectedQuestionId((prev) =>
        prev && quizQuestions.some((q) => q.id === prev) ? prev : quizQuestions[0].id
      );
    } else {
      setSelectedQuestionId('');
    }
  }, [quizQuestions]);

  const activeQuizQuestion = useMemo(
    () => quizQuestions.find((q) => q.id === selectedQuestionId) || quizQuestions[0] || null,
    [quizQuestions, selectedQuestionId]
  );

  const roster = useMemo(
    () => (workspace?.roster || []).map((r) => ({ ...r, enrolmentId: r.enrolmentId || r.id })),
    [workspace]
  );

  const switchMode = (nextMode) => {
    if (nextMode === mode) return;
    setQuizStep('questions');
    setShowNewQuizForm(false);
    setMode(nextMode);
  };

  const handleCreateLiveQuiz = async (e) => {
    e.preventDefault();
    if (!newQuizTitle.trim() || !selectedClassId) return;
    setCreatingQuiz(true);
    try {
      const created = await createSession({
        classId: selectedClassId,
        sessionType: 'quiz',
        mode: 'live',
        title: newQuizTitle.trim(),
        skillId: workspace?.skills?.[0]?.id || 'skill-frac-unlike',
      });
      if (created?.id) setSelectedQuizSessionId(created.id);
      setNewQuizTitle('');
      setShowNewQuizForm(false);
    } finally {
      setCreatingQuiz(false);
    }
  };

  return (
    <div className="space-y-4 max-w-5xl">
      {/* Mode Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-[#161736] dark:text-white">
            {isNe ? 'क्लासपल्स (ClassPulse)' : 'ClassPulse'}
          </h1>
          <p className="text-xs sm:text-sm text-[#59627A] dark:text-[#B8C1E0]">
            {mode === 'understanding'
              ? isNe
                ? 'कक्षा संवाद: विद्यार्थीले पाठ बुझे कि बुझेनन् तुरुन्त जान्नुहोस्।'
                : 'Classroom communication: hear immediately if students need a slower pace or another example.'
              : isNe
                ? 'वैकल्पिक शैक्षिक क्विज, सिकाइ कठिनाइ र पुनः जाँच।'
                : 'Optional academic quiz, learning difficulty check, and independent retest.'}
          </p>
        </div>

        <div
          role="tablist"
          aria-label={isNe ? 'क्लासपल्स मोड' : 'ClassPulse mode'}
          className="inline-flex shrink-0 rounded-xl bg-[#EEF0FF] dark:bg-[#111638] border border-[#E2E6F8] dark:border-[#252E63] p-1 gap-1 self-start"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'understanding'}
            onClick={() => switchMode('understanding')}
            className={`min-h-[40px] px-3.5 rounded-lg text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-all ${
              mode === 'understanding'
                ? 'bg-gradient-to-r from-[#9333EA] via-[#4F46E5] to-[#2563EB] text-white shadow-sm'
                : 'text-[#59627A] dark:text-[#B8C1E0]'
            }`}
          >
            <Camera className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{isNe ? 'बुझाइ जाँच्नुहोस्' : 'Check Understanding'}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'quiz'}
            onClick={() => switchMode('quiz')}
            className={`min-h-[40px] px-3.5 rounded-lg text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-all ${
              mode === 'quiz'
                ? 'bg-gradient-to-r from-[#9333EA] via-[#4F46E5] to-[#2563EB] text-white shadow-sm'
                : 'text-[#59627A] dark:text-[#B8C1E0]'
            }`}
          >
            <ClipboardCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{isNe ? 'क्विज मोड' : 'Quiz Mode'}</span>
          </button>
        </div>
      </div>

      {/* Mode 1: Check Understanding */}
      {mode === 'understanding' ? (
        <UnderstandingCheckView
          initialSessionId={initialMode === 'understanding' ? initialSessionId : ''}
          autoStart={autoStart}
          onNavigateEmbedded={onNavigateEmbedded}
        />
      ) : (
        /* Mode 2: Optional Quiz Mode */
        <div className="space-y-4">
          <div className="rounded-2xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label={isNe ? 'क्विज पाठ छान्नुहोस्' : 'Select quiz lesson'}
                  value={selectedQuizSessionId}
                  onChange={(e) => {
                    setSelectedQuizSessionId(e.target.value);
                    setQuizStep('questions');
                  }}
                  className="h-[42px] py-2 leading-snug rounded-xl border border-[#E2E6F8] dark:border-[#252E63] bg-[#F7F8FF] dark:bg-[#0D1235] px-3 text-xs sm:text-sm font-bold"
                >
                  {sampleQuizzes.length > 0 ? (
                    <optgroup label={isNe ? 'नमुना पाठ (अलग्गै)' : 'Sample Lesson (Isolated)'}>
                      {sampleQuizzes.map((s) => (
                        <option key={s.id} value={s.id}>
                          ★ {s.title}
                        </option>
                      ))}
                    </optgroup>
                  ) : null}
                  {liveQuizzes.length > 0 ? (
                    <optgroup label={isNe ? 'प्रत्यक्ष पाठहरू' : 'Live Lessons'}>
                      {liveQuizzes.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.title}
                        </option>
                      ))}
                    </optgroup>
                  ) : null}
                </select>

                <button
                  type="button"
                  onClick={() => setShowNewQuizForm((v) => !v)}
                  className="min-h-[42px] px-3.5 rounded-xl bg-gradient-to-r from-[#9333EA] via-[#4F46E5] to-[#2563EB] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  {isNe ? 'नयाँ पाठ सुरु गर्नुहोस्' : 'Start New Lesson'}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setQuizStep('questions')}
                  className={`min-h-[38px] px-3 rounded-xl text-xs font-bold border cursor-pointer ${
                    quizStep === 'questions'
                      ? 'bg-[#6941D9] text-white border-[#6941D9]'
                      : 'border-[#E2E6F8] dark:border-[#252E63]'
                  }`}
                >
                  {isNe ? '१. प्रश्न र उत्तर' : '1. Questions & Answers'}
                </button>
                <button
                  type="button"
                  onClick={() => setQuizStep('difficulties')}
                  disabled={(activeQuizQuestion?.questionType || activeQuizQuestion?.question_type) === 'confidence_poll'}
                  className={`min-h-[38px] px-3 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer ${
                    quizStep === 'difficulties'
                      ? 'bg-[#6941D9] text-white border-[#6941D9]'
                      : 'border-[#E2E6F8] dark:border-[#252E63]'
                  }`}
                >
                  <BarChart3 className="w-3.5 h-3.5" aria-hidden="true" />
                  {isNe ? '२. सिकाइ कठिनाइ पत्ता लगाउनुहोस्' : '2. Find Learning Difficulties'}
                </button>
              </div>
            </div>

            {showNewQuizForm ? (
              <form onSubmit={handleCreateLiveQuiz} className="flex flex-wrap gap-2 pt-2 border-t border-[#E2E6F8] dark:border-[#252E63]">
                <input
                  type="text"
                  required
                  value={newQuizTitle}
                  onChange={(e) => setNewQuizTitle(e.target.value)}
                  placeholder={isNe ? 'जस्तै: कक्षा ६ भिन्न क्विज' : 'e.g. Grade 6 Fractions Quiz'}
                  className="flex-1 min-w-[200px] min-h-[42px] rounded-xl border border-[#E2E6F8] dark:border-[#252E63] bg-[#F7F8FF] dark:bg-[#0D1235] px-3 text-sm"
                />
                <button
                  type="submit"
                  disabled={creatingQuiz}
                  className="min-h-[42px] px-4 rounded-xl bg-gradient-to-r from-[#9333EA] via-[#4F46E5] to-[#2563EB] text-white text-xs sm:text-sm font-bold cursor-pointer"
                >
                  {creatingQuiz ? (isNe ? 'सिर्जना हुँदैछ...' : 'Creating...') : isNe ? 'सुरु गर्नुहोस्' : 'Create Quiz'}
                </button>
              </form>
            ) : null}
          </div>

          {quizStep === 'questions' ? (
            <LazyQuizPanel
              session={activeQuizSession}
              students={roster}
              cardMappings={activeQuizSession?.cardMappings || []}
              questions={quizQuestions}
              selectedQuestionId={activeQuizQuestion?.id || ''}
              onSelectQuestion={(qId) => setSelectedQuestionId(qId)}
              responses={activeQuizSession?.responses || []}
              skills={workspace?.skills || []}
              onRecordResponses={(qId, entries, paperTally) =>
                recordResponses(
                  activeQuizSession.id,
                  qId,
                  paperTally ? { paperTally } : entries
                )
              }
              onCreateQuestion={(qData) => createQuestion(activeQuizSession.id, qData)}
              onNextStep={() => setQuizStep('difficulties')}
            />
          ) : (
            <div className="space-y-4">
              <LazyParetoPanel
                session={activeQuizSession}
                question={activeQuizQuestion}
                students={roster}
                responses={activeQuizSession?.responses || []}
                confirmedCauses={activeQuizSession?.confirmedCauses || []}
                onConfirmCauses={(qId, causes) =>
                  confirmCauses(activeQuizSession.id, qId, causes)
                }
                onNextStep={() => {}}
              />
              <div className="flex flex-wrap gap-2">
                {onNavigateEmbedded ? (
                  <>
                    <button
                      type="button"
                      onClick={() => onNavigateEmbedded('sathi', { sessionId: activeQuizSession?.id })}
                      className="min-h-[44px] px-4 rounded-xl bg-gradient-to-r from-[#9333EA] via-[#4F46E5] to-[#2563EB] text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                    >
                      <Users className="w-4 h-4" aria-hidden="true" />
                      {isNe ? 'सिकाऔँ साथीमा जानुहोस्' : 'Open Sikau Sathi'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigateEmbedded('passports')}
                      className="min-h-[44px] px-4 rounded-xl border border-[#E2E6F8] dark:border-[#252E63] text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                    >
                      <Award className="w-4 h-4" aria-hidden="true" />
                      {isNe ? 'पूरा ई-पासपोर्ट खोल्नुहोस्' : 'Open full E-Passport'}
                    </button>
                  </>
                ) : (
                  <>
                    <Link
                      href={`/teacher/sathi/?sessionId=${encodeURIComponent(activeQuizSession?.id || '')}`}
                      className="min-h-[44px] px-4 rounded-xl bg-gradient-to-r from-[#9333EA] via-[#4F46E5] to-[#2563EB] text-white text-sm font-bold inline-flex items-center gap-2 no-underline"
                    >
                      <Users className="w-4 h-4" aria-hidden="true" />
                      {isNe ? 'सिकाऔँ साथीमा जानुहोस्' : 'Open Sikau Sathi'}
                    </Link>
                    <Link
                      href="/teacher/passports/"
                      className="min-h-[44px] px-4 rounded-xl border border-[#E2E6F8] dark:border-[#252E63] text-sm font-bold inline-flex items-center gap-2 no-underline text-inherit"
                    >
                      <Award className="w-4 h-4" aria-hidden="true" />
                      {isNe ? 'पूरा ई-पासपोर्ट खोल्नुहोस्' : 'Open full E-Passport'}
                    </Link>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
