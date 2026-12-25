'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import QRCode from 'qrcode';
import AppHeader from '@/components/layout/AppHeader';
import StatusBanner from '@/components/layout/StatusBanner';
import { useAuth } from '@/components/providers/AppProviders';
import { useI18n } from '@/lib/i18n';
import { buildSafePassportUrl } from '@/lib/domain/passport';
import { Printer, ArrowLeft, ShieldCheck, FileSignature } from 'lucide-react';

const KNOWN_SKILL_TITLES = {
  'skill-frac-equiv': {
    en: 'Equivalent fractions with visual strips',
    ne: 'चित्र र कागज पट्टीबाट समतुल्य भिन्न',
  },
  'skill-frac-unlike': {
    en: 'Adding fractions with unlike denominators',
    ne: 'असमान हर भएका भिन्नहरूको जोड',
  },
  'skill-sci-matter': {
    en: 'States of matter and phase change',
    ne: 'पदार्थका अवस्था र रूपान्तरण',
  },
};

function resolveSkillTitle(review, skillMap, isNe) {
  if (isNe && review?.skillTitleNe) return review.skillTitleNe;
  if (!isNe && review?.skillTitleEn) return review.skillTitleEn;
  const fromMap = skillMap?.[review?.skillId];
  if (fromMap) {
    return isNe ? fromMap.titleNe || fromMap.titleEn : fromMap.titleEn || fromMap.titleNe;
  }
  const known = KNOWN_SKILL_TITLES[review?.skillId];
  if (known) {
    return isNe ? known.ne : known.en;
  }
  if (review?.skillTitleEn || review?.skillTitleNe) {
    return review.skillTitleEn || review.skillTitleNe;
  }
  return String(review?.skillId || '—')
    .replace(/^skill[-_]?/i, '')
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatReviewStatus(status, isNe) {
  const s = String(status || '').toLowerCase();
  if (s === 'demonstrated') return isNe ? 'हासिल गरियो (Demonstrated)' : 'Demonstrated';
  if (s === 'practising' || s === 'practicing') return isNe ? 'अभ्यास गर्दै (Practising)' : 'Practising';
  return isNe ? 'जाँच बाँकी (Not checked)' : 'Not checked';
}

export default function PrintablePassport({ learnerId }) {
  const { user, loading: authLoading } = useAuth();
  const { lang } = useI18n();
  const isNe = lang === 'ne';

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [record, setRecord] = useState(null);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [qrUrlPreview, setQrUrlPreview] = useState('');

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    async function load() {
      setLoading(true);
      setError('');
      try {
        let learnerData = null;
        let schoolName = user.schoolName || '';
        let className = '';
        let reviews = [];
        let results = [];
        let skillMap = {};
        let rawToken = null;
        let tokenPreview = null;

        if (user.role === 'student') {
          const res = await fetch('/api/student/overview', { credentials: 'same-origin', cache: 'no-store' });
          const json = await res.json();
          if (!res.ok) throw new Error(json.message || 'Could not load student passport.');
          if (learnerId && json.learner?.id && learnerId !== json.learner.id && learnerId !== json.learner.learnerRef) {
            throw new Error('You can only print your own Shiksha Passport.');
          }
          learnerData = json.learner;
          const activeEnrol = (json.enrolments || []).find((e) => e.status === 'active') || json.enrolments?.[0];
          schoolName = activeEnrol?.schoolName || schoolName;
          className = activeEnrol?.className || '';
          reviews = json.skillReviews || [];
          results = json.termResults || [];
          rawToken = json.activeCredential?.demoRawToken || null;
          tokenPreview = json.activeCredential?.tokenPreview || null;
        } else if (user.role === 'school') {
          const [stRes, credRes, resRes] = await Promise.all([
            fetch('/api/school/students', { credentials: 'same-origin', cache: 'no-store' }),
            fetch(`/api/school/credentials?learnerId=${encodeURIComponent(learnerId)}`, { credentials: 'same-origin', cache: 'no-store' }),
            fetch(`/api/school/results?learnerId=${encodeURIComponent(learnerId)}`, { credentials: 'same-origin', cache: 'no-store' }),
          ]);
          const stJson = await stRes.json();
          const credJson = await credRes.json();
          const resJson = await resRes.json();
          if (!stRes.ok) throw new Error(stJson.message || 'Could not load school student record.');

          const match = (stJson.students || []).find(
            (s) => s.learnerId === learnerId || s.id === learnerId || s.learnerRef === learnerId
          );
          if (!match) {
            throw new Error('Learner is not enrolled in your school.');
          }
          learnerData = {
            id: match.learnerId,
            learnerRef: match.learnerRef,
            fullName: match.fullName,
            birthYear: match.birthYear,
          };
          className = match.className || '';
          results = (resJson.results || []).filter((r) => r.learnerId === match.learnerId);

          const activeCred = (credJson.credentials || []).find(
            (c) => c.learnerId === match.learnerId && c.status === 'active'
          );
          rawToken = activeCred?.demoRawToken || null;
          tokenPreview = activeCred?.tokenPreview || match.activeCredentialPreview || null;

          // If active token available in demo mode, resolve to fetch teacher-approved reviews too
          if (rawToken) {
            const pRes = await fetch('/api/passport/resolve', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              credentials: 'same-origin',
              body: JSON.stringify({ token: rawToken }),
            });
            if (pRes.ok) {
              const pJson = await pRes.json();
              if (Array.isArray(pJson.skillReviews)) reviews = pJson.skillReviews;
              if (pJson.schoolName) schoolName = pJson.schoolName;
            }
          }
        } else if (user.role === 'teacher') {
          const clsRes = await fetch('/api/teacher/classes', { credentials: 'same-origin', cache: 'no-store' });
          const clsJson = await clsRes.json();
          if (!clsRes.ok) throw new Error(clsJson.message || 'Could not load assigned classes.');
          const classes = clsJson.classes || [];
          let found = null;
          for (const cls of classes) {
            const wRes = await fetch(`/api/teacher/classes?classId=${encodeURIComponent(cls.id)}`, {
              credentials: 'same-origin',
              cache: 'no-store',
            });
            if (!wRes.ok) continue;
            const wJson = await wRes.json();
            const workspace = wJson.workspace || wJson;
            const roster = workspace.roster || [];
            const enrol = roster.find(
              (r) => r.learnerId === learnerId || r.learnerRef === learnerId || r.id === learnerId
            );
            if (enrol) {
              found = { enrol, cls, workspace };
              break;
            }
          }
          if (!found) {
            throw new Error('Learner was not found in your assigned classes.');
          }
          learnerData = {
            id: found.enrol.learnerId,
            learnerRef: found.enrol.learnerRef,
            fullName: found.enrol.fullName,
            birthYear: found.enrol.birthYear,
          };
          schoolName = found.workspace.school?.name || schoolName;
          className = found.workspace.class?.name || found.cls.name || '';
          const skillsList = Array.isArray(found.workspace.skills) ? found.workspace.skills : [];
          skillMap = Object.fromEntries(skillsList.map((sk) => [sk.id, sk]));
          const allReviews = found.workspace.skillReviews || [];
          reviews = allReviews.filter((r) => r.learnerId === learnerData.id);
          const allResults = found.workspace.termResults || [];
          results = allResults.filter((r) => r.learnerId === learnerData.id);
          tokenPreview = found.enrol.activeCredentialPreview || null;
          if (learnerData.id === 'learner-asha') {
            rawToken = 'SKN-QR-DEMO-ASHA-2026A';
          }
        }

        if (cancelled) return;

        const basePath = (process.env.NEXT_PUBLIC_BASE_PATH || '').replace(/\/+$/, '');
        const origin = typeof window !== 'undefined' ? `${window.location.origin}${basePath}` : 'http://localhost:3000';
        const effectiveToken = rawToken || tokenPreview || learnerData?.learnerRef || 'SKN-QR-PROTECTED';
        const safeUrl = buildSafePassportUrl(origin, effectiveToken);
        const qrUrl = await QRCode.toDataURL(safeUrl, {
          width: 200,
          margin: 2,
          color: { dark: '#161736', light: '#FFFFFF' },
          errorCorrectionLevel: 'M',
        });

        if (!cancelled) {
          setRecord({
            learner: learnerData,
            schoolName,
            className,
            reviews,
            results,
            skillMap,
            tokenPreview: tokenPreview || effectiveToken,
            hasOpaqueQrToken: Boolean(rawToken),
          });
          setQrDataUrl(qrUrl);
          setQrUrlPreview(`${origin}/passport#token=${tokenPreview || 'SKN-...'}`);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err?.message || (isNe ? 'पासपोर्ट लोड हुन सकेन।' : 'Unable to load printable passport.'));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [authLoading, user, learnerId, isNe]);

  const backHref =
    user?.role === 'school' ? '/school' : user?.role === 'teacher' ? '/teacher' : user?.role === 'student' ? '/student' : '/login';

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F6FD] dark:bg-[#0D1235] text-slate-900 dark:text-slate-100">
      <AppHeader />

      <main id="main-content" className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Top Action Bar (hidden on print) */}
        <div className="no-print flex flex-wrap items-center justify-between gap-3">
          <Link
            href={backHref}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-xl border border-[#DCE1F7] dark:border-[#252E63] bg-white dark:bg-[#111638] text-sm font-bold text-[#161736] dark:text-white no-underline"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>{isNe ? 'कार्यक्षेत्रमा फर्कनुहोस्' : 'Back to workspace'}</span>
          </Link>

          <button
            type="button"
            disabled={!record}
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 min-h-[44px] px-5 rounded-xl bg-gradient-to-r from-[#9333EA] via-[#4F46E5] to-[#2563EB] hover:brightness-110 disabled:opacity-50 text-white text-sm font-bold cursor-pointer"
          >
            <Printer className="w-4 h-4" aria-hidden="true" />
            <span>{isNe ? 'पासपोर्ट र स्थानान्तरण फारम छाप्नुहोस्' : 'Print Passport & Transfer Form'}</span>
          </button>
        </div>

        {!authLoading && !user && (
          <StatusBanner
            variant="forbidden"
            title={isNe ? 'साइन इन आवश्यक छ' : 'Sign in required'}
            message={
              isNe
                ? 'छाप्न मिल्ने शिक्षा पासपोर्ट अधिकृत विद्यार्थी, शिक्षक वा विद्यालय प्रशासकले मात्र खोल्न सक्छन्।'
                : 'Printable Shiksha Passports are restricted to authorized students, assigned teachers, and verified school administrators.'
            }
            action={
              <Link
                href="/login"
                className="inline-flex items-center min-h-[40px] px-4 rounded-xl bg-gradient-to-r from-[#9333EA] via-[#4F46E5] to-[#2563EB] text-white text-sm font-bold no-underline"
              >
                {isNe ? 'साइन इन' : 'Sign in'}
              </Link>
            }
          />
        )}

        {loading && (
          <StatusBanner
            variant="loading"
            message={isNe ? 'छाप्न मिल्ने पासपोर्ट र QR तयार हुँदैछ...' : 'Generating printable Shiksha Passport & QR...'}
          />
        )}

        {error && <StatusBanner variant="error" message={error} />}

        {record && (
          <div className="space-y-8">
            {/* 1. PRINTABLE STUDENT ID CARD MOCK-UP */}
            <section
              aria-label={isNe ? 'छाप्न मिल्ने विद्यार्थी परिचयपत्र नमुना' : 'Printable Student ID Card Mock-Up'}
              className="rounded-2xl border-2 border-[#6941D9] bg-white text-slate-900 overflow-hidden shadow-sm max-w-xl mx-auto"
            >
              <div className="bg-[#0D1235] text-white px-5 py-3.5 flex items-center justify-between gap-2">
                <div>
                  <div className="font-extrabold text-base tracking-tight">
                    Sikau Nepal · सिकाऔँ नेपाल
                  </div>
                  <div className="text-[11px] font-bold text-[#FBBF24]">
                    {isNe
                      ? 'प्रस्तावित सिकाइ पासपोर्ट — आधिकारिक NEB कागजात होइन'
                      : 'Proposed Learning Passport — Not an Official NEB Document'}
                  </div>
                </div>
                <ShieldCheck className="w-6 h-6 text-[#FBBF24] shrink-0" aria-hidden="true" />
              </div>

              <div className="p-5 grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                <div className="sm:col-span-7 space-y-2 text-sm">
                  <div>
                    <div className="text-[11px] font-bold uppercase text-slate-500">
                      {isNe ? 'विद्यार्थीको नाम' : 'Learner Name'}
                    </div>
                    <div className="text-lg font-extrabold text-[#161736]">
                      {record.learner?.fullName}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <div className="text-[11px] font-bold uppercase text-slate-500">
                        {isNe ? 'स्थायी सन्दर्भ' : 'Persistent Ref'}
                      </div>
                      <div className="font-mono font-bold text-xs text-[#6941D9]">
                        {record.learner?.learnerRef}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] font-bold uppercase text-slate-500">
                        {isNe ? 'कक्षा' : 'Class'}
                      </div>
                      <div className="font-bold text-xs">{record.className || '—'}</div>
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] font-bold uppercase text-slate-500">
                      {isNe ? 'विद्यालय' : 'School'}
                    </div>
                    <div className="font-semibold text-xs">{record.schoolName || '—'}</div>
                  </div>
                  <div className="text-[11px] text-slate-600 pt-1 border-t border-slate-200">
                    {isNe
                      ? 'हराएमा कृपया नजिकको विद्यालय कार्यालयमा फिर्ता गरिदिनुहोस्। सार्वजनिक स्क्यानले कुनै व्यक्तिगत विवरण देखाउँदैन।'
                      : 'If found, please return to the school office. Public scans reveal zero personal information.'}
                  </div>
                </div>

                <div className="sm:col-span-5 flex flex-col items-center justify-center p-2 border border-slate-200 rounded-xl bg-slate-50">
                  {qrDataUrl && (
                    <img
                      src={qrDataUrl}
                      alt={`Opaque Shiksha Passport QR for ${record.learner?.learnerRef}`}
                      className="w-36 h-36 block"
                    />
                  )}
                  <div className="mt-1 text-[10px] font-mono text-slate-600 text-center break-all">
                    {record.tokenPreview}
                  </div>
                  <div className="text-[9px] text-slate-500 text-center">
                    /passport#token=... (fragment only)
                  </div>
                </div>
              </div>
              <div className="no-print px-5 py-2 bg-slate-100 text-[11px] text-slate-600 border-t border-slate-200">
                QR URL format: <code className="font-mono">{qrUrlPreview}</code>
              </div>
            </section>

            {/* 2. ACCESSIBLE PRINTABLE ACADEMIC & SKILL SUMMARY */}
            <section className="rounded-2xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111638] p-5 sm:p-6 space-y-5">
              <div className="border-b border-[#E0E5F6] dark:border-[#252E63] pb-3">
                <h1 className="text-xl font-extrabold text-[#161736] dark:text-white">
                  {isNe ? 'सिकाइ प्रगति र त्रैमासिक सारांश' : 'Academic & Teacher-Reviewed Skill Summary'}
                </h1>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                  {record.learner?.fullName} ({record.learner?.learnerRef}) · {record.schoolName} ·{' '}
                  {isNe ? 'प्रस्तावित सिकाइ पासपोर्ट — आधिकारिक NEB प्रमाणपत्र होइन' : 'Proposed Learning Passport — Not an Official NEB Document'}
                </p>
              </div>

              <div className="space-y-3">
                <h2 className="text-sm font-extrabold uppercase tracking-wide text-[#6941D9] dark:text-[#22D3EE]">
                  {isNe ? 'क. शिक्षक-समीक्षित सीप र अर्को अभ्यास चरण (कक्षा अभ्यास)' : 'A. Teacher-Approved Skill Reviews (Classroom Practice)'}
                </h2>
                {record.reviews.length === 0 ? (
                  <p className="text-sm text-slate-600 dark:text-slate-300">
                    {isNe ? 'कुनै समीक्षा दर्ता छैन।' : 'No teacher-approved skill reviews recorded yet.'}
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs sm:text-sm border-collapse">
                      <thead>
                        <tr className="border-b border-[#DCE1F7] dark:border-[#252E63]">
                          <th className="py-2 pr-3 font-bold">{isNe ? 'सीप' : 'Skill'}</th>
                          <th className="py-2 px-3 font-bold">{isNe ? 'स्थिति' : 'Status'}</th>
                          <th className="py-2 px-3 font-bold">{isNe ? 'प्रमाण / सबल पक्ष' : 'Evidence / Strength'}</th>
                          <th className="py-2 pl-3 font-bold">{isNe ? 'अर्को चरण र मिति' : 'Next Step & Date'}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E0E5F6] dark:divide-[#252E63]">
                        {record.reviews.map((r) => (
                          <tr key={r.id || r.skillId}>
                            <td className="py-2 pr-3 font-semibold">
                              {resolveSkillTitle(r, record.skillMap, isNe)}
                            </td>
                            <td className="py-2 px-3 font-bold text-xs">
                              {formatReviewStatus(r.status, isNe)}
                            </td>
                            <td className="py-2 px-3">
                              {isNe
                                ? r.evidenceNe || r.evidenceEn || r.strengthNe || r.strengthEn || '—'
                                : r.evidenceEn || r.strengthEn || r.evidenceNe || r.strengthNe || '—'}
                            </td>
                            <td className="py-2 pl-3">
                              {(isNe ? r.nextStepNe || r.nextStepEn : r.nextStepEn || r.nextStepNe) || '—'}{' '}
                              {r.nextCheckDate ? `(${r.nextCheckDate})` : ''}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="space-y-3 pt-2">
                <h2 className="text-sm font-extrabold uppercase tracking-wide text-[#161736] dark:text-slate-200">
                  {isNe ? 'ख. विद्यालय त्रैमासिक विषयगत नतिजा' : 'B. School Term Subject Results'}
                </h2>
                {record.results.length === 0 ? (
                  <p className="text-sm text-slate-600 dark:text-slate-300">
                    {isNe ? 'कुनै त्रैमासिक अङ्क छैन।' : 'No school term results recorded.'}
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs sm:text-sm border-collapse">
                      <thead>
                        <tr className="border-b border-[#DCE1F7] dark:border-[#252E63]">
                          <th className="py-2 pr-3 font-bold">{isNe ? 'वर्ष / त्रैमासिक' : 'Year / Term'}</th>
                          <th className="py-2 px-3 font-bold">{isNe ? 'विषय' : 'Subject'}</th>
                          <th className="py-2 px-3 font-bold">{isNe ? 'प्राप्ताङ्क' : 'Marks'}</th>
                          <th className="py-2 pl-3 font-bold">{isNe ? 'प्रमाणीकरण' : 'Status'}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E0E5F6] dark:divide-[#252E63]">
                        {record.results.map((t) => (
                          <tr key={t.id}>
                            <td className="py-2 pr-3">{t.academicYear} · {t.termName}</td>
                            <td className="py-2 px-3 font-semibold">{t.subjectName}</td>
                            <td className="py-2 px-3 font-mono font-bold">{t.marksObtained ?? t.marks} / {t.maxMarks ?? 100}</td>
                            <td className="py-2 pl-3">{t.verificationStatus || 'verified'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </section>

            {/* 3. SIGNED-BY-HAND PAPER TRANSFER FALLBACK TEMPLATE */}
            <section
              aria-label={isNe ? 'हस्ताक्षरित कागजी स्थानान्तरण फारम' : 'Signed-by-Hand Paper Transfer Fallback Template'}
              className="rounded-2xl border-2 border-slate-400 bg-white text-slate-900 p-5 sm:p-6 space-y-4 break-before-page"
            >
              <div className="flex items-start justify-between gap-3 border-b border-slate-300 pb-3">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase text-[#6941D9]">
                    <FileSignature className="w-4 h-4" aria-hidden="true" />
                    {isNe ? 'अफलाइन कागजी स्थानान्तरण विकल्प' : 'Offline Paper Transfer Fallback'}
                  </div>
                  <h2 className="text-lg font-extrabold text-[#161736] mt-0.5">
                    {isNe
                      ? 'हस्ताक्षरित विद्यालय स्थानान्तरण सिकाइ हस्तान्तरण फारम'
                      : 'Signed-by-Hand Paper Transfer Fallback Template'}
                  </h2>
                </div>
                <div className="text-right text-[11px] font-mono text-slate-600">
                  <div>Ref: {record.learner?.learnerRef}</div>
                  <div>Not an official NEB TC</div>
                </div>
              </div>

              <p className="text-xs text-slate-700">
                {isNe
                  ? 'यदि स्रोत वा प्राप्त गर्ने विद्यालयमा इन्टरनेट उपलब्ध नभएमा प्रधानाध्यापक र अभिभावकको हस्ताक्षर तथा विद्यालयको छाप सहित यो फारम प्रयोग गरी विद्यार्थीको सीप अर्को विद्यालयमा सुरक्षित हस्तान्तरण गर्न सकिन्छ। सहपाठी जोडी इतिहास यसमा समावेश हुँदैन।'
                  : 'When connectivity is unavailable, schools may use this signed paper fallback to transfer the learner’s persistent reference and teacher-reviewed next steps. Peer histories and raw classroom confidence polls are excluded.'}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="border border-slate-300 rounded-lg p-3 space-y-2">
                  <div className="font-bold text-[#161736]">{isNe ? '१. स्रोत विद्यालय विवरण' : '1. Source School Details'}</div>
                  <div>{isNe ? 'विद्यालयको नाम:' : 'School Name:'} <strong>{record.schoolName || '________________________'}</strong></div>
                  <div>{isNe ? 'IEMIS / PAN कोड:' : 'IEMIS / PAN Code:'} _______________________</div>
                  <div>{isNe ? 'विद्यार्थी सन्दर्भ:' : 'Learner Ref:'} <strong>{record.learner?.learnerRef}</strong></div>
                  <div>{isNe ? 'विद्यार्थी नाम:' : 'Learner Name:'} <strong>{record.learner?.fullName}</strong></div>
                </div>

                <div className="border border-slate-300 rounded-lg p-3 space-y-2">
                  <div className="font-bold text-[#161736]">{isNe ? '२. प्राप्त गर्ने विद्यालय विवरण' : '2. Receiving School Details'}</div>
                  <div>{isNe ? 'नयाँ विद्यालयको नाम:' : 'Receiving School Name:'} ___________________</div>
                  <div>{isNe ? 'IEMIS / PAN कोड:' : 'IEMIS / PAN Code:'} _______________________</div>
                  <div>{isNe ? 'भर्ना कक्षा र मिति:' : 'Enrolled Class & Date:'} ____________________</div>
                  <div>{isNe ? 'स्थानान्तरण उद्देश्य:' : 'Transfer Purpose:'} ________________________</div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-6 text-xs">
                <div className="border-t border-slate-500 pt-2">
                  <div className="font-bold">{isNe ? 'अभिभावकको हस्ताक्षर र मिति' : 'Guardian Consent Signature & Date'}</div>
                  <div className="text-[10px] text-slate-500 mt-1">{isNe ? 'नाम / फोन:' : 'Name / Contact:'}</div>
                </div>
                <div className="border-t border-slate-500 pt-2">
                  <div className="font-bold">{isNe ? 'स्रोत विद्यालय प्रधानाध्यापक र छाप' : 'Source Head Teacher Signature & Stamp'}</div>
                  <div className="text-[10px] text-slate-500 mt-1">{isNe ? 'मिति:' : 'Date:'}</div>
                </div>
                <div className="border-t border-slate-500 pt-2">
                  <div className="font-bold">{isNe ? 'नयाँ विद्यालय स्वीकृति र छाप' : 'Receiving School Verification & Stamp'}</div>
                  <div className="text-[10px] text-slate-500 mt-1">{isNe ? 'मिति:' : 'Date:'}</div>
                </div>
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
