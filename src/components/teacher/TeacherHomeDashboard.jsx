'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Award,
  Camera,
  ClipboardCheck,
  MessageSquareHeart,
  Users,
} from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import { useTeacherWorkspace } from '@/components/teacher/TeacherWorkspaceContext';
import { summarizeUnderstandingCheck, UNDERSTANDING_LEGEND_V1 } from '@/lib/domain/understanding';

export default function TeacherHomeDashboard({ onNavigateEmbedded = null }) {
  const { lang } = useI18n();
  const isNe = lang === 'ne';
  const { user, classes, selectedClassId, workspace, loading } = useTeacherWorkspace();

  const activeClass = useMemo(
    () => classes.find((c) => c.id === selectedClassId) || workspace?.class || null,
    [classes, selectedClassId, workspace]
  );

  const firstName = useMemo(() => {
    const raw = String(user?.fullName || '').trim();
    if (!raw) return '';
    return raw.split(/\s+/)[0];
  }, [user?.fullName]);

  const roster = useMemo(() => workspace?.roster || [], [workspace]);
  const rosterByEnrolment = useMemo(() => {
    const map = new Map();
    for (const r of roster) {
      map.set(r.id || r.enrolmentId, r);
    }
    return map;
  }, [roster]);

  const sessions = useMemo(() => workspace?.sessions || [], [workspace]);

  const latestUnderstanding = useMemo(() => {
    const list = sessions.filter(
      (s) => (s.sessionType || s.session_type) === 'understanding_check'
    );
    if (list.length === 0) return null;
    // Prefer newest live check; fall back to sample check
    const sorted = [...list].sort((a, b) => {
      if (a.mode !== b.mode) return a.mode === 'live' ? -1 : 1;
      return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
    });
    const ses = sorted[0];
    const summary =
      ses.understandingSummary ||
      summarizeUnderstandingCheck({
        totalRoster: roster.length,
        responses: ses.responses || [],
        paperTally: ses.questions?.[0]?.paperTallyJson || null,
        legend: ses.responseLegend || UNDERSTANDING_LEGEND_V1,
      });
    return { session: ses, summary };
  }, [sessions, roster.length]);

  const helpRequests = useMemo(() => {
    if (!latestUnderstanding?.summary?.helpRequestEnrolmentIds?.length) return [];
    return latestUnderstanding.summary.helpRequestEnrolmentIds
      .map((enrolId) => rosterByEnrolment.get(enrolId))
      .filter(Boolean);
  }, [latestUnderstanding, rosterByEnrolment]);

  const recentLessons = useMemo(() => {
    return [...sessions]
      .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
      .slice(0, 4);
  }, [sessions]);

  const openPulseUnderstanding = () => {
    if (onNavigateEmbedded) {
      onNavigateEmbedded('pulse', { mode: 'understanding', autostart: true });
    }
  };

  const openPulseQuiz = () => {
    if (onNavigateEmbedded) {
      onNavigateEmbedded('pulse', { mode: 'quiz' });
    }
  };

  return (
    <div className="space-y-5 max-w-4xl">
      {/* Greeting + Active Class */}
      <section className="space-y-1">
        <h1 className="text-xl sm:text-2xl font-extrabold text-[#122F46] dark:text-white tracking-tight">
          {firstName
            ? isNe
              ? `नमस्ते, ${firstName}!`
              : `Good morning, ${firstName}!`
            : isNe
              ? 'नमस्ते!'
              : 'Good morning!'}
        </h1>
        <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
          {activeClass
            ? `${activeClass.name}${workspace?.subject ? ` • ${isNe ? workspace.subject.nameNe || workspace.subject.nameEn : workspace.subject.nameEn}` : ''} • ${roster.length} ${isNe ? 'विद्यार्थी' : 'students'}`
            : loading
              ? isNe
                ? 'कक्षा लोड हुँदैछ...'
                : 'Loading class...'
              : ''}
        </p>
      </section>

      {/* Primary Hero Card — Immediately visible above the fold at 360x800 & 390x844 */}
      <section
        aria-label={isNe ? 'कक्षा बुझाइ जाँच' : 'Quick classroom check'}
        className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#122333] p-5 sm:p-7 shadow-sm space-y-4"
      >
        <div className="space-y-1.5">
          <h2 className="text-lg sm:text-xl font-extrabold text-[#122F46] dark:text-white">
            {isNe ? 'तपाईंको कक्षाको बुझाइ कस्तो छ?' : 'How is your class doing?'}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {isNe
              ? 'विद्यार्थीलाई कार्ड घुमाउन लगाएर तुरुन्त प्रतिक्रिया सुन्नुहोस्, वा वैकल्पिक क्विज लिनुहोस्।'
              : 'Ask your class if the lesson makes sense in one tap, or run an optional quiz.'}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 pt-1">
          {onNavigateEmbedded ? (
            <button
              type="button"
              onClick={openPulseUnderstanding}
              className="flex-1 min-h-[52px] px-5 rounded-xl bg-[#006E64] hover:bg-[#005850] text-white font-bold text-base flex items-center justify-center gap-2.5 shadow-sm cursor-pointer"
            >
              <Camera className="w-5 h-5" aria-hidden="true" />
              <span>{isNe ? 'बुझाइ जाँच्नुहोस्' : 'Check Understanding'}</span>
            </button>
          ) : (
            <Link
              href="/teacher/pulse/?mode=understanding&autostart=1"
              className="flex-1 min-h-[52px] px-5 rounded-xl bg-[#006E64] hover:bg-[#005850] text-white font-bold text-base flex items-center justify-center gap-2.5 shadow-sm no-underline"
            >
              <Camera className="w-5 h-5" aria-hidden="true" />
              <span>{isNe ? 'बुझाइ जाँच्नुहोस्' : 'Check Understanding'}</span>
            </Link>
          )}

          {onNavigateEmbedded ? (
            <button
              type="button"
              onClick={openPulseQuiz}
              className="sm:w-auto min-h-[52px] px-5 rounded-xl border-2 border-[#122F46]/20 dark:border-slate-600 hover:border-[#006E64] text-[#122F46] dark:text-white font-bold text-sm sm:text-base flex items-center justify-center gap-2 cursor-pointer"
            >
              <ClipboardCheck className="w-5 h-5 text-[#006E64] dark:text-[#2AB3A6]" aria-hidden="true" />
              <span>{isNe ? 'क्विज सुरु गर्नुहोस्' : 'Start Quiz'}</span>
            </button>
          ) : (
            <Link
              href="/teacher/pulse/?mode=quiz"
              className="sm:w-auto min-h-[52px] px-5 rounded-xl border-2 border-[#122F46]/20 dark:border-slate-600 hover:border-[#006E64] text-[#122F46] dark:text-white font-bold text-sm sm:text-base flex items-center justify-center gap-2 no-underline"
            >
              <ClipboardCheck className="w-5 h-5 text-[#006E64] dark:text-[#2AB3A6]" aria-hidden="true" />
              <span>{isNe ? 'क्विज सुरु गर्नुहोस्' : 'Start Quiz'}</span>
            </Link>
          )}
        </div>
      </section>

      {/* Secondary Cards: Last Check Takeaway & Private Follow-Up Requests */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <section className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#122333] p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-extrabold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              {isNe ? 'पछिल्लो जाँचको सारांश' : 'Last Check Takeaway'}
            </h2>
            {latestUnderstanding?.session?.mode === 'fixture' ? (
              <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 dark:bg-amber-900/40 text-amber-900 dark:text-[#FFC47A]">
                {isNe ? 'नमुना पाठ' : 'Sample Lesson'}
              </span>
            ) : null}
          </div>

          {latestUnderstanding ? (
            <div className="space-y-2.5">
              <div className="font-bold text-base text-[#122F46] dark:text-white">
                {latestUnderstanding.session.title}
              </div>
              <p className="text-sm text-slate-700 dark:text-slate-200">
                {isNe
                  ? latestUnderstanding.summary.summaryNe || latestUnderstanding.summary.recommendedActionNe
                  : latestUnderstanding.summary.summaryEn || latestUnderstanding.summary.recommendedActionEn}
              </p>
              <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-slate-600 dark:text-slate-300">
                <span>
                  {latestUnderstanding.summary.respondedCount}/{latestUnderstanding.summary.totalRoster}{' '}
                  {isNe ? 'उत्तर' : 'responded'}
                </span>
                <span>•</span>
                <span>
                  {latestUnderstanding.summary.counts.A} {isNe ? 'बुझेँ' : 'understood'}
                </span>
              </div>
              {onNavigateEmbedded ? (
                <button
                  type="button"
                  onClick={() => onNavigateEmbedded('pulse', { mode: 'understanding', sessionId: latestUnderstanding.session.id })}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#006E64] dark:text-[#2AB3A6] hover:underline cursor-pointer"
                >
                  {isNe ? 'विवरण हेर्नुहोस्' : 'Open check details'}
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              ) : (
                <Link
                  href={`/teacher/pulse/?mode=understanding&sessionId=${encodeURIComponent(latestUnderstanding.session.id)}`}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#006E64] dark:text-[#2AB3A6] hover:underline no-underline"
                >
                  {isNe ? 'विवरण हेर्नुहोस्' : 'Open check details'}
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              )}
            </div>
          ) : (
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {isNe
                ? 'अझै जाँच भएको छैन। सुरु गर्न "बुझाइ जाँच्नुहोस्" थिच्नुहोस्।'
                : 'No checks yet. Tap Check Understanding to start.'}
            </p>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#122333] p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-extrabold uppercase tracking-wide text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <MessageSquareHeart className="w-4 h-4 text-[#006E64] dark:text-[#2AB3A6]" aria-hidden="true" />
              {isNe ? 'सहयोग मागेका विद्यार्थी (गोप्य)' : 'Students Requesting Help (Private)'}
            </h2>
          </div>

          {helpRequests.length > 0 ? (
            <ul className="divide-y divide-slate-200 dark:divide-slate-700">
              {helpRequests.map((student) => (
                <li key={student.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-sm text-[#122F46] dark:text-white truncate">
                      {student.fullName}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {student.localAlias} • {isNe ? 'व्यक्तिगत सहयोग अनुरोध' : 'Requested individual help'}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {onNavigateEmbedded ? (
                      <button
                        type="button"
                        onClick={() => onNavigateEmbedded('passports', { learnerId: student.learnerId })}
                        className="min-h-[36px] px-3 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-bold text-[#122F46] dark:text-white cursor-pointer"
                      >
                        {isNe ? 'पासपोर्ट' : 'Passport'}
                      </button>
                    ) : (
                      <Link
                        href={`/teacher/passports/?learnerId=${encodeURIComponent(student.learnerId)}`}
                        className="inline-flex items-center min-h-[36px] px-3 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-bold text-[#122F46] dark:text-white no-underline"
                      >
                        {isNe ? 'पासपोर्ट' : 'Passport'}
                      </Link>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {isNe ? 'अहिले व्यक्तिगत सहयोगको अनुरोध छैन।' : 'No individual help requests waiting.'}
            </p>
          )}

          {onNavigateEmbedded ? (
            <button
              type="button"
              onClick={() => onNavigateEmbedded('sathi')}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#006E64] dark:text-[#2AB3A6] hover:underline cursor-pointer"
            >
              <Users className="w-3.5 h-3.5" aria-hidden="true" />
              {isNe ? 'सिकाऔँ साथीमा जानुहोस्' : 'Open Sikau Sathi'}
            </button>
          ) : (
            <Link
              href="/teacher/sathi/"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#006E64] dark:text-[#2AB3A6] hover:underline no-underline"
            >
              <Users className="w-3.5 h-3.5" aria-hidden="true" />
              {isNe ? 'सिकाऔँ साथीमा जानुहोस्' : 'Open Sikau Sathi'}
            </Link>
          )}
        </section>
      </div>

      {/* Recent Classroom Activities */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#122333] p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-extrabold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            {isNe ? 'हालैका कक्षा पाठहरू' : 'Recent Classroom Activities'}
          </h2>
          {onNavigateEmbedded ? (
            <button
              type="button"
              onClick={() => onNavigateEmbedded('passports')}
              className="inline-flex items-center gap-1 text-xs font-bold text-[#006E64] dark:text-[#2AB3A6] hover:underline cursor-pointer"
            >
              <Award className="w-3.5 h-3.5" aria-hidden="true" />
              {isNe ? 'सबै ई-पासपोर्ट' : 'All E-Passports'}
            </button>
          ) : (
            <Link
              href="/teacher/passports/"
              className="inline-flex items-center gap-1 text-xs font-bold text-[#006E64] dark:text-[#2AB3A6] hover:underline no-underline"
            >
              <Award className="w-3.5 h-3.5" aria-hidden="true" />
              {isNe ? 'सबै ई-पासपोर्ट' : 'All E-Passports'}
            </Link>
          )}
        </div>

        {recentLessons.length === 0 ? (
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {isNe ? 'कुनै पाठ फेला परेन।' : 'No recent lessons yet.'}
          </p>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-700">
            {recentLessons.map((ses) => {
              const isUnderstanding = (ses.sessionType || ses.session_type) === 'understanding_check';
              const isSample = ses.mode === 'fixture';
              return (
                <div key={ses.id} className="py-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sm text-[#122F46] dark:text-white">
                        {ses.title}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                          isSample
                            ? 'bg-amber-100 dark:bg-amber-900/40 text-amber-900 dark:text-[#FFC47A]'
                            : 'bg-teal-50 dark:bg-teal-900/40 text-[#006E64] dark:text-[#2AB3A6]'
                        }`}
                      >
                        {isSample
                          ? isNe
                            ? 'नमुना पाठ'
                            : 'Sample Lesson'
                          : isNe
                            ? 'प्रत्यक्ष पाठ'
                            : 'Live Lesson'}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {isUnderstanding
                        ? isNe
                          ? 'बुझाइ जाँच (अङ्क बिना)'
                          : 'Understanding Check (ungraded)'
                        : isNe
                          ? 'क्विज र सिकाइ जाँच'
                          : 'Quiz'}
                    </div>
                  </div>
                  {onNavigateEmbedded ? (
                    <button
                      type="button"
                      onClick={() =>
                        onNavigateEmbedded('pulse', {
                          mode: isUnderstanding ? 'understanding' : 'quiz',
                          sessionId: ses.id,
                        })
                      }
                      className="min-h-[38px] px-3 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-bold hover:border-[#006E64] cursor-pointer"
                    >
                      {isNe ? 'खोल्नुहोस्' : 'Open'}
                    </button>
                  ) : (
                    <Link
                      href={`/teacher/pulse/?mode=${isUnderstanding ? 'understanding' : 'quiz'}&sessionId=${encodeURIComponent(ses.id)}`}
                      className="inline-flex items-center min-h-[38px] px-3 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-bold text-[#122F46] dark:text-white hover:border-[#006E64] no-underline"
                    >
                      {isNe ? 'खोल्नुहोस्' : 'Open'}
                    </Link>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
