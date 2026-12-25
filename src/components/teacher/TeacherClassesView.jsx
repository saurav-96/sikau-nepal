'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Award, BookOpen, Camera, Printer, Search, Users } from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import { useTeacherWorkspace } from '@/components/teacher/TeacherWorkspaceContext';

export default function TeacherClassesView() {
  const { lang } = useI18n();
  const isNe = lang === 'ne';
  const { classes, selectedClassId, setSelectedClassId, workspace } = useTeacherWorkspace();
  const [query, setQuery] = useState('');

  const activeClass = useMemo(
    () => classes.find((c) => c.id === selectedClassId) || workspace?.class || null,
    [classes, selectedClassId, workspace]
  );

  const roster = useMemo(() => workspace?.roster || [], [workspace]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return roster;
    return roster.filter(
      (r) =>
        String(r.fullName || '').toLowerCase().includes(q) ||
        String(r.learnerRef || '').toLowerCase().includes(q) ||
        String(r.localAlias || '').toLowerCase().includes(q)
    );
  }, [roster, query]);

  return (
    <div className="space-y-5 max-w-5xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-[#161736] dark:text-white flex items-center gap-2">
            <BookOpen className="w-6 h-6 text-[#6941D9] dark:text-[#8B5CF6]" aria-hidden="true" />
            <span>{isNe ? 'मेरा कक्षाहरू' : 'My Classes'}</span>
          </h1>
          <p className="text-xs sm:text-sm text-[#59627A] dark:text-[#B8C1E0]">
            {isNe
              ? 'तपाईंलाई तोकिएका कक्षा, विद्यार्थी कार्ड नम्बर र पासपोर्ट विवरण।'
              : 'Your assigned classes, student card aliases, and quick classroom actions.'}
          </p>
        </div>

        <Link
          href="/print/cards/"
          className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] text-xs sm:text-sm font-bold text-[#161736] dark:text-white no-underline self-start"
        >
          <Printer className="w-4 h-4 text-[#6941D9] dark:text-[#22D3EE]" aria-hidden="true" />
          <span>{isNe ? 'कार्ड र कार्यपत्र प्रिन्ट' : 'Print Cards & Worksheets'}</span>
        </Link>
      </div>

      {/* Assigned Classes Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {classes.map((cls) => {
          const isCurrent = cls.id === selectedClassId;
          return (
            <button
              key={cls.id}
              type="button"
              onClick={() => setSelectedClassId(cls.id)}
              className={`text-left rounded-2xl border p-4 space-y-1.5 cursor-pointer transition-all ${
                isCurrent
                  ? 'border-[#6941D9] dark:border-[#8B5CF6] bg-[#6941D9]/8 dark:bg-[#8B5CF6]/15 shadow-xs'
                  : 'border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] hover:border-[#6941D9]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-extrabold text-sm text-[#161736] dark:text-white">
                  {cls.name}
                </span>
                {isCurrent ? (
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-gradient-to-r from-[#9333EA] to-[#2563EB] text-white">
                    {isNe ? 'सक्रिय' : 'Active'}
                  </span>
                ) : null}
              </div>
              <div className="text-xs text-[#59627A] dark:text-[#B8C1E0]">
                {cls.academicYear ? `${cls.academicYear} · ` : ''}
                {cls.subjectName || workspace?.subject?.nameEn || 'Mathematics'}
              </div>
            </button>
          );
        })}
      </div>

      {/* Quick Actions for Active Class */}
      {activeClass ? (
        <div className="rounded-2xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm font-bold">
            {activeClass.name} · {roster.length} {isNe ? 'विद्यार्थी' : 'students'}
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/teacher/pulse/?mode=understanding&autostart=1"
              className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-xl bg-gradient-to-r from-[#9333EA] via-[#4F46E5] to-[#2563EB] text-white text-xs font-bold no-underline"
            >
              <Camera className="w-4 h-4" aria-hidden="true" />
              {isNe ? 'बुझाइ जाँच्नुहोस्' : 'Check Understanding'}
            </Link>
            <Link
              href="/teacher/sathi/"
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl border border-[#E2E6F8] dark:border-[#252E63] text-xs font-bold text-[#161736] dark:text-white no-underline"
            >
              <Users className="w-4 h-4 text-[#6941D9] dark:text-[#22D3EE]" aria-hidden="true" />
              {isNe ? 'सिकाऔँ साथी' : 'Sikau Sathi'}
            </Link>
          </div>
        </div>
      ) : null}

      {/* Roster Search + List */}
      <div className="space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-[#59627A] dark:text-[#B8C1E0] absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={isNe ? 'विद्यार्थी वा कार्ड नम्बर खोज्नुहोस्...' : 'Search student name, card alias, or reference...'}
            aria-label={isNe ? 'विद्यार्थी खोज्नुहोस्' : 'Search class roster'}
            className="w-full min-h-[44px] pl-10 pr-3 rounded-xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] text-sm"
          />
        </div>

        <div className="rounded-2xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm border-collapse">
              <thead>
                <tr className="border-b border-[#E2E6F8] dark:border-[#252E63] bg-[#F7F8FF] dark:bg-[#0D1235] text-[#59627A] dark:text-[#B8C1E0]">
                  <th className="py-3 px-4 font-bold">{isNe ? 'कार्ड' : 'Card'}</th>
                  <th className="py-3 px-3 font-bold">{isNe ? 'विद्यार्थीको नाम' : 'Student Name'}</th>
                  <th className="py-3 px-3 font-bold">{isNe ? 'सन्दर्भ' : 'Learner Ref'}</th>
                  <th className="py-3 px-4 font-bold">{isNe ? 'ई-पासपोर्ट' : 'E-Passport'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E6F8] dark:divide-[#252E63]">
                {filtered.map((st) => (
                  <tr key={st.id}>
                    <td className="py-3 px-4 font-mono font-bold text-[#6941D9] dark:text-[#22D3EE]">
                      {st.localAlias}
                    </td>
                    <td className="py-3 px-3 font-bold text-[#161736] dark:text-white">
                      {st.fullName}
                    </td>
                    <td className="py-3 px-3 font-mono text-xs text-[#59627A] dark:text-[#B8C1E0]">
                      {st.learnerRef}
                    </td>
                    <td className="py-3 px-4">
                      <Link
                        href={`/teacher/passports/?learnerId=${encodeURIComponent(st.learnerId)}`}
                        className="inline-flex items-center gap-1 min-h-[34px] px-3 rounded-lg border border-[#E2E6F8] dark:border-[#252E63] text-xs font-bold text-[#6941D9] dark:text-[#22D3EE] no-underline hover:border-[#6941D9]"
                      >
                        <Award className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{isNe ? 'खोल्नुहोस्' : 'Open'}</span>
                      </Link>
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-[#59627A] dark:text-[#B8C1E0]">
                      {isNe ? 'कुनै विद्यार्थी भेटिएन।' : 'No students match your search.'}
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
