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
  Milestone,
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
  if (status === 'practising' || status === 'practicing') return isNe ? 'अभ्यास गर्दै' : 'Practising';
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
  // 6 separate tabs: overview | results | skills | journey | reviews | history
  const [profileTab, setProfileTab] = useState('overview');
  const [yearFilter, setYearFilter] = useState('all');
  const [expandedRevisions, setExpandedRevisions] = useState({});

  // Authorized QR scan / lookup
  const [showQrScanner, setShowQrScanner] = useState(false);
  const [qrInput, setQrInput] = useState('');
  const [qrLookupMsg, setQrLookupMsg] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [showQrCard, setShowQrCard] = useState(false);

  // Focused Add Teacher Review modal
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
    return q
      ? roster.filter(
          (r) =>
            String(r.fullName || '').toLowerCase().includes(q) ||
            String(r.learnerRef || '').toLowerCase().includes(q) ||
            String(r.localAlias || '').toLowerCase().includes(q)
        )
      : roster;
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

  // Honest Academic Journey timeline derived from stored enrolment, term years, and reviews
  const journeySteps = useMemo(() => {
    if (!selectedStudent) return [];
    const steps = [];
    const admissionDate = selectedStudent.enrolledAt || selectedStudent.createdAt;
    steps.push({
      key: 'admission',
      badge: isNe ? 'पहिलो विद्यालय भर्ना' : 'School Admission',
      title: workspace?.school?.name || 'Enrolled School',
      meta: `${selectedStudent.className || workspace?.class?.name || ''}${admissionDate ? ` · ${String(admissionDate).slice(0, 10)}` : ''}`,
      detail: isNe
        ? `स्थायी सन्दर्भ ${selectedStudent.learnerRef} अन्तर्गत दर्ता।`
        : `Persistent learner reference ${selectedStudent.learnerRef} assigned.`,
    });

    const years = Array.from(new Set(studentResults.map((r) => String(r.academicYear)))).sort();
    for (const yr of years) {
      const yearSubjects = studentResults.filter((r) => String(r.academicYear) === yr);
      const verifiedCount = yearSubjects.filter((r) => r.verificationStatus === 'verified').length;
      steps.push({
        key: `year-${yr}`,
        badge: isNe ? `शैक्षिक वर्ष ${yr}` : `Academic Year ${yr}`,
        title: `${selectedStudent.className || 'Class'} · ${yearSubjects.map((s) => s.termName).filter((v, i, a) => a.indexOf(v) === i).join(', ')}`,
        meta: `${verifiedCount} ${isNe ? 'प्रमाणित विषय नतिजा' : 'verified subject record(s)'}`,
        detail: yearSubjects
          .map((s) => `${s.subjectName}: ${s.marksObtained}/${s.maxMarks}`)
          .join(' · '),
      });
    }

    if (latestReview) {
      steps.push({
        key: 'current-review',
        badge: isNe ? 'हालको सिकाइ अवस्था' : 'Current Learning Status',
        title: `${skillTitle(skillById.get(latestReview.skillId), isNe) || latestReview.skillId} — ${formatStatusLabel(latestReview.status, isNe)}`,
        meta: `${workspace?.school?.name || ''} · ${String(latestReview.updatedAt || '').slice(0, 10)}`,
        detail: (isNe ? latestReview.nextStepNe : latestReview.nextStepEn) || latestReview.nextStepEn || '',
      });
    }

    return steps;
  }, [selectedStudent, workspace, studentResults, latestReview, skillById, isNe]);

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
        color: { dark: '#161736', light: '#FFFFFF' },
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
      ? 'अफलाइन सुरक्षित'
      : 'Saved offline'
    : (offline?.pendingCount || 0) > 0
      ? isNe
        ? 'सिङ्क बाँकी'
        : 'Waiting to sync'
      : isNe
        ? 'सिङ्क भयो'
        : 'Verified & Synced';

  // ==================== DIRECTORY VIEW ====================
  if (!selectedStudent) {
    return (
      <div className="space-y-5 max-w-5xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-[#161736] dark:text-white flex items-center gap-2">
              <Award className="w-6 h-6 text-[#6941D9] dark:text-[#8B5CF6]" aria-hidden="true" />
              <span>{isNe ? 'शिक्षा ई-पासपोर्ट' : 'Shiksha E-Passport'}</span>
            </h1>
            <p className="text-xs sm:text-sm text-[#59627A] dark:text-[#B8C1E0]">
              {isNe
                ? 'तपाईंको तोकिएका कक्षाका विद्यार्थीहरूको सीप प्रमाण, शैक्षिक यात्रा र अर्को कदम।'
                : 'Independent learner portfolios with teacher-reviewed skills, academic results, and learning progression.'}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowQrScanner((v) => !v)}
            className="min-h-[44px] px-4 rounded-xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] text-xs sm:text-sm font-bold inline-flex items-center gap-2 self-start cursor-pointer hover:border-[#6941D9]"
          >
            <QrCode className="w-4 h-4 text-[#6941D9] dark:text-[#22D3EE]" aria-hidden="true" />
            {isNe ? 'विद्यार्थी ID स्क्यान' : 'Scan Student ID'}
          </button>
        </div>

        {showQrScanner ? (
          <form
            onSubmit={handleAuthorizedQrResolve}
            className="rounded-2xl border border-[#6941D9]/40 bg-white dark:bg-[#111638] p-4 space-y-3"
          >
            <div className="text-xs font-bold text-[#161736] dark:text-white">
              {isNe
                ? 'अधिकृत विद्यार्थी परिचयपत्र QR कोड प्रविष्ट गर्नुहोस् (तोकिएको कक्षामा सीमित)'
                : 'Enter an authorized student ID QR reference (scoped strictly to your assigned classes)'}
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={qrInput}
                onChange={(e) => setQrInput(e.target.value)}
                placeholder={demoMode ? 'e.g. SKN-QR-DEMO-ASHA-2026A' : 'SKN-QR-...'}
                className="flex-1 min-w-[200px] min-h-[42px] rounded-xl border border-[#E2E6F8] dark:border-[#252E63] bg-[#F7F8FF] dark:bg-[#0D1235] px-3 text-sm font-mono"
              />
              <button
                type="submit"
                className="min-h-[42px] px-4 rounded-xl bg-gradient-to-r from-[#9333EA] to-[#2563EB] text-white text-xs sm:text-sm font-bold cursor-pointer"
              >
                {isNe ? 'प्रोफाइल खोल्नुहोस्' : 'Open Profile'}
              </button>
            </div>
            {qrLookupMsg ? (
              <p className="text-xs font-semibold text-amber-800 dark:text-[#FBBF24]">{qrLookupMsg}</p>
            ) : null}
          </form>
        ) : null}

        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#59627A] dark:text-[#B8C1E0] absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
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
                  : 'Search student name or learner reference (e.g. SKN-LRN-0007)'
              }
              aria-label={isNe ? 'विद्यार्थी खोज्नुहोस्' : 'Search students'}
              className="w-full min-h-[44px] pl-10 pr-3 rounded-xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] text-sm"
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
              className="min-h-[44px] rounded-xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] px-3 text-sm font-semibold"
            >
              {classes.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {cls.name}
                </option>
              ))}
            </select>
          ) : null}
        </div>

        {recentProfiles.length > 0 && !searchQuery ? (
          <section className="space-y-2">
            <h2 className="text-xs font-extrabold uppercase tracking-wide text-[#59627A] dark:text-[#B8C1E0]">
              {isNe ? 'हालैका प्रोफाइलहरू' : 'Recent Student Profiles'}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {recentProfiles.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setSelectedLearnerId(st.learnerId)}
                  className="text-left rounded-2xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] hover:border-[#6941D9] p-3.5 space-y-1 cursor-pointer transition-colors"
                >
                  <div className="font-bold text-sm text-[#161736] dark:text-white truncate">
                    {st.fullName}
                  </div>
                  <div className="text-xs text-[#59627A] dark:text-[#B8C1E0] font-mono">
                    {st.learnerRef} · {st.localAlias}
                  </div>
                </button>
              ))}
            </div>
          </section>
        ) : null}

        <section className="rounded-2xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] overflow-hidden">
          <div className="px-4 py-3 border-b border-[#E2E6F8] dark:border-[#252E63] flex items-center justify-between text-xs font-bold text-[#59627A] dark:text-[#B8C1E0]">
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

          <div className="divide-y divide-[#E2E6F8] dark:divide-[#252E63]">
            {pagedRoster.map((st) => {
              const rev = skillReviews.find((r) => r.learnerId === st.learnerId);
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setSelectedLearnerId(st.learnerId)}
                  className="w-full text-left px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-[#F7F8FF] dark:hover:bg-[#18204D]/50 cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#9333EA] to-[#2563EB] text-white font-bold text-sm flex items-center justify-center shrink-0">
                      {String(st.fullName || 'S').slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-sm text-[#161736] dark:text-white truncate">
                        {st.fullName}
                      </div>
                      <div className="text-xs text-[#59627A] dark:text-[#B8C1E0] font-mono">
                        {st.learnerRef} · {st.localAlias}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {rev ? (
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#6941D9]/10 dark:bg-[#8B5CF6]/20 text-[#6941D9] dark:text-[#C4B5FD]">
                        {formatStatusLabel(rev.status, isNe)}
                      </span>
                    ) : null}
                    <span className="text-xs font-bold text-[#6941D9] dark:text-[#22D3EE]">
                      {isNe ? 'खोल्नुहोस् →' : 'Open →'}
                    </span>
                  </div>
                </button>
              );
            })}
            {pagedRoster.length === 0 ? (
              <div className="p-6 text-center text-sm text-[#59627A] dark:text-[#B8C1E0]">
                {isNe ? 'कुनै विद्यार्थी भेटिएन।' : 'No matching learners found.'}
              </div>
            ) : null}
          </div>
        </section>
      </div>
    );
  }

  // ==================== FULL-WIDTH STUDENT PROFILE (6 TABS) ====================
  return (
    <div className="space-y-5 max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            setSelectedLearnerId('');
            setShowQrCard(false);
            setSaveNotice('');
          }}
          className="min-h-[40px] px-3 rounded-xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          {isNe ? 'विद्यार्थी सूचीमा फर्कनुहोस्' : 'Back to Students'}
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-[#34D399] border border-emerald-200 dark:border-emerald-800">
            {syncStatusLabel}
          </span>
          <Link
            href={`/print/passport/${encodeURIComponent(selectedStudent.learnerId)}/`}
            className="min-h-[40px] px-3.5 rounded-xl bg-[#0D1235] dark:bg-[#18204D] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 no-underline"
          >
            <Printer className="w-4 h-4" aria-hidden="true" />
            {isNe ? 'PDF प्रिन्ट' : 'Print PDF'}
          </Link>
          <button
            type="button"
            onClick={handleOpenAddReview}
            className="min-h-[40px] px-4 rounded-xl bg-gradient-to-r from-[#9333EA] via-[#4F46E5] to-[#2563EB] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            {isNe ? 'समीक्षा थप्नुहोस्' : 'Add Teacher Review'}
          </button>
        </div>
      </div>

      {saveNotice ? (
        <div
          role="status"
          className="rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs sm:text-sm font-semibold text-emerald-950 dark:text-[#34D399] flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
          {saveNotice}
        </div>
      ) : null}

      {/* Digital Education Identity Header */}
      <section className="rounded-2xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#9333EA] via-[#4F46E5] to-[#2563EB] text-white font-extrabold text-xl flex items-center justify-center shrink-0 shadow-sm">
              {String(selectedStudent.fullName || 'S').slice(0, 2).toUpperCase()}
            </div>
            <div className="space-y-1">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#6941D9] dark:text-[#22D3EE]">
                {isNe ? 'प्रस्तावित शिक्षा ई-पासपोर्ट' : 'Proposed Shiksha E-Passport'}
              </div>
              <h1 className="text-xl sm:text-2xl font-extrabold text-[#161736] dark:text-white m-0">
                {selectedStudent.fullName}
              </h1>
              <div className="text-xs sm:text-sm text-[#59627A] dark:text-[#B8C1E0] flex flex-wrap gap-x-3 gap-y-1">
                <span>{workspace?.class?.name}</span>
                <span>•</span>
                <span>{workspace?.school?.name}</span>
                <span>•</span>
                <span className="font-mono font-bold text-[#161736] dark:text-white">
                  {selectedStudent.learnerRef}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowQrCard((v) => !v)}
            className="min-h-[42px] px-3.5 rounded-xl border border-[#E2E6F8] dark:border-[#252E63] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer self-start sm:self-center"
          >
            <QrCode className="w-4 h-4 text-[#6941D9] dark:text-[#22D3EE]" aria-hidden="true" />
            {showQrCard ? (isNe ? 'QR लुकाउनुहोस्' : 'Hide QR Identity') : isNe ? 'QR कार्ड हेर्नुहोस्' : 'QR Identity Card'}
          </button>
        </div>

        {showQrCard ? (
          <div className="mt-4 pt-4 border-t border-[#E2E6F8] dark:border-[#252E63] flex flex-wrap items-center gap-4">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`Opaque QR for ${selectedStudent.learnerRef}`}
                className="w-24 h-24 rounded-xl border border-[#E2E6F8] bg-white p-1"
              />
            ) : null}
            <div className="text-xs text-[#59627A] dark:text-[#B8C1E0] max-w-md space-y-1">
              <div className="font-bold text-[#161736] dark:text-white">
                {isNe ? 'गोप्य परिचयपत्र QR (कुनै व्यक्तिगत विवरण नभएको)' : 'Private Opaque Identity QR'}
              </div>
              <p className="m-0">
                {isNe
                  ? 'यो QR कोडमा विद्यार्थीको कुनै व्यक्तिगत विवरण हुँदैन। बाहिरी व्यक्तिले स्क्यान गर्दा सुरक्षित हराएको-कार्ड पृष्ठ मात्र खुल्छ।'
                  : 'Contains only a revocable reference with zero child PII. Public scans open a safe lost-card verification notice.'}
              </p>
            </div>
          </div>
        ) : null}
      </section>

      {/* 6 Separate Tabs */}
      <div
        role="tablist"
        aria-label={isNe ? 'ई-पासपोर्ट खण्डहरू' : 'E-Passport sections'}
        className="flex flex-wrap gap-2 border-b border-[#E2E6F8] dark:border-[#252E63] pb-3"
      >
        {[
          { id: 'overview', en: 'Overview', ne: 'सारांश' },
          { id: 'results', en: 'Academic Results', ne: 'शैक्षिक नतिजा' },
          { id: 'skills', en: 'Skills & Learning Progress', ne: 'सीप र प्रगति' },
          { id: 'journey', en: 'Academic Journey', ne: 'शैक्षिक यात्रा' },
          { id: 'reviews', en: 'Teacher Reviews', ne: 'शिक्षक समीक्षा' },
          { id: 'history', en: 'History', ne: 'इतिहास' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={profileTab === t.id}
            onClick={() => setProfileTab(t.id)}
            className={`min-h-[40px] px-3.5 rounded-xl text-xs sm:text-sm font-bold border cursor-pointer transition-all ${
              profileTab === t.id
                ? 'bg-gradient-to-r from-[#9333EA] via-[#4F46E5] to-[#2563EB] text-white border-transparent shadow-xs'
                : 'bg-white dark:bg-[#111638] border-[#E2E6F8] dark:border-[#252E63] text-[#59627A] dark:text-[#B8C1E0]'
            }`}
          >
            {isNe ? t.ne : t.en}
          </button>
        ))}
      </div>

      {/* TAB 1: OVERVIEW */}
      {profileTab === 'overview' ? (
        <div className="space-y-4">
          <section className="rounded-2xl border border-[#6941D9]/30 dark:border-[#8B5CF6]/40 bg-white dark:bg-[#111638] p-5 space-y-2">
            <div className="text-xs font-extrabold uppercase tracking-wider text-[#6941D9] dark:text-[#22D3EE]">
              {isNe ? 'अर्को सिकाइ गतिविधि' : 'Recommended Next Learning Activity'}
            </div>
            <p className="text-base font-bold text-[#161736] dark:text-white m-0">
              {latestReview
                ? (isNe ? latestReview.nextStepNe : latestReview.nextStepEn) || latestReview.nextStepEn
                : isNe
                  ? 'अझै शिक्षक समीक्षा सुरक्षित गरिएको छैन। माथिको "समीक्षा थप्नुहोस्" थिच्नुहोस्।'
                  : 'No dated teacher recommendation recorded yet. Use Add Teacher Review above.'}
            </p>
            {latestReview?.nextCheckDate ? (
              <div className="text-xs font-semibold text-[#59627A] dark:text-[#B8C1E0]">
                {isNe ? 'अर्को जाँच मिति:' : 'Follow-up date:'} {latestReview.nextCheckDate} ·{' '}
                {isNe ? `संस्करण ${latestReview.revision || 1}` : `Revision ${latestReview.revision || 1}`}
              </div>
            ) : null}
          </section>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <section className="rounded-2xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] p-5 space-y-2">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#059669] dark:text-[#34D399]">
                {isNe ? 'प्रदर्शित सबल पक्ष' : 'Demonstrated Strengths'}
              </h2>
              <p className="text-sm text-[#161736] dark:text-[#B8C1E0] m-0">
                {latestReview
                  ? (isNe ? latestReview.strengthNe : latestReview.strengthEn) || latestReview.strengthEn
                  : isNe
                    ? 'समीक्षा थपिएपछि यहाँ देखिनेछ।'
                    : 'Strengths appear after a teacher saves a review.'}
              </p>
            </section>

            <section className="rounded-2xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] p-5 space-y-2">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#D97706] dark:text-[#FBBF24]">
                {isNe ? 'अभ्यास आवश्यक सीप' : 'Skills Requiring Practice'}
              </h2>
              <ul className="space-y-1 text-sm text-[#161736] dark:text-[#B8C1E0] m-0 p-0 list-none">
                {studentReviews.filter((r) => r.status === 'practising').length > 0 ? (
                  studentReviews
                    .filter((r) => r.status === 'practising')
                    .map((r) => (
                      <li key={r.id}>
                        • {skillTitle(skillById.get(r.skillId), isNe) || r.skillId}
                      </li>
                    ))
                ) : (
                  <li>{isNe ? 'अभ्यास सूचीमा हाल कुनै सीप छैन।' : 'No skills currently marked for extra practice.'}</li>
                )}
              </ul>
            </section>
          </div>
        </div>
      ) : null}

      {/* TAB 2: ACADEMIC RESULTS */}
      {profileTab === 'results' ? (
        <section className="rounded-2xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-extrabold text-[#161736] dark:text-white m-0">
              {isNe ? 'विद्यालयका त्रैमासिक/वार्षिक नतिजा' : 'School-Issued Academic Results'}
            </h2>
            {availableYears.length > 0 ? (
              <select
                aria-label={isNe ? 'शैक्षिक वर्ष' : 'Filter by academic year'}
                value={yearFilter}
                onChange={(e) => setYearFilter(e.target.value)}
                className="min-h-[38px] rounded-xl border border-[#E2E6F8] dark:border-[#252E63] bg-[#F7F8FF] dark:bg-[#0D1235] px-3 text-xs font-bold"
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
                <tr className="border-b border-[#E2E6F8] dark:border-[#252E63] text-[#59627A] dark:text-[#B8C1E0]">
                  <th className="py-2 pr-3">{isNe ? 'वर्ष' : 'Year'}</th>
                  <th className="py-2 pr-3">{isNe ? 'परीक्षा' : 'Term'}</th>
                  <th className="py-2 pr-3">{isNe ? 'विषय' : 'Subject'}</th>
                  <th className="py-2 pr-3">{isNe ? 'अङ्क' : 'Marks'}</th>
                  <th className="py-2">{isNe ? 'स्रोत' : 'Source'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E6F8] dark:divide-[#252E63]">
                {filteredResults.map((tr) => (
                  <tr key={tr.id}>
                    <td className="py-2.5 pr-3 font-semibold">{tr.academicYear}</td>
                    <td className="py-2.5 pr-3">{tr.termName}</td>
                    <td className="py-2.5 pr-3 font-bold">{tr.subjectName}</td>
                    <td className="py-2.5 pr-3 font-extrabold">
                      {tr.marksObtained} / {tr.maxMarks}
                    </td>
                    <td className="py-2.5">
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#F7F8FF] dark:bg-[#18204D]">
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
                    <td colSpan={5} className="py-5 text-center text-[#59627A] dark:text-[#B8C1E0]">
                      {isNe ? 'कुनै नतिजा छैन।' : 'No academic results recorded for this filter.'}
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {/* TAB 3: SKILLS & LEARNING PROGRESS */}
      {profileTab === 'skills' ? (
        <div className="space-y-4">
          <section className="rounded-2xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] p-5 space-y-3">
            <h2 className="text-sm font-extrabold uppercase tracking-wide text-[#59627A] dark:text-[#B8C1E0]">
              {isNe ? 'विषयगत प्रगति (प्रमाणित नतिजा)' : 'Subject Performance (Verified Stored Results)'}
            </h2>
            {subjectProgress.length === 0 ? (
              <p className="text-sm text-[#59627A] dark:text-[#B8C1E0] m-0">
                {isNe ? 'प्रमाणित विषयगत नतिजा उपलब्ध छैन।' : 'No verified subject performance data recorded yet.'}
              </p>
            ) : (
              <div className="space-y-3">
                {subjectProgress.map((sp) => (
                  <div key={sp.subject} className="space-y-1">
                    <div className="flex items-center justify-between text-sm font-bold">
                      <span>
                        {sp.subject}{' '}
                        <span className="text-xs font-normal text-[#59627A] dark:text-[#B8C1E0]">
                          ({sp.termName})
                        </span>
                      </span>
                      <span>
                        {sp.marks}/{sp.max} ({sp.pct}%)
                      </span>
                    </div>
                    <div className="h-3 rounded-full bg-[#EEF0FF] dark:bg-[#18204D] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#9333EA] via-[#4F46E5] to-[#2563EB]"
                        style={{ width: `${Math.min(100, sp.pct)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] p-5 space-y-3">
            <h2 className="text-sm font-extrabold uppercase tracking-wide text-[#59627A] dark:text-[#B8C1E0]">
              {isNe ? 'पहिले र हालको सीप प्रगति तुलना' : 'Skill Progression & Recommendations'}
            </h2>
            {studentReviews.length === 0 ? (
              <p className="text-sm text-[#59627A] dark:text-[#B8C1E0] m-0">
                {isNe ? 'अझै सीप समीक्षा छैन।' : 'No skill evaluations recorded yet.'}
              </p>
            ) : (
              <div className="space-y-2.5">
                {studentReviews.map((rev) => {
                  const sk = skillById.get(rev.skillId);
                  const revs = Array.isArray(rev.revisionsJson) ? rev.revisionsJson : [];
                  const prevRev = revs[revs.length - 1] || null;
                  return (
                    <div key={rev.id} className="rounded-xl border border-[#E2E6F8] dark:border-[#252E63] bg-[#F7F8FF] dark:bg-[#0D1235] p-3.5 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-sm">{skillTitle(sk, isNe) || rev.skillId}</span>
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#6941D9]/12 dark:bg-[#8B5CF6]/20 text-[#6941D9] dark:text-[#C4B5FD]">
                          {prevRev ? `${formatStatusLabel(prevRev.status, isNe)} → ` : ''}
                          {formatStatusLabel(rev.status, isNe)}
                        </span>
                      </div>
                      <p className="text-xs text-[#59627A] dark:text-[#B8C1E0] m-0">
                        <strong>{isNe ? 'अर्को अभ्यास:' : 'Next activity:'}</strong>{' '}
                        {(isNe ? rev.nextStepNe : rev.nextStepEn) || rev.nextStepEn}
                        {rev.nextCheckDate ? ` (${rev.nextCheckDate})` : ''}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      ) : null}

      {/* TAB 4: ACADEMIC JOURNEY (Visual Vertical Timeline) */}
      {profileTab === 'journey' ? (
        <section className="rounded-2xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-[#161736] dark:text-white flex items-center gap-2 m-0">
                <Milestone className="w-5 h-5 text-[#6941D9] dark:text-[#22D3EE]" aria-hidden="true" />
                <span>{isNe ? 'विद्यार्थीको शैक्षिक यात्रा' : 'Academic Journey Timeline'}</span>
              </h2>
              <p className="text-xs text-[#59627A] dark:text-[#B8C1E0] m-0 mt-0.5">
                {isNe
                  ? 'प्रथम भर्ना, शैक्षिक वर्ष र प्रमाणित सिकाइ माइलस्टोनहरूको वास्तविक अभिलेख।'
                  : 'Verified record of admission, academic years, grade progression, and current school.'}
              </p>
            </div>
          </div>

          <ol className="relative border-l-2 border-[#6941D9]/40 dark:border-[#8B5CF6]/50 ml-3 pl-6 space-y-6 list-none">
            {journeySteps.map((step, idx) => (
              <li key={step.key} className="relative">
                <span
                  aria-hidden="true"
                  className={`absolute -left-[33px] top-1 w-4 h-4 rounded-full border-2 border-white dark:border-[#111638] ${
                    idx === journeySteps.length - 1
                      ? 'bg-gradient-to-r from-[#9333EA] to-[#2563EB]'
                      : 'bg-[#6941D9] dark:bg-[#22D3EE]'
                  }`}
                />
                <div className="rounded-xl border border-[#E2E6F8] dark:border-[#252E63] bg-[#F7F8FF] dark:bg-[#0D1235] p-4 space-y-1">
                  <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#6941D9]/12 dark:bg-[#8B5CF6]/20 text-[#6941D9] dark:text-[#C4B5FD]">
                    {step.badge}
                  </span>
                  <div className="font-extrabold text-sm text-[#161736] dark:text-white pt-1">
                    {step.title}
                  </div>
                  <div className="text-xs font-semibold text-[#59627A] dark:text-[#B8C1E0]">
                    {step.meta}
                  </div>
                  {step.detail ? (
                    <p className="text-xs text-[#59627A] dark:text-[#B8C1E0] m-0 pt-1">
                      {step.detail}
                    </p>
                  ) : null}
                </div>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {/* TAB 5: TEACHER REVIEWS */}
      {profileTab === 'reviews' ? (
        <section className="space-y-3">
          <div className="rounded-xl border border-[#6941D9]/25 bg-[#6941D9]/6 dark:bg-[#8B5CF6]/12 px-4 py-2.5 text-xs font-semibold flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#6941D9] dark:text-[#22D3EE] shrink-0" aria-hidden="true" />
            {isNe
              ? 'शिक्षक-अनुमोदित सीप समीक्षा विद्यालयको आधिकारिक परीक्षा अङ्कभन्दा अलग राखिन्छन्।'
              : 'Teacher-approved skill reviews are kept strictly separate from official school term marks.'}
          </div>

          {studentReviews.length === 0 ? (
            <div className="rounded-2xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] p-6 text-sm text-[#59627A] dark:text-[#B8C1E0]">
              {isNe ? 'अझै शिक्षक समीक्षा छैन।' : 'No teacher reviews recorded yet.'}
            </div>
          ) : (
            studentReviews.map((rev) => {
              const sk = skillById.get(rev.skillId);
              const revisions = Array.isArray(rev.revisionsJson) ? rev.revisionsJson : [];
              const expanded = Boolean(expandedRevisions[rev.id]);
              return (
                <div
                  key={rev.id}
                  className="rounded-2xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] p-5 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-extrabold text-base text-[#161736] dark:text-white">
                      {skillTitle(sk, isNe) || rev.skillId}
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#6941D9]/12 dark:bg-[#8B5CF6]/20 text-[#6941D9] dark:text-[#C4B5FD]">
                      {formatStatusLabel(rev.status, isNe)} · Rev {rev.revision || 1}
                    </span>
                  </div>
                  <p className="text-sm text-[#161736] dark:text-[#B8C1E0] m-0">
                    <strong>{isNe ? 'प्रमाण:' : 'Evidence:'}</strong>{' '}
                    {(isNe ? rev.evidenceNe : rev.evidenceEn) || rev.evidenceEn}
                  </p>
                  <p className="text-sm text-[#161736] dark:text-[#B8C1E0] m-0">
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
                        className="text-xs font-bold text-[#6941D9] dark:text-[#22D3EE] inline-flex items-center gap-1 cursor-pointer"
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
                        <ul className="mt-2 space-y-1 text-xs text-[#59627A] dark:text-[#B8C1E0] border-l-2 border-[#E2E6F8] dark:border-[#252E63] pl-3">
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

      {/* TAB 6: HISTORY */}
      {profileTab === 'history' ? (
        <section className="space-y-4">
          <div className="rounded-2xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] p-5 space-y-3">
            <h2 className="text-base font-extrabold text-[#161736] dark:text-white flex items-center gap-2 m-0">
              <History className="w-4 h-4 text-[#6941D9] dark:text-[#22D3EE]" aria-hidden="true" />
              <span>{isNe ? 'गतिविधि र समीक्षा इतिहास' : 'Review & Result Log'}</span>
            </h2>
            <ul className="space-y-2.5 text-sm list-none p-0 m-0">
              {studentReviews.map((rev) => (
                <li key={rev.id} className="border-l-2 border-[#6941D9] dark:border-[#8B5CF6] pl-3 py-0.5">
                  <div className="font-bold">
                    {skillTitle(skillById.get(rev.skillId), isNe)} — {formatStatusLabel(rev.status, isNe)}
                  </div>
                  <div className="text-xs text-[#59627A] dark:text-[#B8C1E0]">
                    {String(rev.updatedAt || '').slice(0, 10)} · {rev.verifiedByName || 'Teacher'} · Rev {rev.revision || 1}
                  </div>
                </li>
              ))}
              {studentResults.map((tr) => (
                <li key={tr.id} className="border-l-2 border-[#E2E6F8] dark:border-[#252E63] pl-3 py-0.5">
                  <div className="font-bold">
                    {tr.termName} ({tr.academicYear}) — {tr.subjectName}: {tr.marksObtained}/{tr.maxMarks}
                  </div>
                  <div className="text-xs text-[#59627A] dark:text-[#B8C1E0]">School Term Result</div>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-2xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] p-5 space-y-2">
            <h2 className="text-sm font-extrabold uppercase tracking-wide text-[#59627A] dark:text-[#B8C1E0]">
              {isNe ? 'विद्यार्थी सच्याउने अनुरोधहरू' : 'Student Correction Requests'}
            </h2>
            {studentCorrections.length === 0 ? (
              <p className="text-xs text-[#59627A] dark:text-[#B8C1E0] m-0">
                {isNe ? 'कुनै सच्याउने अनुरोध छैन।' : 'No correction requests for this learner.'}
              </p>
            ) : (
              <ul className="space-y-2 text-xs list-none p-0 m-0">
                {studentCorrections.map((c) => (
                  <li key={c.id} className="rounded-lg bg-[#F7F8FF] dark:bg-[#0D1235] p-3">
                    <span className="font-bold uppercase">{c.status}:</span> {c.description}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      ) : null}

      {/* Focused Add Teacher Review Modal */}
      {showAddReview ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={isNe ? 'शिक्षक समीक्षा थप्नुहोस्' : 'Add Teacher Review'}
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleSaveReview}
            className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#111638] border border-[#E2E6F8] dark:border-[#252E63] p-5 sm:p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-extrabold text-[#161736] dark:text-white m-0">
                {isNe ? 'समीक्षा थप्नुहोस् — ' : 'Add Teacher Review — '}
                {selectedStudent.fullName}
              </h2>
              <button
                type="button"
                onClick={() => setShowAddReview(false)}
                aria-label={isNe ? 'बन्द गर्नुहोस्' : 'Close'}
                className="p-2 rounded-lg hover:bg-[#F7F8FF] dark:hover:bg-[#18204D] cursor-pointer"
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
                  className="w-full min-h-[42px] rounded-xl border border-[#E2E6F8] dark:border-[#252E63] bg-[#F7F8FF] dark:bg-[#0D1235] px-3 text-sm"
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
                  className="w-full min-h-[42px] rounded-xl border border-[#E2E6F8] dark:border-[#252E63] bg-[#F7F8FF] dark:bg-[#0D1235] px-3 text-sm"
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
                  className="w-full min-h-[42px] rounded-xl border border-[#E2E6F8] dark:border-[#252E63] bg-[#F7F8FF] dark:bg-[#0D1235] px-3 text-sm"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-bold">{isNe ? 'कक्षा प्रमाण' : 'Evidence Observed'}</span>
                <textarea
                  rows={2}
                  required
                  value={reviewForm.evidenceEn}
                  onChange={(e) => setReviewForm((f) => ({ ...f, evidenceEn: e.target.value }))}
                  className="w-full rounded-xl border border-[#E2E6F8] dark:border-[#252E63] bg-[#F7F8FF] dark:bg-[#0D1235] p-3 text-sm"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-bold">{isNe ? 'अर्को के अभ्यास गर्ने' : 'Next Learning Activity'}</span>
                <textarea
                  rows={2}
                  required
                  value={reviewForm.nextStepEn}
                  onChange={(e) => setReviewForm((f) => ({ ...f, nextStepEn: e.target.value }))}
                  className="w-full rounded-xl border border-[#E2E6F8] dark:border-[#252E63] bg-[#F7F8FF] dark:bg-[#0D1235] p-3 text-sm"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-bold">{isNe ? 'अर्को जाँच मिति' : 'Follow-up Date'}</span>
                <input
                  type="date"
                  value={reviewForm.nextCheckDate}
                  onChange={(e) => setReviewForm((f) => ({ ...f, nextCheckDate: e.target.value }))}
                  className="w-full min-h-[42px] rounded-xl border border-[#E2E6F8] dark:border-[#252E63] bg-[#F7F8FF] dark:bg-[#0D1235] px-3 text-sm"
                />
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddReview(false)}
                className="min-h-[42px] px-4 rounded-xl border border-[#E2E6F8] dark:border-[#252E63] text-sm font-bold cursor-pointer"
              >
                {isNe ? 'रद्द गर्नुहोस्' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={savingReview}
                className="min-h-[42px] px-5 rounded-xl bg-gradient-to-r from-[#9333EA] via-[#4F46E5] to-[#2563EB] text-white text-sm font-bold cursor-pointer"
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
