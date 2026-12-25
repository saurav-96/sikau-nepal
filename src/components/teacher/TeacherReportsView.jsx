'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { BarChart3, Printer } from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import { useTeacherWorkspace } from '@/components/teacher/TeacherWorkspaceContext';
import { summarizeUnderstandingCheck, UNDERSTANDING_LEGEND_V1 } from '@/lib/domain/understanding';

export default function TeacherReportsView() {
  const { lang } = useI18n();
  const isNe = lang === 'ne';
  const { classes, selectedClassId, workspace } = useTeacherWorkspace();

  const activeClass = useMemo(
    () => classes.find((c) => c.id === selectedClassId) || workspace?.class || null,
    [classes, selectedClassId, workspace]
  );

  const roster = useMemo(() => workspace?.roster || [], [workspace]);
  const sessions = useMemo(() => workspace?.sessions || [], [workspace]);
  const skillReviews = useMemo(() => workspace?.skillReviews || [], [workspace]);

  const understandingRows = useMemo(() => {
    return sessions
      .filter((s) => (s.sessionType || s.session_type) === 'understanding_check')
      .map((ses) => {
        const sum =
          ses.understandingSummary ||
          summarizeUnderstandingCheck({
            totalRoster: roster.length,
            responses: ses.responses || [],
            paperTally: ses.questions?.[0]?.paperTallyJson || null,
            legend: ses.responseLegend || UNDERSTANDING_LEGEND_V1,
          });
        return { id: ses.id, title: ses.title, summary: sum };
      });
  }, [sessions, roster.length]);

  const quizRows = useMemo(() => {
    return sessions.filter((s) => (s.sessionType || s.session_type || 'quiz') === 'quiz');
  }, [sessions]);

  return (
    <div className="space-y-5 max-w-5xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-[#161736] dark:text-white flex items-center gap-2">
            <BarChart3 className="w-6 h-6 text-[#6941D9] dark:text-[#8B5CF6]" aria-hidden="true" />
            <span>{isNe ? 'कक्षा प्रतिवेदन' : 'Classroom Reports'}</span>
          </h1>
          <p className="text-xs sm:text-sm text-[#59627A] dark:text-[#B8C1E0]">
            {activeClass ? `${activeClass.name} · ` : ''}
            {isNe
              ? 'सुरक्षित गरिएका बुझाइ जाँच, क्विज र सीप समीक्षाको वास्तविक सारांश।'
              : 'Summary derived directly from recorded understanding checks, quizzes, and teacher reviews.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="no-print inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] text-xs sm:text-sm font-bold cursor-pointer self-start"
        >
          <Printer className="w-4 h-4 text-[#6941D9] dark:text-[#22D3EE]" aria-hidden="true" />
          <span>{isNe ? 'प्रतिवेदन प्रिन्ट' : 'Print Report'}</span>
        </button>
      </div>

      {/* Stored Summary Counters */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { en: 'Students', ne: 'विद्यार्थी', val: roster.length },
          { en: 'Understanding Checks', ne: 'बुझाइ जाँच', val: understandingRows.length },
          { en: 'Quizzes', ne: 'क्विजहरू', val: quizRows.length },
          { en: 'Saved Reviews', ne: 'समीक्षाहरू', val: skillReviews.length },
        ].map((card) => (
          <div
            key={card.en}
            className="rounded-2xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] p-4"
          >
            <div className="text-xs font-semibold text-[#59627A] dark:text-[#B8C1E0]">
              {isNe ? card.ne : card.en}
            </div>
            <div className="mt-1 text-2xl font-extrabold text-[#161736] dark:text-white">
              {card.val}
            </div>
          </div>
        ))}
      </div>

      {/* Understanding Checks Table (Accessible table alternative) */}
      <section className="rounded-2xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] p-5 space-y-3">
        <h2 className="text-base font-extrabold text-[#161736] dark:text-white">
          {isNe ? 'बुझाइ जाँच सारांश' : 'Reported Understanding Checks'}
        </h2>
        {understandingRows.length === 0 ? (
          <p className="text-sm text-[#59627A] dark:text-[#B8C1E0]">
            {isNe ? 'विद्यार्थीको प्रतिक्रिया पर्खिँदैछ।' : 'Waiting for student responses.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm border-collapse">
              <thead>
                <tr className="border-b border-[#E2E6F8] dark:border-[#252E63] text-[#59627A] dark:text-[#B8C1E0]">
                  <th className="py-2.5 pr-3">{isNe ? 'पाठ' : 'Session'}</th>
                  <th className="py-2.5 px-3">{isNe ? 'सहभागिता' : 'Responded'}</th>
                  <th className="py-2.5 px-3">A ({isNe ? 'बुझेँ' : 'Understood'})</th>
                  <th className="py-2.5 px-3">B ({isNe ? 'बिस्तारै' : 'Slow down'})</th>
                  <th className="py-2.5 px-3">C ({isNe ? 'उदाहरण' : 'Example'})</th>
                  <th className="py-2.5 pl-3">D ({isNe ? 'सहयोग' : 'Help'})</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E6F8] dark:divide-[#252E63]">
                {understandingRows.map((row) => (
                  <tr key={row.id}>
                    <td className="py-2.5 pr-3 font-bold">
                      <Link
                        href={`/teacher/pulse/?mode=understanding&sessionId=${encodeURIComponent(row.id)}`}
                        className="text-[#6941D9] dark:text-[#22D3EE] no-underline hover:underline"
                      >
                        {row.title}
                      </Link>
                    </td>
                    <td className="py-2.5 px-3">
                      {row.summary.respondedCount}/{row.summary.totalRoster}
                    </td>
                    <td className="py-2.5 px-3 font-bold">{row.summary.counts.A}</td>
                    <td className="py-2.5 px-3">{row.summary.counts.B}</td>
                    <td className="py-2.5 px-3">{row.summary.counts.C}</td>
                    <td className="py-2.5 pl-3">{row.summary.counts.D}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Quiz Pareto Summary Table */}
      <section className="rounded-2xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] p-5 space-y-3">
        <h2 className="text-base font-extrabold text-[#161736] dark:text-white">
          {isNe ? 'क्विज र सिकाइ कठिनाइ सारांश' : 'Quiz & Error Diagnosis Summary'}
        </h2>
        {quizRows.length === 0 ? (
          <p className="text-sm text-[#59627A] dark:text-[#B8C1E0]">
            {isNe ? 'अहिलेसम्म क्विज अभिलेख छैन।' : 'No quiz sessions recorded yet.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm border-collapse">
              <thead>
                <tr className="border-b border-[#E2E6F8] dark:border-[#252E63] text-[#59627A] dark:text-[#B8C1E0]">
                  <th className="py-2.5 pr-3">{isNe ? 'क्विज' : 'Quiz'}</th>
                  <th className="py-2.5 px-3">{isNe ? 'उत्तर' : 'Answered'}</th>
                  <th className="py-2.5 px-3">{isNe ? 'सही' : 'Correct'}</th>
                  <th className="py-2.5 pl-3">{isNe ? 'गल्ती' : 'Needs Practice'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E6F8] dark:divide-[#252E63]">
                {quizRows.map((qz) => (
                  <tr key={qz.id}>
                    <td className="py-2.5 pr-3 font-bold">
                      <Link
                        href={`/teacher/pulse/?mode=quiz&sessionId=${encodeURIComponent(qz.id)}`}
                        className="text-[#6941D9] dark:text-[#22D3EE] no-underline hover:underline"
                      >
                        {qz.title}
                      </Link>
                    </td>
                    <td className="py-2.5 px-3">{qz.pareto?.answeredCount ?? 0}</td>
                    <td className="py-2.5 px-3 font-bold text-[#059669] dark:text-[#34D399]">
                      {qz.pareto?.correctCount ?? 0}
                    </td>
                    <td className="py-2.5 pl-3">{qz.pareto?.wrongCount ?? 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
