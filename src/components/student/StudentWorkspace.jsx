'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import PortalShell from '@/components/layout/PortalShell';
import StatusBanner from '@/components/layout/StatusBanner';
import { useAuth } from '@/components/providers/AppProviders';
import { useI18n } from '@/lib/i18n';
import {
  Printer,
  CheckCircle2,
  Sparkles,
  BookOpen,
  ClipboardList,
  MessageSquarePlus,
  Lock,
  Calendar,
} from 'lucide-react';

function reviewStatusBadge(status, isNe) {
  const s = String(status || '').toLowerCase();
  if (s === 'demonstrated') {
    return {
      label: isNe ? 'हासिल गरियो (Demonstrated)' : 'Demonstrated',
      cls: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-200 border-emerald-300 dark:border-emerald-700',
    };
  }
  if (s === 'practising' || s === 'practicing') {
    return {
      label: isNe ? 'अभ्यास गर्दै (Practising)' : 'Practising',
      cls: 'bg-amber-100 text-amber-950 dark:bg-amber-900/40 dark:text-amber-200 border-amber-300 dark:border-amber-700',
    };
  }
  return {
    label: isNe ? 'जाँच बाँकी (Not checked)' : 'Not checked',
    cls: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-[#DCE1F7] dark:border-[#252E63]',
  };
}

export default function StudentWorkspace() {
  const { user, loading: authLoading } = useAuth();
  const { lang } = useI18n();
  const isNe = lang === 'ne';

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Correction request form
  const [fieldName, setFieldName] = useState('term_result');
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitFeedback, setSubmitFeedback] = useState('');

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/student/overview', {
        method: 'GET',
        credentials: 'same-origin',
        cache: 'no-store',
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.message || (isNe ? 'विवरण लोड गर्न सकिएन।' : 'Could not load student record.'));
        setData(null);
        return;
      }
      setData(json);
    } catch {
      setError(isNe ? 'नेटवर्क त्रुटि। पुनः प्रयास गर्नुहोस्।' : 'Network error. Please retry.');
    } finally {
      setLoading(false);
    }
  }, [isNe]);

  useEffect(() => {
    if (!authLoading && user && user.role === 'student') {
      loadOverview();
    } else if (!authLoading) {
      setLoading(false);
    }
  }, [authLoading, user, loadOverview]);

  const handleCorrectionSubmit = async (e) => {
    e.preventDefault();
    setSubmitFeedback('');
    if (!details.trim()) return;

    setSubmitting(true);
    try {
      const res = await fetch('/api/student/corrections', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          fieldName,
          targetType: fieldName,
          details: details.trim(),
          description: details.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.message || (isNe ? 'अनुरोध पठाउन सकिएन।' : 'Failed to submit correction request.'));
        return;
      }
      setDetails('');
      setSubmitFeedback(
        isNe
          ? 'सच्याउने अनुरोध विद्यालयमा पठाइयो।'
          : 'Correction request submitted to your school for review.'
      );
      await loadOverview();
    } catch {
      setError(isNe ? 'नेटवर्क त्रुटि भयो।' : 'Network error occurred.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!authLoading && (!user || user.role !== 'student')) {
    return (
      <PortalShell
        portal="student"
        title={isNe ? 'विद्यार्थी शिक्षा पासपोर्ट' : 'Student Shiksha Passport'}
      >
        <StatusBanner
          variant="forbidden"
          title={isNe ? 'विद्यार्थी साइन इन आवश्यक छ' : 'Student sign-in required'}
          message={
            isNe
              ? 'यो निजी पृष्ठमा विद्यार्थीले आफ्नै सिकाइ अभिलेख मात्र हेर्न सक्छन्। कृपया विद्यार्थी पोर्टलबाट साइन इन गर्नुहोस्।'
              : 'This private portal shows only the signed-in student’s own learning record. Please sign in through the Student tab.'
          }
          action={
            <Link
              href="/login?tab=student"
              className="inline-flex items-center justify-center min-h-[42px] px-4 rounded-xl bg-gradient-to-r from-[#9333EA] via-[#4F46E5] to-[#2563EB] text-white text-sm font-bold no-underline"
            >
              {isNe ? 'विद्यार्थी साइन इन' : 'Student Sign in'}
            </Link>
          }
        />
      </PortalShell>
    );
  }

  const learner = data?.learner || {};
  const enrolments = Array.isArray(data?.enrolments) ? data.enrolments : [];
  const activeEnrolment = enrolments.find((e) => e.status === 'active') || enrolments[0] || {};
  const schoolName = data?.school?.name || activeEnrolment.schoolName || user?.schoolName || '';
  const className = data?.currentClass?.className || data?.currentClass?.name || activeEnrolment.className || '';
  const skillReviews = Array.isArray(data?.skillReviews) ? data.skillReviews : [];
  const termResults = Array.isArray(data?.termResults) ? data.termResults : [];
  const corrections = Array.isArray(data?.correctionRequests)
    ? data.correctionRequests
    : Array.isArray(data?.corrections)
      ? data.corrections
      : [];

  const strengths = skillReviews.filter((r) => r.strengthEn || r.strengthNe || r.status === 'demonstrated');
  const practising = skillReviews.filter((r) => String(r.status || '').toLowerCase() !== 'demonstrated');
  const nextTasks = skillReviews.filter((r) => r.nextStepEn || r.nextStepNe);
  const learnerIdForPrint = learner.id || user?.learnerId || 'learner-asha';

  return (
    <PortalShell
      portal="student"
      title={
        isNe
          ? `मेरो शिक्षा पासपोर्ट — ${learner.fullName || user?.fullName || ''}`
          : `My Shiksha Passport — ${learner.fullName || user?.fullName || ''}`
      }
      subtitle={
        isNe
          ? `${schoolName} · ${className} · स्थायी सन्दर्भ: ${learner.learnerRef || learner.learner_ref || '—'}`
          : `${schoolName} · ${className} · Persistent Ref: ${learner.learnerRef || learner.learner_ref || '—'}`
      }
      headerActions={
        <div className="flex flex-wrap gap-2 no-print">
          <Link
            href={`/print/passport/${encodeURIComponent(learnerIdForPrint)}`}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-gradient-to-r from-[#9333EA] via-[#4F46E5] to-[#2563EB] text-white text-sm font-bold no-underline"
          >
            <Printer className="w-4 h-4" aria-hidden="true" />
            <span>{isNe ? 'छाप्न मिल्ने पासपोर्ट र QR' : 'Printable Passport & QR'}</span>
          </Link>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] text-sm font-bold cursor-pointer"
          >
            <Printer className="w-4 h-4" aria-hidden="true" />
            <span>{isNe ? 'यो पृष्ठ छाप्नुहोस्' : 'Print page'}</span>
          </button>
        </div>
      }
      statusBanner={
        error ? (
          <StatusBanner variant="error" message={error} onRetry={loadOverview} />
        ) : loading ? (
          <StatusBanner
            variant="loading"
            message={isNe ? 'तपाईंको निजी अभिलेख लोड हुँदैछ...' : 'Loading your private learning passport...'}
          />
        ) : null
      }
    >
      <div className="space-y-6">
        {/* Privacy Guarantee Strip */}
        <div className="rounded-xl border border-[#6941D9]/30 dark:border-[#8B5CF6]/40 bg-[#6941D9]/8 dark:bg-[#111638] p-3.5 flex items-start gap-3 text-xs sm:text-sm text-[#161736] dark:text-[#B8C1E0]">
          <Lock className="w-4 h-4 shrink-0 mt-0.5 text-[#6941D9] dark:text-[#22D3EE]" aria-hidden="true" />
          <div>
            <strong>{isNe ? 'निजी दृश्य:' : 'Private read-only view:'}</strong>{' '}
            {isNe
              ? 'यहाँ तपाईंको आफ्नै शिक्षक-समीक्षित प्रगति र विद्यालयको अङ्क मात्र देखिन्छ। कुनै सहपाठीको तुलना वा श्रेणीकरण कहिल्यै देखाइँदैन।'
              : 'You only see your own teacher-approved reviews and school term results. No classmate rankings, peer histories, or other learners’ records are ever shown.'}
          </div>
        </div>

        {/* 3 Summary Cards: Strengths, Skills to Practise, Next Task */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <section className="rounded-2xl border border-[#E0E5F6] dark:border-[#252E63] bg-white dark:bg-[#111638] p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-emerald-800 dark:text-emerald-300">
              <Sparkles className="w-4 h-4" aria-hidden="true" />
              <h2>{isNe ? 'तपाईंका सबल पक्षहरू' : 'Strengths'}</h2>
            </div>
            {strengths.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {isNe ? 'शिक्षकको समीक्षा थपिएपछि यहाँ देखिनेछ।' : 'Teacher-reviewed strengths will appear here.'}
              </p>
            ) : (
              <ul className="space-y-2 text-sm">
                {strengths.map((item) => (
                  <li key={item.id} className="p-2.5 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-800/60">
                    <div className="font-bold text-[#161736] dark:text-white">
                      {isNe ? item.skillTitleNe || item.skillTitleEn || item.skillId : item.skillTitleEn || item.skillId}
                    </div>
                    <p className="text-xs text-slate-700 dark:text-slate-200 mt-0.5">
                      {isNe ? item.strengthNe || item.strengthEn : item.strengthEn || item.strengthNe}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-2xl border border-[#E0E5F6] dark:border-[#252E63] bg-white dark:bg-[#111638] p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-amber-900 dark:text-[#FBBF24]">
              <BookOpen className="w-4 h-4" aria-hidden="true" />
              <h2>{isNe ? 'अभ्यास गर्नुपर्ने सीपहरू' : 'Skills to practise'}</h2>
            </div>
            {practising.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {isNe ? 'हाल अभ्यास सूची खाली छ।' : 'No skills currently flagged for extra practice.'}
              </p>
            ) : (
              <ul className="space-y-2 text-sm">
                {practising.map((item) => {
                  const badge = reviewStatusBadge(item.status, isNe);
                  return (
                    <li key={item.id} className="p-2.5 rounded-xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-800/60">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="font-bold text-[#161736] dark:text-white">
                          {isNe ? item.skillTitleNe || item.skillTitleEn || item.skillId : item.skillTitleEn || item.skillId}
                        </span>
                        <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${badge.cls}`}>
                          {badge.label}
                        </span>
                      </div>
                      {(item.evidenceEn || item.evidenceNe) && (
                        <p className="text-xs text-slate-700 dark:text-slate-200 mt-1">
                          {isNe ? item.evidenceNe || item.evidenceEn : item.evidenceEn || item.evidenceNe}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="rounded-2xl border border-[#E0E5F6] dark:border-[#252E63] bg-white dark:bg-[#111638] p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-[#6941D9] dark:text-[#22D3EE]">
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              <h2>{isNe ? 'अर्को अभ्यास कार्य' : 'Next task'}</h2>
            </div>
            {nextTasks.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {isNe ? 'अर्को अभ्यास कार्य तोकिएको छैन।' : 'No next task scheduled yet.'}
              </p>
            ) : (
              <ul className="space-y-2 text-sm">
                {nextTasks.map((item) => (
                  <li key={item.id} className="p-3 rounded-xl bg-[#6941D9]/8 dark:bg-[#8B5CF6]/15 border border-[#6941D9]/25 dark:border-[#8B5CF6]/40">
                    <div className="font-bold text-[#161736] dark:text-white">
                      {isNe ? item.nextStepNe || item.nextStepEn : item.nextStepEn || item.nextStepNe}
                    </div>
                    {item.nextCheckDate && (
                      <div className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-[#6941D9] dark:text-[#22D3EE]">
                        <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {isNe ? 'अर्को जाँच मिति:' : 'Next check date:'} {item.nextCheckDate}
                        </span>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* Term-by-Term Subject Marks Table */}
        <section className="rounded-2xl border border-[#E0E5F6] dark:border-[#252E63] bg-white dark:bg-[#111638] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ClipboardList className="w-5 h-5 text-[#6941D9] dark:text-[#22D3EE]" aria-hidden="true" />
              <h2 className="text-lg font-extrabold text-[#161736] dark:text-white">
                {isNe ? 'त्रैमासिक विषयगत अङ्क अभिलेख' : 'Term-by-Term Subject Marks'}
              </h2>
            </div>
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {isNe
                ? 'विद्यालय त्रैमासिक नतिजा र कक्षा अभ्यास अलग चिन्हित छन्'
                : 'School Term Results are labelled distinctly from Classroom Practice'}
            </span>
          </div>

          {termResults.length === 0 ? (
            <StatusBanner
              variant="empty"
              message={isNe ? 'हालसम्म कुनै त्रैमासिक अङ्क दर्ता भएको छैन।' : 'No term results recorded yet.'}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm border-collapse">
                <thead>
                  <tr className="border-b border-[#E0E5F6] dark:border-[#252E63] text-slate-600 dark:text-slate-300">
                    <th className="py-2.5 pr-3 font-semibold">{isNe ? 'शैक्षिक वर्ष / त्रैमासिक' : 'Year / Term'}</th>
                    <th className="py-2.5 px-3 font-semibold">{isNe ? 'विषय' : 'Subject'}</th>
                    <th className="py-2.5 px-3 font-semibold">{isNe ? 'अङ्क' : 'Marks'}</th>
                    <th className="py-2.5 px-3 font-semibold">{isNe ? 'स्रोत' : 'Source'}</th>
                    <th className="py-2.5 pl-3 font-semibold">{isNe ? 'प्रमाणीकरण' : 'Verification'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E0E5F6] dark:divide-[#252E63]">
                  {termResults.map((tr) => {
                    const marks = tr.marksObtained ?? tr.marks ?? 0;
                    const max = tr.maxMarks ?? tr.max_marks ?? 100;
                    const isVerified = tr.verificationStatus === 'verified' || tr.verified === true;
                    const isClassroom = String(tr.sourceType || '').includes('classroom');
                    return (
                      <tr key={tr.id}>
                        <td className="py-2.5 pr-3">
                          <div className="font-semibold text-[#161736] dark:text-white">{tr.termName || tr.term_name}</div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">{tr.academicYear || tr.academic_year}</div>
                        </td>
                        <td className="py-2.5 px-3 font-medium">{tr.subjectName || tr.subject_name}</td>
                        <td className="py-2.5 px-3 font-mono font-bold">
                          {marks} / {max}
                        </td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-full text-xs font-bold border ${
                              isClassroom
                                ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 border-amber-300 dark:border-amber-700'
                                : 'bg-slate-100 dark:bg-slate-800 text-[#161736] dark:text-slate-200 border-[#DCE1F7] dark:border-[#252E63]'
                            }`}
                          >
                            {isClassroom
                              ? isNe
                                ? 'कक्षा अभ्यास'
                                : 'Classroom Practice'
                              : isNe
                                ? 'विद्यालय त्रैमासिक नतिजा'
                                : 'School Term Result'}
                          </span>
                        </td>
                        <td className="py-2.5 pl-3">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-full text-xs font-bold ${
                              isVerified
                                ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-200'
                                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                            }`}
                          >
                            {isVerified ? (isNe ? 'प्रमाणित' : 'Verified') : isNe ? 'मस्यौदा' : 'Draft'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Teacher-Approved Activity & Review History */}
        <section className="rounded-2xl border border-[#E0E5F6] dark:border-[#252E63] bg-white dark:bg-[#111638] p-5 space-y-4">
          <h2 className="text-lg font-extrabold text-[#161736] dark:text-white">
            {isNe ? 'शिक्षक-समीक्षित गतिविधि इतिहास' : 'Teacher-Approved Review History'}
          </h2>
          {skillReviews.length === 0 ? (
            <StatusBanner
              variant="empty"
              message={isNe ? 'अहिलेसम्म शिक्षकको समीक्षा थपिएको छैन।' : 'No teacher-approved reviews yet.'}
            />
          ) : (
            <div className="space-y-3">
              {skillReviews.map((sr) => {
                const badge = reviewStatusBadge(sr.status, isNe);
                return (
                  <article
                    key={sr.id}
                    className="rounded-xl border border-[#E0E5F6] dark:border-[#252E63] bg-[#F4F6FD] dark:bg-[#18204D] p-4 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-bold text-sm sm:text-base text-[#161736] dark:text-white">
                        {isNe ? sr.skillTitleNe || sr.skillTitleEn || sr.skillId : sr.skillTitleEn || sr.skillId}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${badge.cls}`}>
                          {badge.label}
                        </span>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          {sr.updatedAt ? new Date(sr.updatedAt).toLocaleDateString() : ''}
                        </span>
                      </div>
                    </div>
                    {(sr.evidenceEn || sr.evidenceNe) && (
                      <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200">
                        <strong>{isNe ? 'प्रमाण:' : 'Evidence:'}</strong>{' '}
                        {isNe ? sr.evidenceNe || sr.evidenceEn : sr.evidenceEn || sr.evidenceNe}
                      </p>
                    )}
                    {(sr.nextStepEn || sr.nextStepNe) && (
                      <p className="text-xs sm:text-sm text-[#6941D9] dark:text-[#22D3EE] font-semibold">
                        {isNe ? 'अर्को चरण:' : 'Next step:'}{' '}
                        {isNe ? sr.nextStepNe || sr.nextStepEn : sr.nextStepEn || sr.nextStepNe}
                      </p>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Correction Request Form & Live Status List */}
        <section className="no-print rounded-2xl border border-[#E0E5F6] dark:border-[#252E63] bg-white dark:bg-[#111638] p-5 space-y-4">
          <div className="flex items-center gap-2">
            <MessageSquarePlus className="w-5 h-5 text-[#6941D9] dark:text-[#22D3EE]" aria-hidden="true" />
            <h2 className="text-lg font-extrabold text-[#161736] dark:text-white">
              {isNe ? 'विवरण सच्याउने अनुरोध' : 'Request a Record Correction'}
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
            {isNe
              ? 'नाम, जन्म वर्ष, त्रैमासिक अङ्क वा समीक्षामा त्रुटि भेटिएमा विद्यालयलाई सच्याउन अनुरोध पठाउनुहोस्।'
              : 'Spot a typo in your name, birth year, term mark, or skill review? Submit a correction request to your school.'}
          </p>

          {submitFeedback && <StatusBanner variant="success" message={submitFeedback} />}

          <form onSubmit={handleCorrectionSubmit} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-4">
              <label htmlFor="corr-field" className="block text-xs font-bold mb-1">
                {isNe ? 'कुन खण्ड?' : 'Record section'}
              </label>
              <select
                id="corr-field"
                value={fieldName}
                onChange={(e) => setFieldName(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#DCE1F7] dark:border-[#252E63] bg-white dark:bg-[#0D1235] text-sm"
              >
                <option value="term_result">{isNe ? 'त्रैमासिक अङ्क' : 'Term result'}</option>
                <option value="skill_review">{isNe ? 'सीप समीक्षा' : 'Skill review'}</option>
                <option value="student_name">{isNe ? 'नाम / जन्म वर्ष' : 'Name / birth year'}</option>
                <option value="other">{isNe ? 'अन्य अभिलेख' : 'Other record'}</option>
              </select>
            </div>
            <div className="sm:col-span-6">
              <label htmlFor="corr-details" className="block text-xs font-bold mb-1">
                {isNe ? 'के सच्याउनुपर्छ?' : 'Describe what needs correction'}
              </label>
              <input
                id="corr-details"
                type="text"
                required
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder={isNe ? 'उदा: पहिलो त्रैमासिक गणित अङ्क जाँच गरिदिनुहोस्' : 'e.g. Please recheck Term 1 Mathematics mark'}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#DCE1F7] dark:border-[#252E63] bg-white dark:bg-[#0D1235] text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[44px] px-4 rounded-xl bg-gradient-to-r from-[#9333EA] via-[#4F46E5] to-[#2563EB] text-white text-sm font-bold cursor-pointer"
              >
                {submitting ? (isNe ? 'पठाउँदै...' : 'Sending...') : isNe ? 'पठाउनुहोस्' : 'Submit'}
              </button>
            </div>
          </form>

          {corrections.length > 0 && (
            <div className="pt-2 space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                {isNe ? 'तपाईंका अनुरोधहरू' : 'Your submitted requests'}
              </h3>
              <ul className="space-y-2">
                {corrections.map((c) => (
                  <li
                    key={c.id}
                    className="p-3 rounded-xl border border-[#E0E5F6] dark:border-[#252E63] bg-[#F4F6FD] dark:bg-[#18204D] flex flex-wrap items-start justify-between gap-2 text-xs sm:text-sm"
                  >
                    <div>
                      <span className="font-bold text-[#161736] dark:text-white">{c.targetType || c.fieldName || c.field_name}:</span>{' '}
                      <span>{c.description || c.details}</span>
                      {(c.resolutionNote || c.resolution_note) && (
                        <div className="text-xs text-[#6941D9] dark:text-[#22D3EE] mt-1">
                          {isNe ? 'विद्यालयको जवाफ:' : 'School response:'} {c.resolutionNote || c.resolution_note}
                        </div>
                      )}
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-white dark:bg-[#111638] border border-[#DCE1F7] dark:border-[#252E63] uppercase">
                      {c.status || 'open'}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>
    </PortalShell>
  );
}
