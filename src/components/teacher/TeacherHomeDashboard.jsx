'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Award,
  CalendarClock,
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
  const rosterByLearner = useMemo(() => {
    const map = new Map();
    for (const r of roster) {
      map.set(r.learnerId, r);
    }
    return map;
  }, [roster]);

  const sessions = useMemo(() => workspace?.sessions || [], [workspace]);

  const latestUnderstanding = useMemo(() => {
    const list = sessions.filter(
      (s) => (s.sessionType || s.session_type) === 'understanding_check'
    );
    if (list.length === 0) return null;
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

  const upcomingFollowUps = useMemo(() => {
    const reviews = Array.isArray(workspace?.skillReviews) ? workspace.skillReviews : [];
    const skills = Array.isArray(workspace?.skills) ? workspace.skills : [];
    const skillMap = new Map(skills.map((s) => [s.id, s]));
    return reviews
      .filter((r) => Boolean(r.nextCheckDate) && rosterByLearner.has(r.learnerId))
      .sort((a, b) => String(a.nextCheckDate).localeCompare(String(b.nextCheckDate)))
      .slice(0, 4)
      .map((r) => {
        const student = rosterByLearner.get(r.learnerId);
        const skill = skillMap.get(r.skillId);
        return {
          id: r.id,
          learnerId: r.learnerId,
          studentName: student?.fullName || '',
          skillName: isNe ? skill?.titleNe || skill?.titleEn || r.skillId : skill?.titleEn || r.skillId,
          nextCheckDate: r.nextCheckDate,
          nextStep: isNe ? r.nextStepNe || r.nextStepEn : r.nextStepEn || r.nextStepNe,
        };
      });
  }, [workspace?.skillReviews, workspace?.skills, rosterByLearner, isNe]);

  const recentLessons = useMemo(() => {
    return [...sessions]
      .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
      .slice(0, 4);
  }, [sessions]);

  const hasResponses = Boolean(latestUnderstanding && latestUnderstanding.summary.respondedCount > 0);

  return (
    <div className="space-y-5 max-w-5xl">
      {/* Greeting + Active Class */}
      <section className="space-y-1">
        <h1 className="text-xl sm:text-2xl font-extrabold text-[#161736] dark:text-white tracking-tight">
          {firstName
            ? isNe
              ? `नमस्ते, ${firstName}!`
              : `Good morning, ${firstName}!`
            : isNe
              ? 'नमस्ते!'
              : 'Good morning!'}
        </h1>
        <p className="text-sm font-semibold text-[#59627A] dark:text-[#B8C1E0]">
          {activeClass
            ? `${activeClass.name}${workspace?.subject ? ` • ${isNe ? workspace.subject.nameNe || workspace.subject.nameEn : workspace.subject.nameEn}` : ''} • ${roster.length} ${isNe ? 'विद्यार्थी' : 'students'}`
            : loading
              ? isNe
                ? 'कक्षा लोड हुँदैछ...'
                : 'Loading class...'
              : ''}
        </p>
      </section>

      {/* Primary Hero Action Card — Above the fold on 360x800 & 390x844 */}
      <section
        aria-label={isNe ? 'कक्षा बुझाइ जाँच' : 'Quick classroom check'}
        className="relative overflow-hidden rounded-2xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] p-5 sm:p-7 shadow-sm space-y-4"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 w-64 h-64 rounded-full bg-radial from-[#8B5CF6]/18 via-[#3B82F6]/8 to-transparent blur-2xl"
        />
        <div className="relative space-y-1.5">
          <h2 className="text-lg sm:text-xl font-extrabold text-[#161736] dark:text-white m-0">
            {isNe ? 'तपाईंको कक्षाको बुझाइ कस्तो छ?' : 'How is your class doing?'}
          </h2>
          <p className="text-sm text-[#59627A] dark:text-[#B8C1E0] m-0">
            {isNe
              ? 'विद्यार्थीलाई कार्ड घुमाउन लगाएर तुरुन्त प्रतिक्रिया सुन्नुहोस्, वा वैकल्पिक क्विज लिनुहोस्।'
              : 'Ask your class if the lesson makes sense in one tap, or run an optional quiz.'}
          </p>
        </div>

        <div className="relative flex flex-col sm:flex-row gap-3 pt-1">
          {onNavigateEmbedded ? (
            <button
              type="button"
              onClick={() => onNavigateEmbedded('pulse', { mode: 'understanding', autostart: true })}
              className="flex-1 min-h-[52px] px-5 rounded-xl bg-gradient-to-r from-[#9333EA] via-[#4F46E5] to-[#2563EB] hover:brightness-110 text-white font-bold text-base flex items-center justify-center gap-2.5 shadow-md cursor-pointer"
            >
              <Camera className="w-5 h-5" aria-hidden="true" />
              <span>{isNe ? 'बुझाइ जाँच्नुहोस्' : 'Check Understanding'}</span>
            </button>
          ) : (
            <Link
              href="/teacher/pulse/?mode=understanding&autostart=1"
              className="flex-1 min-h-[52px] px-5 rounded-xl bg-gradient-to-r from-[#9333EA] via-[#4F46E5] to-[#2563EB] hover:brightness-110 text-white font-bold text-base flex items-center justify-center gap-2.5 shadow-md no-underline"
            >
              <Camera className="w-5 h-5" aria-hidden="true" />
              <span>{isNe ? 'बुझाइ जाँच्नुहोस्' : 'Check Understanding'}</span>
            </Link>
          )}

          {onNavigateEmbedded ? (
            <button
              type="button"
              onClick={() => onNavigateEmbedded('pulse', { mode: 'quiz' })}
              className="sm:w-auto min-h-[52px] px-5 rounded-xl border border-[#E2E6F8] dark:border-[#252E63] bg-[#F7F8FF] dark:bg-[#0D1235] hover:border-[#6941D9] text-[#161736] dark:text-white font-bold text-sm sm:text-base flex items-center justify-center gap-2 cursor-pointer"
            >
              <ClipboardCheck className="w-5 h-5 text-[#6941D9] dark:text-[#22D3EE]" aria-hidden="true" />
              <span>{isNe ? 'क्विज सुरु गर्नुहोस्' : 'Start Quiz'}</span>
            </button>
          ) : (
            <Link
              href="/teacher/pulse/?mode=quiz"
              className="sm:w-auto min-h-[52px] px-5 rounded-xl border border-[#E2E6F8] dark:border-[#252E63] bg-[#F7F8FF] dark:bg-[#0D1235] hover:border-[#6941D9] text-[#161736] dark:text-white font-bold text-sm sm:text-base flex items-center justify-center gap-2 no-underline"
            >
              <ClipboardCheck className="w-5 h-5 text-[#6941D9] dark:text-[#22D3EE]" aria-hidden="true" />
              <span>{isNe ? 'क्विज सुरु गर्नुहोस्' : 'Start Quiz'}</span>
            </Link>
          )}
        </div>
      </section>

      {/* Secondary Cards: Last Classroom Feedback, Students Requesting Help, Upcoming Follow-ups */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Last Classroom Feedback */}
        <section className="rounded-2xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#59627A] dark:text-[#B8C1E0]">
              {isNe ? 'पछिल्लो कक्षा प्रतिक्रिया' : 'Last Classroom Feedback'}
            </h2>
            {latestUnderstanding?.session?.mode === 'fixture' ? (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#6941D9]/10 dark:bg-[#8B5CF6]/20 text-[#6941D9] dark:text-[#C4B5FD]">
                {isNe ? 'नमुना पाठ' : 'Sample Lesson'}
              </span>
            ) : null}
          </div>

          {hasResponses ? (
            <div className="space-y-2.5">
              <div className="font-bold text-base text-[#161736] dark:text-white">
                {latestUnderstanding.session.title}
              </div>
              <p className="text-sm text-[#59627A] dark:text-[#B8C1E0]">
                {isNe
                  ? latestUnderstanding.summary.summaryNe || latestUnderstanding.summary.recommendedActionNe
                  : latestUnderstanding.summary.summaryEn || latestUnderstanding.summary.recommendedActionEn}
              </p>
              <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-[#59627A] dark:text-[#B8C1E0]">
                <span>
                  {latestUnderstanding.summary.respondedCount}/{latestUnderstanding.summary.totalRoster}{' '}
                  {isNe ? 'उत्तर' : 'responded'}
                </span>
                <span>•</span>
                <span className="text-[#059669] dark:text-[#34D399]">
                  {latestUnderstanding.summary.counts.A} {isNe ? 'बुझेँ' : 'understood'}
                </span>
              </div>
              {onNavigateEmbedded ? (
                <button
                  type="button"
                  onClick={() => onNavigateEmbedded('pulse', { mode: 'understanding', sessionId: latestUnderstanding.session.id })}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#6941D9] dark:text-[#22D3EE] hover:underline cursor-pointer"
                >
                  {isNe ? 'विवरण हेर्नुहोस्' : 'Open check details'}
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              ) : (
                <Link
                  href={`/teacher/pulse/?mode=understanding&sessionId=${encodeURIComponent(latestUnderstanding.session.id)}`}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#6941D9] dark:text-[#22D3EE] hover:underline no-underline"
                >
                  {isNe ? 'विवरण हेर्नुहोस्' : 'Open check details'}
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              )}
            </div>
          ) : (
            <p className="text-sm font-medium text-[#59627A] dark:text-[#B8C1E0]">
              {isNe
                ? 'विद्यार्थीको प्रतिक्रिया पर्खिँदैछ।'
                : 'Waiting for student responses.'}
            </p>
          )}
        </section>

        {/* Students Requesting Help */}
        <section className="rounded-2xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#59627A] dark:text-[#B8C1E0] flex items-center gap-1.5">
              <MessageSquareHeart className="w-4 h-4 text-[#6941D9] dark:text-[#22D3EE]" aria-hidden="true" />
              {isNe ? 'सहयोग मागेका विद्यार्थी (गोप्य)' : 'Students Requesting Help (Private)'}
            </h2>
          </div>

          {helpRequests.length > 0 ? (
            <ul className="divide-y divide-[#E2E6F8] dark:divide-[#252E63]">
              {helpRequests.map((student) => (
                <li key={student.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-sm text-[#161736] dark:text-white truncate">
                      {student.fullName}
                    </div>
                    <div className="text-xs text-[#59627A] dark:text-[#B8C1E0]">
                      {student.localAlias} • {isNe ? 'सहयोग अनुरोध' : 'Requested help'}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {onNavigateEmbedded ? (
                      <button
                        type="button"
                        onClick={() => onNavigateEmbedded('passports', { learnerId: student.learnerId })}
                        className="min-h-[36px] px-3 rounded-xl bg-[#F7F8FF] dark:bg-[#18204D] border border-[#E2E6F8] dark:border-[#252E63] text-xs font-bold cursor-pointer"
                      >
                        {isNe ? 'पासपोर्ट' : 'Passport'}
                      </button>
                    ) : (
                      <Link
                        href={`/teacher/passports/?learnerId=${encodeURIComponent(student.learnerId)}`}
                        className="inline-flex items-center min-h-[36px] px-3 rounded-xl bg-[#F7F8FF] dark:bg-[#18204D] border border-[#E2E6F8] dark:border-[#252E63] text-xs font-bold text-[#161736] dark:text-white no-underline"
                      >
                        {isNe ? 'पासपोर्ट' : 'Passport'}
                      </Link>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-[#59627A] dark:text-[#B8C1E0]">
              {isNe ? 'अहिले व्यक्तिगत सहयोगको अनुरोध छैन।' : 'No individual help requests waiting.'}
            </p>
          )}

          {onNavigateEmbedded ? (
            <button
              type="button"
              onClick={() => onNavigateEmbedded('sathi')}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#6941D9] dark:text-[#22D3EE] hover:underline cursor-pointer"
            >
              <Users className="w-3.5 h-3.5" aria-hidden="true" />
              {isNe ? 'सिकाऔँ साथीमा जानुहोस्' : 'Open Sikau Sathi'}
            </button>
          ) : (
            <Link
              href="/teacher/sathi/"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#6941D9] dark:text-[#22D3EE] hover:underline no-underline"
            >
              <Users className="w-3.5 h-3.5" aria-hidden="true" />
              {isNe ? 'सिकाऔँ साथीमा जानुहोस्' : 'Open Sikau Sathi'}
            </Link>
          )}
        </section>
      </div>

      {/* Bottom Row: Upcoming Follow-Ups & Recent Classroom Activities */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Upcoming Follow-Ups */}
        <section className="rounded-2xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#59627A] dark:text-[#B8C1E0] flex items-center gap-1.5">
              <CalendarClock className="w-4 h-4 text-[#2563EB] dark:text-[#22D3EE]" aria-hidden="true" />
              {isNe ? 'आगामी पुनः जाँचहरू' : 'Upcoming Follow-ups'}
            </h2>
            {onNavigateEmbedded ? (
              <button
                type="button"
                onClick={() => onNavigateEmbedded('passports')}
                className="text-xs font-bold text-[#6941D9] dark:text-[#22D3EE] hover:underline cursor-pointer"
              >
                {isNe ? 'ई-पासपोर्ट' : 'E-Passport'}
              </button>
            ) : (
              <Link
                href="/teacher/passports/"
                className="text-xs font-bold text-[#6941D9] dark:text-[#22D3EE] hover:underline no-underline"
              >
                {isNe ? 'ई-पासपोर्ट' : 'E-Passport'}
              </Link>
            )}
          </div>

          {upcomingFollowUps.length === 0 ? (
            <p className="text-sm text-[#59627A] dark:text-[#B8C1E0]">
              {isNe ? 'तोकिएको आगामी पुनः जाँच मिति छैन।' : 'No follow-up dates scheduled yet.'}
            </p>
          ) : (
            <ul className="divide-y divide-[#E2E6F8] dark:divide-[#252E63]">
              {upcomingFollowUps.map((item) => (
                <li key={item.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-sm text-[#161736] dark:text-white truncate">
                      {item.studentName} · {item.skillName}
                    </div>
                    <div className="text-xs text-[#59627A] dark:text-[#B8C1E0] truncate">
                      {item.nextCheckDate}{item.nextStep ? ` • ${item.nextStep}` : ''}
                    </div>
                  </div>
                  <Link
                    href={`/teacher/passports/?learnerId=${encodeURIComponent(item.learnerId)}`}
                    className="shrink-0 min-h-[34px] px-3 inline-flex items-center rounded-xl border border-[#E2E6F8] dark:border-[#252E63] text-xs font-bold no-underline text-inherit hover:border-[#6941D9]"
                  >
                    {isNe ? 'खोल्नुहोस्' : 'View'}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Recent Classroom Activities */}
        <section className="rounded-2xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#59627A] dark:text-[#B8C1E0]">
              {isNe ? 'हालैका कक्षा पाठहरू' : 'Recent Classroom Activities'}
            </h2>
            {onNavigateEmbedded ? (
              <button
                type="button"
                onClick={() => onNavigateEmbedded('passports')}
                className="inline-flex items-center gap-1 text-xs font-bold text-[#6941D9] dark:text-[#22D3EE] hover:underline cursor-pointer"
              >
                <Award className="w-3.5 h-3.5" aria-hidden="true" />
                {isNe ? 'सबै ई-पासपोर्ट' : 'All E-Passports'}
              </button>
            ) : (
              <Link
                href="/teacher/passports/"
                className="inline-flex items-center gap-1 text-xs font-bold text-[#6941D9] dark:text-[#22D3EE] hover:underline no-underline"
              >
                <Award className="w-3.5 h-3.5" aria-hidden="true" />
                {isNe ? 'सबै ई-पासपोर्ट' : 'All E-Passports'}
              </Link>
            )}
          </div>

          {recentLessons.length === 0 ? (
            <p className="text-sm text-[#59627A] dark:text-[#B8C1E0]">
              {isNe ? 'विद्यार्थीको प्रतिक्रिया पर्खिँदैछ।' : 'Waiting for student responses.'}
            </p>
          ) : (
            <div className="divide-y divide-[#E2E6F8] dark:divide-[#252E63]">
              {recentLessons.map((ses) => {
                const isUnderstanding = (ses.sessionType || ses.session_type) === 'understanding_check';
                return (
                  <div key={ses.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-sm text-[#161736] dark:text-white truncate">
                        {ses.title}
                      </div>
                      <div className="text-xs text-[#59627A] dark:text-[#B8C1E0]">
                        {isUnderstanding
                          ? isNe
                            ? 'बुझाइ जाँच'
                            : 'Understanding Check'
                          : isNe
                            ? 'क्विज'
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
                        className="min-h-[36px] px-3 rounded-xl border border-[#E2E6F8] dark:border-[#252E63] text-xs font-bold hover:border-[#6941D9] cursor-pointer shrink-0"
                      >
                        {isNe ? 'खोल्नुहोस्' : 'Open'}
                      </button>
                    ) : (
                      <Link
                        href={`/teacher/pulse/?mode=${isUnderstanding ? 'understanding' : 'quiz'}&sessionId=${encodeURIComponent(ses.id)}`}
                        className="inline-flex items-center min-h-[36px] px-3 rounded-xl border border-[#E2E6F8] dark:border-[#252E63] text-xs font-bold text-[#161736] dark:text-white hover:border-[#6941D9] no-underline shrink-0"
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
    </div>
  );
}
