'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import AppHeader from '@/components/layout/AppHeader';
import StatusBanner from '@/components/layout/StatusBanner';
import { useAuth } from '@/components/providers/AppProviders';
import { useI18n } from '@/lib/i18n';
import { extractTokenFromHash } from '@/lib/domain/passport';
import {
  QrCode,
  ShieldCheck,
  Lock,
  ArrowRightLeft,
  Printer,
  LogIn,
  Search,
} from 'lucide-react';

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

function formatSkillLabel(review, isNe) {
  if (isNe && review?.skillTitleNe) return review.skillTitleNe;
  if (!isNe && review?.skillTitleEn) return review.skillTitleEn;
  const known = KNOWN_SKILL_TITLES[review?.skillId];
  if (known) return isNe ? known.ne : known.en;
  return review?.skillTitleEn || review?.skillTitleNe || review?.skillId || '—';
}

export default function PassportResolver() {
  const { user, demoMode } = useAuth();
  const { lang } = useI18n();
  const isNe = lang === 'ne';

  const [tokenInput, setTokenInput] = useState('');
  const [activeToken, setActiveToken] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [queryWarning, setQueryWarning] = useState(false);

  // Cross-school transfer request form (shown ONLY for other verified school admin)
  const [purpose, setPurpose] = useState('Student enrolment transfer to new school');
  const [authorityNote, setAuthorityNote] = useState('Guardian admission request verified at office');
  const [selectedFields, setSelectedFields] = useState(['learner_ref', 'full_name', 'skill_reviews', 'term_results']);
  const [transferSubmitting, setTransferSubmitting] = useState(false);
  const [transferSuccess, setTransferSuccess] = useState('');

  const resolveToken = useCallback(async (rawToken) => {
    const cleaned = String(rawToken || '').trim();
    if (!cleaned) return;
    setLoading(true);
    setError('');
    setTransferSuccess('');
    setActiveToken(cleaned);

    try {
      const res = await fetch('/api/passport/resolve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        cache: 'no-store',
        body: JSON.stringify({ token: cleaned }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.message || (isNe ? 'पासपोर्ट टोकन जाँच गर्न सकिएन।' : 'Unable to resolve passport reference.'));
        setResult(null);
        return;
      }
      setResult(json);
    } catch {
      setError(isNe ? 'नेटवर्क त्रुटि भयो।' : 'Network error occurred.');
    } finally {
      setLoading(false);
    }
  }, [isNe]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    // Warn & scrub if token was mistakenly passed in query string
    const params = new URLSearchParams(window.location.search);
    if (params.has('token')) {
      setQueryWarning(true);
      window.history.replaceState(null, '', '/passport');
    }

    // Read token ONLY from URL fragment (#token=...) then clear fragment to protect browser history
    const fromHash = extractTokenFromHash(window.location.hash);
    if (fromHash) {
      window.history.replaceState(null, '', '/passport');
      setTokenInput(fromHash);
      resolveToken(fromHash);
    }
  }, [resolveToken]);

  const handleManualSubmit = (e) => {
    e.preventDefault();
    if (!tokenInput.trim()) return;
    resolveToken(tokenInput.trim());
  };

  const toggleField = (field) => {
    setSelectedFields((prev) =>
      prev.includes(field) ? prev.filter((f) => f !== field) : [...prev, field]
    );
  };

  const handleTransferRequestSubmit = async (e) => {
    e.preventDefault();
    if (!activeToken || !purpose.trim()) return;
    setTransferSubmitting(true);
    setError('');
    setTransferSuccess('');
    try {
      const res = await fetch('/api/transfers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          rawToken: activeToken,
          purpose: purpose.trim(),
          authorityNote: authorityNote.trim(),
          selectedFields,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.message || (isNe ? 'स्थानान्तरण अनुरोध असफल भयो।' : 'Transfer request failed.'));
        return;
      }
      setTransferSuccess(
        isNe
          ? 'स्थानान्तरण अनुरोध स्रोत विद्यालयमा पठाइयो। स्रोत विद्यालयले स्वीकृति दिएर एकपटकको टोकन जारी गरेपछि तपाईंको विद्यालय पोर्टलबाट प्राप्त गर्न सकिनेछ।'
          : 'Transfer request sent to the source school. Private records stay hidden until the source school reviews, approves, and issues a one-time expiring grant token.'
      );
    } catch {
      setError(isNe ? 'नेटवर्क त्रुटि भयो।' : 'Network error occurred.');
    } finally {
      setTransferSubmitting(false);
    }
  };

  // Determine normalized view type from API response (demo-adapter uses `resolution`)
  const viewMode = String(result?.resolution || result?.view || result?.accessLevel || result?.status || '').toLowerCase();
  const isTransferOnly =
    Boolean(result?.canRequestTransfer) ||
    viewMode === 'transfer_requestable' ||
    viewMode === 'transfer_request' ||
    viewMode === 'other_school';

  const isAuthorizedRecord =
    !isTransferOnly &&
    Boolean(result?.learner || result?.record) &&
    ['student_self', 'authorized_staff', 'student', 'teacher', 'school', 'authorized', 'own_record', 'same_school'].includes(viewMode);

  const isPublicOrLost =
    !result ||
    (!isTransferOnly && !isAuthorizedRecord) ||
    ['public_lost_card', 'public', 'lost_card', 'generic', 'revoked', 'unknown', 'not_found', 'unauthenticated'].includes(viewMode);

  const learnerObj = result?.learner || result?.record?.learner || null;
  const resolvedSchoolName = result?.schoolName || result?.school?.name || null;
  const reviews = result?.skillReviews || result?.record?.skillReviews || [];
  const termResults = result?.termResults || result?.record?.termResults || [];

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F6FD] dark:bg-[#0D1235] text-slate-900 dark:text-slate-100">
      <AppHeader />

      <main id="main-content" className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-[#6941D9] dark:text-[#22D3EE]">
            <QrCode className="w-4 h-4" aria-hidden="true" />
            {isNe ? 'शिक्षा पासपोर्ट QR जाँच' : 'Shiksha Passport QR Resolver'}
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#161736] dark:text-white tracking-tight">
            {isNe ? 'बाल-सुरक्षित पासपोर्ट जाँच र स्थानान्तरण' : 'Child-Safe Passport Verification'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {isNe
              ? 'QR टोकन केवल URL को #fragment बाट पढिन्छ र POST बाट मात्र जाँच गरिन्छ। सार्वजनिक स्क्यानले शून्य व्यक्तिगत विवरण देखाउँछ।'
              : 'QR tokens are read strictly from the URL #fragment (never query strings) and verified via POST. Unauthenticated scans reveal zero personal data.'}
          </p>
        </div>

        {queryWarning && (
          <StatusBanner
            variant="warning"
            title={isNe ? 'URL सुरक्षा सूचना' : 'Query-string token rejected'}
            message={
              isNe
                ? 'सुरक्षाका लागि पासपोर्ट टोकन ?token= बाट स्वीकार गरिँदैन; कृपया #token= वा तलको म्यानुअल बक्स प्रयोग गर्नुहोस्।'
                : 'For child privacy, passport tokens are never accepted in ?token= query strings. Please use #token= or enter the reference token below.'
            }
          />
        )}

        {/* Manual Token Lookup Form */}
        <section className="rounded-2xl border border-[#E0E5F6] dark:border-[#252E63] bg-white dark:bg-[#111638] p-5 space-y-4">
          <form onSubmit={handleManualSubmit} className="space-y-3">
            <label htmlFor="passport-token-input" className="block text-sm font-bold text-[#161736] dark:text-white">
              {isNe ? 'पासपोर्ट सन्दर्भ टोकन (QR वा म्यानुअल परीक्षण)' : 'Passport opaque reference token (QR or manual test)'}
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="passport-token-input"
                type="text"
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                placeholder="SKN-QR-..."
                className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl border border-[#DCE1F7] dark:border-[#252E63] bg-white dark:bg-[#0D1235] font-mono text-sm"
              />
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-xl bg-gradient-to-r from-[#9333EA] via-[#4F46E5] to-[#2563EB] hover:brightness-110 text-white text-sm font-bold cursor-pointer shrink-0"
              >
                <Search className="w-4 h-4" aria-hidden="true" />
                <span>{loading ? (isNe ? 'जाँच हुँदै...' : 'Resolving...') : isNe ? 'जाँच गर्नुहोस्' : 'Resolve token'}</span>
              </button>
            </div>
          </form>

          {demoMode && (
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#E0E5F6] dark:border-[#252E63]">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                {isNe ? 'डेमो परीक्षण टोकन:' : 'Demo test tokens:'}
              </span>
              <button
                type="button"
                onClick={() => {
                  setTokenInput('SKN-QR-DEMO-ASHA-2026A');
                  resolveToken('SKN-QR-DEMO-ASHA-2026A');
                }}
                className="min-h-[36px] px-3 rounded-lg text-xs font-bold bg-[#6941D9]/10 dark:bg-[#8B5CF6]/20 text-[#6941D9] dark:text-[#22D3EE] border border-[#6941D9]/25 dark:border-[#8B5CF6]/40 cursor-pointer"
              >
                {isNe ? 'नमुना सक्रिय QR टोकन' : 'Sample Active QR Token'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setTokenInput('SKN-QR-DEMO-ASHA-REVOKED');
                  resolveToken('SKN-QR-DEMO-ASHA-REVOKED');
                }}
                className="min-h-[36px] px-3 rounded-lg text-xs font-bold bg-amber-50 dark:bg-amber-950/40 text-amber-950 dark:text-amber-200 border border-amber-300 dark:border-amber-700 cursor-pointer"
              >
                {isNe ? 'नमुना खारेज QR टोकन' : 'Sample Revoked QR Token'}
              </button>
            </div>
          )}
        </section>

        {error && <StatusBanner variant="error" message={error} />}

        {/* CASE 1: PUBLIC / GENERIC LOST CARD / REVOKED — ZERO PERSONAL DATA */}
        {isPublicOrLost && !isTransferOnly && !isAuthorizedRecord && (
          <section
            aria-label={isNe ? 'हराएको कार्ड र साइन इन सूचना' : 'Child-safe lost card notice'}
            className="rounded-2xl border-2 border-dashed border-[#DCE1F7] dark:border-[#252E63] bg-white dark:bg-[#111638] p-6 space-y-4"
          >
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold bg-slate-100 dark:bg-slate-800 text-[#161736] dark:text-slate-100">
              <Lock className="w-4 h-4 text-[#6941D9] dark:text-[#22D3EE]" aria-hidden="true" />
              {viewMode === 'revoked'
                ? isNe
                  ? 'यो QR कार्ड खारेज भइसकेको छ'
                  : 'This QR card has been revoked'
                : isNe
                  ? 'बाल-सुरक्षित हराएको कार्ड पृष्ठ'
                  : 'Child-Safe Lost-Card Notice'}
            </div>

            <h2 className="text-xl font-extrabold text-[#161736] dark:text-white">
              {isNe
                ? 'यदि यो विद्यालयको परिचयपत्र भेट्नुभयो भने कृपया सुरक्षित फिर्ता गरिदिनुहोस्'
                : 'Found this school learning passport card?'}
            </h2>

            <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
              {isNe
                ? 'बालबालिकाको गोपनीयता जोगाउन यहाँ कुनै विद्यार्थीको नाम, उमेर, विद्यालय, अङ्क वा सिकाइ विवरण देखाइँदैन। यदि यो कार्ड हराएको भेट्नुभयो भने कृपया नजिकको विद्यालय कार्यालय वा स्थानीय वडा कार्यालयमा बुझाइदिनुहोस्।'
                : 'To protect child privacy, no student name, age, school, marks, or learning needs are ever displayed on public or unauthenticated scans. If you found this card, please return it to the nearest school office.'}
            </p>

            <div className="flex flex-wrap gap-3 pt-2">
              {!user && (
                <Link
                  href="/login"
                  className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl bg-gradient-to-r from-[#9333EA] via-[#4F46E5] to-[#2563EB] hover:brightness-110 text-white text-sm font-bold no-underline"
                >
                  <LogIn className="w-4 h-4" aria-hidden="true" />
                  <span>{isNe ? 'अधिकृत खाताबाट साइन इन गर्नुहोस्' : 'Sign in with authorized account'}</span>
                </Link>
              )}
              <Link
                href="/"
                className="inline-flex items-center justify-center min-h-[44px] px-4 rounded-xl border border-[#DCE1F7] dark:border-[#252E63] text-sm font-bold text-[#161736] dark:text-white no-underline"
              >
                {isNe ? 'सिकाऔँ नेपाल बारे जान्नुहोस्' : 'About Sikau Nepal'}
              </Link>
            </div>
          </section>
        )}

        {/* CASE 2: OTHER VERIFIED SCHOOL ADMIN — ZERO PRIVATE DATA + TRANSFER REQUEST FORM */}
        {isTransferOnly && (
          <section className="rounded-2xl border-2 border-[#6941D9] bg-white dark:bg-[#111638] p-6 space-y-5">
            <div className="flex items-start gap-3">
              <ArrowRightLeft className="w-6 h-6 text-[#6941D9] dark:text-[#22D3EE] shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <h2 className="text-lg font-extrabold text-[#161736] dark:text-white">
                  {isNe
                    ? 'अर्को विद्यालयको पासपोर्ट — स्थानान्तरण अनुरोध पठाउनुहोस्'
                    : 'Cross-School Passport Detected — Request Scoped Transfer'}
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                  {isNe
                    ? 'स्रोत विद्यालयले स्वीकृति नदिएसम्म विद्यार्थीको निजी विवरण, नाम वा अङ्क यहाँ देखाइँदैन। तलको फारमबाट सुरक्षित स्थानान्तरण अनुरोध पठाउनुहोस्।'
                    : 'Zero private student details are revealed before source-school approval. Submit a transfer request below; the source school will review and approve selected fields.'}
                </p>
              </div>
            </div>

            {transferSuccess ? (
              <StatusBanner
                variant="success"
                message={transferSuccess}
                action={
                  <Link
                    href="/school"
                    className="inline-flex items-center min-h-[40px] px-3.5 rounded-lg bg-[#0D1235] text-white text-xs font-bold no-underline"
                  >
                    {isNe ? 'विद्यालय स्थानान्तरण प्यानल' : 'Open School Transfers'}
                  </Link>
                }
              />
            ) : (
              <form onSubmit={handleTransferRequestSubmit} className="space-y-4">
                <div>
                  <label htmlFor="tr-purpose" className="block text-sm font-semibold mb-1">
                    {isNe ? 'स्थानान्तरणको उद्देश्य' : 'Transfer purpose'}
                  </label>
                  <input
                    id="tr-purpose"
                    type="text"
                    required
                    value={purpose}
                    onChange={(e) => setPurpose(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#DCE1F7] dark:border-[#252E63] bg-white dark:bg-[#0D1235] text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="tr-auth" className="block text-sm font-semibold mb-1">
                    {isNe ? 'अभिभावक / प्रशासनिक आधार टिप्पणी' : 'Guardian consent / authority note'}
                  </label>
                  <input
                    id="tr-auth"
                    type="text"
                    value={authorityNote}
                    onChange={(e) => setAuthorityNote(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#DCE1F7] dark:border-[#252E63] bg-white dark:bg-[#0D1235] text-sm"
                  />
                </div>

                <fieldset className="space-y-2">
                  <legend className="text-sm font-semibold">
                    {isNe ? 'अनुरोध गरिने क्षेत्रहरू (सहपाठी इतिहास कहिल्यै समावेश हुँदैन):' : 'Requested fields (peer histories are strictly excluded):'}
                  </legend>
                  <div className="flex flex-wrap gap-2">
                    {[
                      { id: 'learner_ref', en: 'Persistent Learner Ref', ne: 'स्थायी विद्यार्थी सन्दर्भ' },
                      { id: 'full_name', en: 'Full Name', ne: 'पूरा नाम' },
                      { id: 'birth_year', en: 'Birth Year', ne: 'जन्म वर्ष' },
                      { id: 'skill_reviews', en: 'Teacher-Reviewed Next Steps', ne: 'शिक्षक-समीक्षित अर्को चरण' },
                      { id: 'term_results', en: 'Verified Term Results', ne: 'प्रमाणित त्रैमासिक नतिजा' },
                    ].map((f) => (
                      <label
                        key={f.id}
                        className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-[#DCE1F7] dark:border-[#252E63] text-xs font-semibold cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={selectedFields.includes(f.id)}
                          onChange={() => toggleField(f.id)}
                        />
                        <span>{isNe ? f.ne : f.en}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>

                <button
                  type="submit"
                  disabled={transferSubmitting}
                  className="min-h-[46px] px-5 rounded-xl bg-gradient-to-r from-[#9333EA] via-[#4F46E5] to-[#2563EB] hover:brightness-110 text-white text-sm font-bold cursor-pointer"
                >
                  {transferSubmitting
                    ? isNe
                      ? 'अनुरोध पठाउँदै...'
                      : 'Submitting request...'
                    : isNe
                      ? 'स्रोत विद्यालयमा स्थानान्तरण अनुरोध पठाउनुहोस्'
                      : 'Submit transfer request to source school'}
                </button>
              </form>
            )}
          </section>
        )}

        {/* CASE 3: AUTHORIZED VIEW (OWN STUDENT / SAME SCHOOL ADMIN / ASSIGNED TEACHER) */}
        {isAuthorizedRecord && learnerObj && (
          <section className="rounded-2xl border border-[#6941D9]/35 dark:border-[#8B5CF6]/45 bg-white dark:bg-[#111638] p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#E0E5F6] dark:border-[#252E63]">
              <div>
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#6941D9] dark:text-[#22D3EE]">
                  <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                  {isNe ? 'अधिकृत शिक्षा पासपोर्ट दृश्य' : 'Authorized Shiksha Passport Record'}
                </span>
                <h2 className="mt-1 text-xl font-extrabold text-[#161736] dark:text-white">
                  {learnerObj.fullName || learnerObj.full_name}
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                  {learnerObj.learnerRef || learnerObj.learner_ref}
                  {resolvedSchoolName ? ` · ${resolvedSchoolName}` : ''}
                  {result?.className ? ` · ${result.className}` : ''}
                </p>
              </div>
              <Link
                href={`/print/passport/${encodeURIComponent(learnerObj.id || 'learner-asha')}`}
                className="inline-flex items-center gap-1.5 min-h-[42px] px-4 rounded-xl bg-[#0D1235] text-white text-xs sm:text-sm font-bold no-underline"
              >
                <Printer className="w-4 h-4" aria-hidden="true" />
                <span>{isNe ? 'छाप्न मिल्ने पासपोर्ट' : 'Printable Passport'}</span>
              </Link>
            </div>

            {/* Skill reviews */}
            <div className="space-y-2.5">
              <h3 className="text-sm font-bold text-[#161736] dark:text-white">
                {isNe ? 'शिक्षक-समीक्षित सीप र अर्को चरण' : 'Teacher-Approved Skill Reviews'}
              </h3>
              {reviews.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  {isNe ? 'कुनै समीक्षा अभिलेख छैन।' : 'No skill reviews recorded yet.'}
                </p>
              ) : (
                <div className="space-y-2">
                  {reviews.map((r) => (
                    <div
                      key={r.id || `${r.skillId}-${r.updatedAt}`}
                      className="rounded-xl p-3.5 bg-[#F4F6FD] dark:bg-[#18204D] border border-[#E0E5F6] dark:border-[#252E63] text-sm"
                    >
                      <div className="flex flex-wrap justify-between gap-2 font-bold">
                        <span>{formatSkillLabel(r, isNe)}</span>
                        <span className="text-xs px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/40 text-amber-950 dark:text-amber-200">
                          {r.status}
                        </span>
                      </div>
                      {(r.nextStepEn || r.nextStepNe) && (
                        <p className="mt-1 text-xs sm:text-sm text-[#6941D9] dark:text-[#22D3EE] font-semibold">
                          {isNe ? 'अर्को चरण:' : 'Next step:'} {isNe ? r.nextStepNe || r.nextStepEn : r.nextStepEn || r.nextStepNe}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Term results */}
            {termResults.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-sm font-bold text-[#161736] dark:text-white">
                  {isNe ? 'प्रमाणित त्रैमासिक नतिजा' : 'Verified Term Results'}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {termResults.map((t) => (
                    <div
                      key={t.id || `${t.termName}-${t.subjectName}`}
                      className="rounded-xl p-3 bg-[#F4F6FD] dark:bg-[#18204D] border border-[#E0E5F6] dark:border-[#252E63] text-xs sm:text-sm flex justify-between gap-2"
                    >
                      <div>
                        <div className="font-bold">{t.subjectName || t.subject_name}</div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {t.termName || t.term_name} ({t.academicYear || t.academic_year})
                        </div>
                      </div>
                      <div className="font-mono font-bold text-[#161736] dark:text-white">
                        {t.marksObtained ?? t.marks} / {t.maxMarks ?? 100}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
