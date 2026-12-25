'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  History,
  Plus,
  Printer,
  QrCode,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useAuth } from '@/components/providers/AppProviders';
import { useI18n } from '@/lib/i18n';
import { useTeacherWorkspace } from '@/components/teacher/TeacherWorkspaceContext';
import { buildSafePassportUrl } from '@/lib/domain/passport';

const BASE_PATH = (process.env.NEXT_PUBLIC_BASE_PATH || '').replace(/\/+$/, '');
const PAGE_SIZE = 12;

function skillTitle(skill, isNe) {
  if (!skill) return '';
  return isNe ? skill.titleNe || skill.titleEn || skill.id : skill.titleEn || skill.id;
}

function formatStatusLabel(status, isNe) {
  if (status === 'demonstrated') return isNe ? 'प्रदर्शन गरिएको' : 'Demonstrated';
  if (status === 'practising') return isNe ? 'अभ्यास गर्दै' : 'Practising';
  return isNe ? 'जाँच नभएको' : 'Not checked';
}

export default function TeacherPassportHub({ initialLearnerId = '' }) {
  const { demoMode } = useAuth();
  const { lang } = useI18n();
  const isNe = lang === 'ne';
  const {
    classes,
    selectedClassId,
    setSelectedClassId,
    workspace,
    offline,
    saveSkillReview,
  } = useTeacherWorkspace();

  const roster = useMemo(() => workspace?.roster || [], [workspace]);
  const skills = useMemo(() => workspace?.skills || [], [workspace]);
  const skillReviews = useMemo(() => workspace?.skillReviews || [], [workspace]);
  const termResults = useMemo(() => workspace?.termResults || [], [workspace]);
  const correctionRequests = useMemo(() => workspace?.correctionRequests || [], [workspace]);

  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(0);
  const [selectedLearnerId, setSelectedLearnerId] = useState(initialLearnerId || '');
  const [profileTab, setProfileTab] = useState('overview'); // overview | skills | results | history
  const [yearFilter, setYearFilter] = useState('all');
  const [expandedRevisions, setExpandedRevisions] = useState({});

  // Authorized QR scan / lookup
  const [showQrScanner, setShowQrScanner] = useState(false);
  const [qrInput, setQrInput] = useState('');
  const [qrLookupMsg, setQrLookupMsg] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [showQrCard, setShowQrCard] = useState(false);

  // Focused Add Review modal (never permanently occupies half the screen!)
  const [showAddReview, setShowAddReview] = useState(false);
  const [reviewForm, setReviewForm] = useState({
    skillId: '',
    status: 'practising',
    strengthEn: '',
    evidenceEn: '',
    nextStepEn: '',
    nextCheckDate: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
  });
  const [savingReview, setSavingReview] = useState(false);
  const [saveNotice, setSaveNotice] = useState('');

  // Sync learnerId from URL if opened directly
  useEffect(() => {
    if (initialLearnerId) {
      setSelectedLearnerId(initialLearnerId);
      return;
    }
    if (typeof window === 'undefined') return;
    const qs = new URLSearchParams(window.location.search);
    const lId = qs.get('learnerId');
    if (lId) setSelectedLearnerId(lId);
  }, [initialLearnerId]);

  const skillById = useMemo(() => {
    const m = new Map();
    for (const s of skills) m.set(s.id, s);
    return m;
  }, [skills]);

  const filteredRoster = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = q
      ? roster.filter(
          (r) =>
            String(r.fullName || '').toLowerCase().includes(q) ||
            String(r.learnerRef || '').toLowerCase().includes(q) ||
            String(r.localAlias || '').toLowerCase().includes(q)
        )
      : roster;
    return list;
  }, [roster, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredRoster.length / PAGE_SIZE));
  const pagedRoster = filteredRoster.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

  const recentProfiles = useMemo(() => {
    const reviewedIds = new Set(skillReviews.map((r) => r.learnerId));
    const preferred = roster.filter((r) => reviewedIds.has(r.learnerId));
    return (preferred.length > 0 ? preferred : roster).slice(0, 4);
  }, [roster, skillReviews]);

  const selectedStudent = useMemo(
    () => roster.find((r) => r.learnerId === selectedLearnerId) || null,
    [roster, selectedLearnerId]
  );

  const studentReviews = useMemo(() => {
    if (!selectedStudent) return [];
    return skillReviews
      .filter((r) => r.learnerId === selectedStudent.learnerId)
      .sort((a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0));
  }, [selectedStudent, skillReviews]);

  const studentResults = useMemo(() => {
    if (!selectedStudent) return [];
    return termResults.filter((tr) => tr.learnerId === selectedStudent.learnerId);
  }, [selectedStudent, termResults]);

  const availableYears = useMemo(
    () => Array.from(new Set(studentResults.map((r) => String(r.academicYear)))).sort().reverse(),
    [studentResults]
  );

  const filteredResults = useMemo(() => {
    if (yearFilter === 'all') return studentResults;
    return studentResults.filter((r) => String(r.academicYear) === yearFilter);
  }, [studentResults, yearFilter]);

  const studentCorrections = useMemo(() => {
    if (!selectedStudent) return [];
    return correctionRequests.filter((c) => c.learnerId === selectedStudent.learnerId);
  }, [selectedStudent, correctionRequests]);

  // Subject progress bars derived strictly from stored verified term results
  const subjectProgress = useMemo(() => {
    const bySubject = new Map();
    for (const r of studentResults) {
      if (r.verificationStatus !== 'verified') continue;
      const prev = bySubject.get(r.subjectName);
      if (!prev || String(r.academicYear) >= String(prev.academicYear)) {
        bySubject.set(r.subjectName, r);
      }
    }
    return Array.from(bySubject.values()).map((r) => ({
      subject: r.subjectName,
      marks: r.marksObtained,
      max: r.maxMarks || 100,
      pct: Math.round((Number(r.marksObtained) / Math.max(1, Number(r.maxMarks || 100))) * 100),
      termName: `${r.termName} (${r.academicYear})`,
    }));
  }, [studentResults]);

  const latestReview = studentReviews[0] || null;

  // Lazy-load qrcode ONLY when teacher expands QR badge
  useEffect(() => {
    let cancelled = false;
    async function generateQr() {
      if (!showQrCard || !selectedStudent) return;
      const QRCode = (await import('qrcode')).default;
      const origin =
        typeof window !== 'undefined' ? `${window.location.origin}${BASE_PATH}` : 'http://localhost:3000';
      const token =
        demoMode && selectedStudent.learnerId === 'learner-asha'
          ? 'SKN-QR-DEMO-ASHA-2026A'
          : selectedStudent.activeCredentialPreview || selectedStudent.learnerRef;
      const safeUrl = buildSafePassportUrl(origin, token);
      const dataUrl = await QRCode.toDataURL(safeUrl, {
        width: 160,
        margin: 2,
        color: { dark: '#122F46', light: '#FFFFFF' },
      });
      if (!cancelled) setQrDataUrl(dataUrl);
    }
    generateQr();
    return () => {
      cancelled = true;
    };
  }, [showQrCard, selectedStudent, demoMode]);

  const handleOpenAddReview = useCallback(() => {
    const base = latestReview;
    setReviewForm({
      skillId: base?.skillId || skills[0]?.id || 'skill-frac-unlike',
      status: base?.status || 'practising',
      strengthEn:
        (isNe ? base?.strengthNe : base?.strengthEn) ||
        base?.strengthEn ||
        'Can explain visual fraction models clearly.',
      evidenceEn:
        (isNe ? base?.evidenceNe : base?.evidenceEn) ||
        base?.evidenceEn ||
        '',
      nextStepEn:
        (isNe ? base?.nextStepNe : base?.nextStepEn) ||
        base?.nextStepEn ||
        '',
      nextCheckDate:
        base?.nextCheckDate || new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
    });
    setShowAddReview(true);
  }, [latestReview, skills, isNe]);

  const handleSaveReview = async (e) => {
    e.preventDefault();
    if (!selectedStudent || !reviewForm.skillId) return;
    setSavingReview(true);
    setSaveNotice('');
    try {
      const saved = await saveSkillReview({
        id: latestReview?.skillId === reviewForm.skillId ? latestReview.id : undefined,
        learnerId: selectedStudent.learnerId,
        enrolmentId: selectedStudent.id,
        skillId: reviewForm.skillId,
        status: reviewForm.status,
        strengthEn: reviewForm.strengthEn.trim(),
        strengthNe: reviewForm.strengthEn.trim(),
        evidenceEn: reviewForm.evidenceEn.trim(),
        evidenceNe: reviewForm.evidenceEn.trim(),
        nextStepEn: reviewForm.nextStepEn.trim(),
        nextStepNe: reviewForm.nextStepEn.trim(),
        nextCheckDate: reviewForm.nextCheckDate || null,
      });
      setShowAddReview(false);
      setSaveNotice(
        isNe
          ? `समीक्षा सुरक्षित गरियो (संस्करण ${saved?.revision || 1})।`
          : `Saved review (Revision ${saved?.revision || 1}). Official term marks remain unchanged.`
      );
    } catch (err) {
      setSaveNotice(err?.message || 'Could not save review.');
    } finally {
      setSavingReview(false);
    }
  };

  const handleAuthorizedQrResolve = async (e) => {
    e.preventDefault();
    if (!qrInput.trim()) return;
    setQrLookupMsg('');
    try {
      const res = await fetch('/api/passport/resolve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ token: qrInput.trim() }),
      });
      const json = await res.json();
      if (!res.ok) {
        setQrLookupMsg(json.message || 'Could not resolve token.');
        return;
      }
      if (json.viewType === 'authorized_staff' && json.learner?.id) {
        const matchInClass = roster.find((r) => r.learnerId === json.learner.id);
        if (matchInClass) {
          setSelectedLearnerId(matchInClass.learnerId);
          setShowQrScanner(false);
          setQrInput('');
          return;
        }
      }
      setQrLookupMsg(
        json.message ||
          (isNe
            ? 'यो कार्ड तपाईंको तोकिएको कक्षामा फेला परेन वा पहुँच अनुमति छैन।'
            : 'This ID is either not assigned to your class or has been revoked.')
      );
    } catch {
      setQrLookupMsg('Could not verify QR token.');
    }
  };

  const syncStatusLabel = !offline?.online
    ? isNe
      ? 'यस डिभाइसमा सुरक्षित (अफलाइन)'
      : 'Saved on this device'
    : (offline?.pendingCount || 0) > 0
      ? isNe
        ? 'सिङ्क हुन बाँकी'
        : 'Waiting to sync'
      : isNe
        ? 'सिङ्क भयो'
        : 'Synced';

  // ==================== DIRECTORY VIEW ====================
  if (!selectedStudent) {
    return (
      <div className="space-y-5 max-w-5xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-[#122F46] dark:text-white flex items-center gap-2">
              <Award className="w-6 h-6 text-[#006E64] dark:text-[#2AB3A6]" aria-hidden="true" />
              {isNe ? 'शिक्षा ई-पासपोर्ट' : 'Shiksha E-Passport'}
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              {isNe
                ? 'तपाईंको तोकिएका कक्षाका विद्यार्थीहरूको सीप प्रमाण र अर्को सिकाइ कदम।'
                : 'Teacher-reviewed strengths, next steps, and verified school results for your assigned learners.'}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowQrScanner((v) => !v)}
            className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-600 text-xs sm:text-sm font-bold inline-flex items-center gap-2 self-start cursor-pointer hover:border-[#006E64]"
          >
            <QrCode className="w-4 h-4 text-[#006E64] dark:text-[#2AB3A6]" aria-hidden="true" />
            {isNe ? 'विद्यार्थी ID स्क्यान / खोज' : 'Scan Student ID'}
          </button>
        </div>

        {/* Optional Authorized QR Lookup */}
        {showQrScanner ? (
          <form
            onSubmit={handleAuthorizedQrResolve}
            className="rounded-2xl border border-[#006E64]/40 bg-white dark:bg-[#122333] p-4 space-y-3"
          >
            <div className="text-xs font-bold text-[#122F46] dark:text-white">
              {isNe
                ? 'अधिकृत विद्यार्थी परिचयपत्र QR कोड प्रविष्ट गर्नुहोस् (अर्को विद्यालयको पहुँच निषेध छ)'
                : 'Enter an authorized wearable ID QR reference (scoped strictly to your assigned classes)'}
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={qrInput}
                onChange={(e) => setQrInput(e.target.value)}
                placeholder={demoMode ? 'e.g. SKN-QR-DEMO-ASHA-2026A' : 'SKN-QR-...'}
                className="flex-1 min-w-[200px] min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0B1620] px-3 text-sm font-mono"
              />
              <button
                type="submit"
                className="min-h-[42px] px-4 rounded-xl bg-[#006E64] text-white text-xs sm:text-sm font-bold cursor-pointer"
              >
                {isNe ? 'खोज्नुहोस्' : 'Open Profile'}
              </button>
            </div>
            {qrLookupMsg ? (
              <p className="text-xs font-semibold text-amber-800 dark:text-[#FFC47A]">{qrLookupMsg}</p>
            ) : null}
          </form>
        ) : null}

        {/* Search + Class Filter */}
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(0);
              }}
              placeholder={
                isNe
                  ? 'विद्यार्थीको नाम वा ID खोज्नुहोस् (जस्तै: SKN-LRN-0007)'
                  : 'Search student name or reference (e.g. SKN-LRN-0007)'
              }
              aria-label={isNe ? 'विद्यार्थी खोज्नुहोस्' : 'Search students'}
              className="w-full min-h-[44px] pl-10 pr-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#122333] text-sm"
            />
          </div>

          {classes.length > 1 ? (
            <select
              aria-label={isNe ? 'कक्षा फिल्टर' : 'Filter by assigned class'}
              value={selectedClassId}
              onChange={(e) => {
                setSelectedClassId(e.target.value);
                setPage(0);
              }}
              className="min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#122333] px-3 text-sm font-semibold"
            >
              {classes.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {cls.name}
                </option>
              ))}
            </select>
          ) : null}
        </div>

        {/* Recent / Reviewed Profiles */}
        {recentProfiles.length > 0 && !searchQuery ? (
          <section className="space-y-2">
            <h2 className="text-xs font-extrabold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              {isNe ? 'हालैका प्रोफाइलहरू' : 'Recent Profiles'}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {recentProfiles.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setSelectedLearnerId(st.learnerId)}
                  className="text-left rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#122333] hover:border-[#006E64] p-3.5 space-y-1 cursor-pointer transition-colors"
                >
                  <div className="font-bold text-sm text-[#122F46] dark:text-white truncate">
                    {st.fullName}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                    {st.learnerRef} · {st.localAlias}
                  </div>
                </button>
              ))}
            </div>
          </section>
        ) : null}

        {/* Student List (Paginated) */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#122333] overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400">
            <span>
              {filteredRoster.length} {isNe ? 'विद्यार्थी' : 'learners in assigned class'}
            </span>
            {totalPages > 1 ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page === 0}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  className="px-2 py-1 rounded border disabled:opacity-40 cursor-pointer"
                >
                  ‹
                </button>
                <span>
                  {page + 1} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={page >= totalPages - 1}
                  onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                  className="px-2 py-1 rounded border disabled:opacity-40 cursor-pointer"
                >
                  ›
                </button>
              </div>
            ) : null}
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-700">
            {pagedRoster.map((st) => {
              const rev = skillReviews.find((r) => r.learnerId === st.learnerId);
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setSelectedLearnerId(st.learnerId)}
                  className="w-full text-left px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-full bg-[#122F46] text-white font-bold text-sm flex items-center justify-center shrink-0">
                      {String(st.fullName || 'S').slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-sm text-[#122F46] dark:text-white truncate">
                        {st.fullName}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                        {st.learnerRef} · {st.localAlias}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {rev ? (
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-teal-50 dark:bg-teal-950/60 text-[#006E64] dark:text-[#2AB3A6]">
                        {formatStatusLabel(rev.status, isNe)}
                      </span>
                    ) : null}
                    <span className="text-xs font-bold text-[#006E64] dark:text-[#2AB3A6]">
                      {isNe ? 'खोल्नुहोस् →' : 'Open →'}
                    </span>
                  </div>
                </button>
              );
            })}
            {pagedRoster.length === 0 ? (
              <div className="p-6 text-center text-sm text-slate-500 dark:text-slate-400">
                {isNe ? 'कुनै विद्यार्थी भेटिएन।' : 'No matching learners found.'}
              </div>
            ) : null}
          </div>
        </section>
      </div>
    );
  }

  // ==================== FULL-WIDTH STUDENT PROFILE VIEW ====================
  return (
    <div className="space-y-5 max-w-5xl">
      {/* Top Return + Sync Badge */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            setSelectedLearnerId('');
            setShowQrCard(false);
            setSaveNotice('');
          }}
          className="min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-600 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer hover:border-[#006E64]"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          {isNe ? 'विद्यार्थी सूचीमा फर्कनुहोस्' : 'Back to Students'}
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
            {syncStatusLabel}
          </span>
          <Link
            href={`/print/passport/${encodeURIComponent(selectedStudent.learnerId)}/`}
            className="min-h-[40px] px-3.5 rounded-xl bg-[#122F46] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 no-underline"
          >
            <Printer className="w-4 h-4" aria-hidden="true" />
            {isNe ? 'PDF प्रिन्ट' : 'Print PDF'}
          </Link>
        </div>
      </div>

      {saveNotice ? (
        <div
          role="status"
          className="rounded-xl border border-teal-300 dark:border-teal-800 bg-teal-50 dark:bg-teal-950/40 px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#122F46] dark:text-teal-100 flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 text-[#006E64] dark:text-[#2AB3A6]" aria-hidden="true" />
          {saveNotice}
        </div>
      ) : null}

      {/* Full-Width Profile Header Card */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#122333] p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-[#122F46] text-white font-extrabold text-xl flex items-center justify-center shrink-0">
              {String(selectedStudent.fullName || 'S').slice(0, 2).toUpperCase()}
            </div>
            <div className="space-y-1">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#006E64] dark:text-[#2AB3A6]">
                {isNe ? 'प्रस्तावित शिक्षा ई-पासपोर्ट' : 'Proposed Shiksha E-Passport'}
              </div>
              <h1 className="text-xl sm:text-2xl font-extrabold text-[#122F46] dark:text-white">
                {selectedStudent.fullName}
              </h1>
              <div className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 flex flex-wrap gap-x-3 gap-y-1">
                <span>{workspace?.class?.name}</span>
                <span>•</span>
                <span>{workspace?.school?.name}</span>
                <span>•</span>
                <span className="font-mono font-bold">{selectedStudent.learnerRef}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowQrCard((v) => !v)}
              className="min-h-[42px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-600 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <QrCode className="w-4 h-4 text-[#006E64] dark:text-[#2AB3A6]" aria-hidden="true" />
              {showQrCard ? (isNe ? 'QR लुकाउनुहोस्' : 'Hide ID QR') : isNe ? 'ID QR देखाउनुहोस्' : 'Show ID QR'}
            </button>
          </div>
        </div>

        {showQrCard ? (
          <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-700 flex flex-wrap items-center gap-4">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`Opaque QR for ${selectedStudent.learnerRef}`}
                className="w-24 h-24 rounded-lg border border-slate-200 bg-white p-1"
              />
            ) : null}
            <div className="text-xs text-slate-600 dark:text-slate-300 max-w-md space-y-1">
              <div className="font-bold text-[#122F46] dark:text-white">
                {isNe ? 'गोप्य परिचयपत्र QR (कक्षाको कार्डभन्दा अलग)' : 'Wearable ID QR (Separate from Classroom Answer Cards)'}
              </div>
              <p>
                {isNe
                  ? 'यो QR कोडमा विद्यार्थीको कुनै व्यक्तिगत विवरण हुँदैन। बाहिरी व्यक्तिले स्क्यान गर्दा हराएको-कार्ड सूचना मात्र देखिन्छ।'
                  : 'Contains only an opaque revocable reference with zero personal details. Public scans see only a generic lost-card notice.'}
              </p>
            </div>
          </div>
        ) : null}
      </section>

      {/* Lead Action Card: What to try next + Add Review button */}
      <section className="rounded-2xl border-2 border-[#006E64]/30 bg-white dark:bg-[#122333] p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="text-xs font-extrabold uppercase tracking-wider text-[#006E64] dark:text-[#2AB3A6]">
              {isNe ? 'अर्को के अभ्यास गर्ने' : 'What to Try Next'}
            </div>
            <p className="text-base sm:text-lg font-bold text-[#122F46] dark:text-white">
              {latestReview
                ? (isNe ? latestReview.nextStepNe : latestReview.nextStepEn) || latestReview.nextStepEn
                : isNe
                  ? 'अझै शिक्षक समीक्षा सुरक्षित गरिएको छैन। पहिलो समीक्षा थप्नुहोस्।'
                  : 'No dated skill review saved yet. Add the first review below.'}
            </p>
            {latestReview?.nextCheckDate ? (
              <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                {isNe ? 'अर्को जाँच मिति:' : 'Follow-up date:'} {latestReview.nextCheckDate} ·{' '}
                {isNe ? `संस्करण ${latestReview.revision || 1}` : `Revision ${latestReview.revision || 1}`}
              </div>
            ) : null}
          </div>

          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              type="button"
              onClick={handleOpenAddReview}
              className="min-h-[44px] px-4 rounded-xl bg-[#006E64] hover:bg-[#005850] text-white text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              {isNe ? 'समीक्षा थप्नुहोस्' : 'Add Review'}
            </button>
            <button
              type="button"
              onClick={() => setProfileTab('history')}
              className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-600 text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <History className="w-4 h-4" aria-hidden="true" />
              {isNe ? 'इतिहास हेर्नुहोस्' : 'View History'}
            </button>
          </div>
        </div>
      </section>

      {/* Secondary Full-Width Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-700 pb-3">
        {[
          { id: 'overview', en: 'Overview', ne: 'सारांश' },
          { id: 'skills', en: 'Skills & Evidence', ne: 'सीप र प्रमाण' },
          { id: 'results', en: 'Academic Results', ne: 'शैक्षिक नतिजा' },
          { id: 'history', en: 'History', ne: 'इतिहास' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setProfileTab(t.id)}
            aria-current={profileTab === t.id ? 'page' : undefined}
            className={`min-h-[42px] px-4 rounded-xl text-xs sm:text-sm font-bold border cursor-pointer ${
              profileTab === t.id
                ? 'bg-[#006E64] text-white border-[#006E64]'
                : 'bg-white dark:bg-[#122333] border-slate-200 dark:border-slate-700'
            }`}
          >
            {isNe ? t.ne : t.en}
          </button>
        ))}
      </div>

      {/* Tab 1: Overview */}
      {profileTab === 'overview' ? (
        <div className="space-y-4">
          {/* Subject Performance Bars */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#122333] p-5 space-y-3">
            <h2 className="text-sm font-extrabold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              {isNe ? 'विषयगत शैक्षिक प्रगति (विद्यालय नतिजा)' : 'Subject Performance (Verified School Results)'}
            </h2>
            {subjectProgress.length === 0 ? (
              <p className="text-sm text-slate-600 dark:text-slate-300">
                {isNe ? 'प्रमाणित त्रैमासिक नतिजा उपलब्ध छैन।' : 'No verified school term results recorded yet.'}
              </p>
            ) : (
              <div className="space-y-3">
                {subjectProgress.map((sp) => (
                  <div key={sp.subject} className="space-y-1">
                    <div className="flex items-center justify-between text-sm font-bold">
                      <span>
                        {sp.subject}{' '}
                        <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                          ({sp.termName})
                        </span>
                      </span>
                      <span>
                        {sp.marks}/{sp.max} ({sp.pct}%)
                      </span>
                    </div>
                    <div className="h-3 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#006E64] dark:bg-[#2AB3A6]"
                        style={{ width: `${Math.min(100, sp.pct)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Strengths vs Needs Practice */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <section className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#122333] p-5 space-y-2">
              <h2 className="text-sm font-extrabold uppercase tracking-wide text-[#006E64] dark:text-[#2AB3A6]">
                {isNe ? 'सबल पक्षहरू' : 'Strengths'}
              </h2>
              <p className="text-sm text-slate-700 dark:text-slate-200">
                {latestReview
                  ? (isNe ? latestReview.strengthNe : latestReview.strengthEn) || latestReview.strengthEn
                  : isNe
                    ? 'अझै विवरण थपिएको छैन।'
                    : 'No strengths recorded yet.'}
              </p>
            </section>

            <section className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#122333] p-5 space-y-2">
              <h2 className="text-sm font-extrabold uppercase tracking-wide text-amber-800 dark:text-[#FFC47A]">
                {isNe ? 'अभ्यास आवश्यक' : 'Needs Practice'}
              </h2>
              <ul className="space-y-1 text-sm text-slate-700 dark:text-slate-200">
                {studentReviews.filter((r) => r.status === 'practising').length > 0 ? (
                  studentReviews
                    .filter((r) => r.status === 'practising')
                    .map((r) => (
                      <li key={r.id}>
                        • {skillTitle(skillById.get(r.skillId), isNe) || r.skillId}
                      </li>
                    ))
                ) : (
                  <li>{isNe ? 'कुनै सक्रिय अभ्यास सूची छैन।' : 'No skills marked as practising yet.'}</li>
                )}
              </ul>
            </section>
          </div>
        </div>
      ) : null}

      {/* Tab 2: Skills & Evidence */}
      {profileTab === 'skills' ? (
        <section className="space-y-3">
          <div className="rounded-xl border border-[#006E64]/30 bg-[#006E64]/5 dark:bg-[#2AB3A6]/10 px-4 py-2.5 text-xs font-semibold flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#006E64] dark:text-[#2AB3A6] shrink-0" aria-hidden="true" />
            {isNe
              ? 'शिक्षक-अनुमोदित सीप प्रमाणहरू विद्यालयको आधिकारिक परीक्षा अङ्कभन्दा अलग राखिन्छन्।'
              : 'Teacher-approved skill evidence is kept strictly separate from official school term marks.'}
          </div>

          {studentReviews.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#122333] p-6 text-sm text-slate-600 dark:text-slate-300">
              {isNe ? 'अझै सीप समीक्षा छैन।' : 'No teacher skill reviews recorded yet.'}
            </div>
          ) : (
            studentReviews.map((rev) => {
              const sk = skillById.get(rev.skillId);
              const revisions = Array.isArray(rev.revisionsJson) ? rev.revisionsJson : [];
              const expanded = Boolean(expandedRevisions[rev.id]);
              return (
                <div
                  key={rev.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#122333] p-5 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-extrabold text-base text-[#122F46] dark:text-white">
                      {skillTitle(sk, isNe) || rev.skillId}
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-teal-50 dark:bg-teal-950/60 text-[#006E64] dark:text-[#2AB3A6]">
                      {formatStatusLabel(rev.status, isNe)} · Rev {rev.revision || 1}
                    </span>
                  </div>
                  <p className="text-sm text-slate-700 dark:text-slate-200">
                    <strong>{isNe ? 'प्रमाण:' : 'Evidence:'}</strong>{' '}
                    {(isNe ? rev.evidenceNe : rev.evidenceEn) || rev.evidenceEn}
                  </p>
                  <p className="text-sm text-slate-700 dark:text-slate-200">
                    <strong>{isNe ? 'अर्को कदम:' : 'Next step:'}</strong>{' '}
                    {(isNe ? rev.nextStepNe : rev.nextStepEn) || rev.nextStepEn}
                  </p>

                  {revisions.length > 0 ? (
                    <div>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedRevisions((prev) => ({ ...prev, [rev.id]: !prev[rev.id] }))
                        }
                        className="text-xs font-bold text-[#006E64] dark:text-[#2AB3A6] inline-flex items-center gap-1 cursor-pointer"
                      >
                        {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                        {expanded
                          ? isNe
                            ? 'पुरानो संस्करण लुकाउनुहोस्'
                            : 'Hide older revisions'
                          : isNe
                            ? `पुरानो संस्करण हेर्नुहोस् (${revisions.length})`
                            : `Expand older revisions (${revisions.length})`}
                      </button>
                      {expanded ? (
                        <ul className="mt-2 space-y-1 text-xs text-slate-600 dark:text-slate-300 border-l-2 border-slate-200 dark:border-slate-700 pl-3">
                          {revisions.map((rItem, idx) => (
                            <li key={idx}>
                              Rev {rItem.revision || idx + 1} · {rItem.status} · {rItem.nextStepEn || ''} ({String(rItem.at || '').slice(0, 10)})
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              );
            })
          )}
        </section>
      ) : null}

      {/* Tab 3: Academic Results */}
      {profileTab === 'results' ? (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#122333] p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-extrabold text-[#122F46] dark:text-white">
              {isNe ? 'विद्यालयका त्रैमासिक/वार्षिक नतिजा' : 'School-Issued Academic Results'}
            </h2>
            {availableYears.length > 0 ? (
              <select
                aria-label={isNe ? 'शैक्षिक वर्ष' : 'Filter by academic year'}
                value={yearFilter}
                onChange={(e) => setYearFilter(e.target.value)}
                className="min-h-[38px] rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0B1620] px-3 text-xs font-bold"
              >
                <option value="all">{isNe ? 'सबै वर्ष' : 'All Years'}</option>
                {availableYears.map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>
            ) : null}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400">
                  <th className="py-2 pr-3">{isNe ? 'वर्ष' : 'Year'}</th>
                  <th className="py-2 pr-3">{isNe ? 'परीक्षा' : 'Term'}</th>
                  <th className="py-2 pr-3">{isNe ? 'विषय' : 'Subject'}</th>
                  <th className="py-2 pr-3">{isNe ? 'अङ्क' : 'Marks'}</th>
                  <th className="py-2">{isNe ? 'स्रोत' : 'Source'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
                {filteredResults.map((tr) => (
                  <tr key={tr.id}>
                    <td className="py-2.5 pr-3 font-semibold">{tr.academicYear}</td>
                    <td className="py-2.5 pr-3">{tr.termName}</td>
                    <td className="py-2.5 pr-3 font-bold">{tr.subjectName}</td>
                    <td className="py-2.5 pr-3 font-extrabold">
                      {tr.marksObtained} / {tr.maxMarks}
                    </td>
                    <td className="py-2.5">
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 dark:bg-slate-800">
                        {tr.sourceType === 'school_term'
                          ? isNe
                            ? 'विद्यालय नतिजा'
                            : 'School Term Result'
                          : tr.sourceType}
                      </span>
                    </td>
                  </tr>
                ))}
                {filteredResults.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-5 text-center text-slate-500">
                      {isNe ? 'कुनै नतिजा छैन।' : 'No academic term results for this filter.'}
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {/* Tab 4: History (Timeline + Corrections) */}
      {profileTab === 'history' ? (
        <section className="space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#122333] p-5 space-y-3">
            <h2 className="text-base font-extrabold text-[#122F46] dark:text-white">
              {isNe ? 'सिकाइ प्रगति इतिहास' : 'Academic & Review Timeline'}
            </h2>
            <ul className="space-y-2.5 text-sm">
              {studentReviews.map((rev) => (
                <li key={rev.id} className="border-l-2 border-[#006E64] pl-3 py-0.5">
                  <div className="font-bold">
                    {skillTitle(skillById.get(rev.skillId), isNe)} — {formatStatusLabel(rev.status, isNe)}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {String(rev.updatedAt || '').slice(0, 10)} · {rev.verifiedByName || 'Teacher'} · Rev {rev.revision || 1}
                  </div>
                </li>
              ))}
              {studentResults.map((tr) => (
                <li key={tr.id} className="border-l-2 border-slate-300 dark:border-slate-600 pl-3 py-0.5">
                  <div className="font-bold">
                    {tr.termName} ({tr.academicYear}) — {tr.subjectName}: {tr.marksObtained}/{tr.maxMarks}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">School Term Result</div>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#122333] p-5 space-y-2">
            <h2 className="text-sm font-extrabold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              {isNe ? 'विद्यार्थी सच्याउने अनुरोधहरू' : 'Student Correction Requests'}
            </h2>
            {studentCorrections.length === 0 ? (
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {isNe ? 'कुनै सच्याउने अनुरोध छैन।' : 'No correction requests for this learner.'}
              </p>
            ) : (
              <ul className="space-y-2 text-xs">
                {studentCorrections.map((c) => (
                  <li key={c.id} className="rounded-lg bg-slate-50 dark:bg-slate-800/50 p-3">
                    <span className="font-bold uppercase">{c.status}:</span> {c.description}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      ) : null}

      {/* Focused Add Review Modal (opens ONLY when teacher clicks Add Review) */}
      {showAddReview ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={isNe ? 'शिक्षक समीक्षा थप्नुहोस्' : 'Add Teacher Review'}
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleSaveReview}
            className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#122333] border border-slate-200 dark:border-slate-700 p-5 sm:p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-extrabold text-[#122F46] dark:text-white">
                {isNe ? 'समीक्षा थप्नुहोस् — ' : 'Add Teacher Review — '}
                {selectedStudent.fullName}
              </h2>
              <button
                type="button"
                onClick={() => setShowAddReview(false)}
                aria-label={isNe ? 'बन्द गर्नुहोस्' : 'Close'}
                className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <label className="block space-y-1">
                <span className="text-xs font-bold">{isNe ? 'सीप' : 'Skill'}</span>
                <select
                  value={reviewForm.skillId}
                  onChange={(e) => setReviewForm((f) => ({ ...f, skillId: e.target.value }))}
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0B1620] px-3 text-sm"
                >
                  {skills.map((sk) => (
                    <option key={sk.id} value={sk.id}>
                      {skillTitle(sk, isNe)}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-bold">{isNe ? 'स्थिति' : 'Progress Status'}</span>
                <select
                  value={reviewForm.status}
                  onChange={(e) => setReviewForm((f) => ({ ...f, status: e.target.value }))}
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0B1620] px-3 text-sm"
                >
                  <option value="not_checked">{isNe ? 'जाँच नभएको' : 'Not checked'}</option>
                  <option value="practising">{isNe ? 'अभ्यास गर्दै' : 'Practising'}</option>
                  <option value="demonstrated">{isNe ? 'प्रदर्शन गरिएको' : 'Demonstrated'}</option>
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-bold">{isNe ? 'सबल पक्ष' : 'Strength Observed'}</span>
                <input
                  type="text"
                  required
                  value={reviewForm.strengthEn}
                  onChange={(e) => setReviewForm((f) => ({ ...f, strengthEn: e.target.value }))}
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0B1620] px-3 text-sm"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-bold">{isNe ? 'कक्षा प्रमाण' : 'Evidence Observed'}</span>
                <textarea
                  rows={2}
                  required
                  value={reviewForm.evidenceEn}
                  onChange={(e) => setReviewForm((f) => ({ ...f, evidenceEn: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0B1620] p-3 text-sm"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-bold">{isNe ? 'अर्को के अभ्यास गर्ने' : 'What to Try Next'}</span>
                <textarea
                  rows={2}
                  required
                  value={reviewForm.nextStepEn}
                  onChange={(e) => setReviewForm((f) => ({ ...f, nextStepEn: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0B1620] p-3 text-sm"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-bold">{isNe ? 'अर्को जाँच मिति' : 'Next Check Date'}</span>
                <input
                  type="date"
                  value={reviewForm.nextCheckDate}
                  onChange={(e) => setReviewForm((f) => ({ ...f, nextCheckDate: e.target.value }))}
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0B1620] px-3 text-sm"
                />
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddReview(false)}
                className="min-h-[42px] px-4 rounded-xl border border-slate-300 dark:border-slate-600 text-sm font-bold cursor-pointer"
              >
                {isNe ? 'रद्द गर्नुहोस्' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={savingReview}
                className="min-h-[42px] px-5 rounded-xl bg-[#006E64] text-white text-sm font-bold cursor-pointer"
              >
                {savingReview ? (isNe ? 'सुरक्षित हुँदैछ...' : 'Saving...') : isNe ? 'समीक्षा सुरक्षित गर्नुहोस्' : 'Save Review'}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
