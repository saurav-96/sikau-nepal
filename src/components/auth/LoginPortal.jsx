'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import StatusBanner from '@/components/layout/StatusBanner';
import { useAuth, useTheme } from '@/components/providers/AppProviders';
import { useI18n } from '@/lib/i18n';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Building2,
  Clock,
  Eye,
  EyeOff,
  Globe,
  GraduationCap,
  Moon,
  Search,
  Sun,
} from 'lucide-react';

const BASE_PATH = (process.env.NEXT_PUBLIC_BASE_PATH || '').replace(/\/+$/, '');

// Minimal fictional sample accounts used ONLY when demoMode === true
const SAMPLE_ACCOUNTS = {
  student: {
    id: 'student-asha',
    role: 'student',
    labelEn: 'Sample Student — Asha Tamang',
    labelNe: 'नमुना विद्यार्थी — आशा तामाङ',
    email: 'asha.student@sikau.demo',
    password: 'DemoPass#2026',
  },
  teacher: {
    id: 'teacher-a',
    role: 'teacher',
    labelEn: 'Sample Teacher — Sita Devi Paudel',
    labelNe: 'नमुना शिक्षक — सीता देवी पौडेल',
    email: 'sita.teacher@sikau.demo',
    password: 'DemoPass#2026',
  },
  school: {
    id: 'school-a',
    role: 'school',
    labelEn: 'Sample School Admin — Janata Secondary',
    labelNe: 'नमुना विद्यालय प्रशासक — जनता माध्यमिक',
    email: 'admin.janata@sikau.demo',
    password: 'DemoPass#2026',
  },
};

function portalDestination(role) {
  if (role === 'teacher') return '/teacher';
  if (role === 'school') return '/school';
  if (role === 'student') return '/student';
  return '/';
}

export default function LoginPortal() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, refreshUser, demoMode } = useAuth();
  const { theme, toggleTheme, mounted } = useTheme();
  const { lang, toggleLang } = useI18n();
  const isNe = lang === 'ne';

  const initialTab = ['student', 'teacher', 'school'].includes(searchParams.get('tab'))
    ? searchParams.get('tab')
    : 'teacher';
  const initialMode = ['login', 'register', 'activate', 'reset'].includes(searchParams.get('mode'))
    ? searchParams.get('mode')
    : 'login';

  const [activeTab, setActiveTab] = useState(initialTab);
  const [mode, setMode] = useState(initialMode);

  // Login form state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Lookup state (shared by School claim & Teacher registration)
  const [lookupCode, setLookupCode] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupMatches, setLookupMatches] = useState([]);
  const [lookupPerformed, setLookupPerformed] = useState(false);
  const [needsDisambiguation, setNeedsDisambiguation] = useState(false);
  const [selectedSchool, setSelectedSchool] = useState(null);

  // School claim form state
  const [repName, setRepName] = useState('');
  const [repRole, setRepRole] = useState('Principal');
  const [verifiedContact, setVerifiedContact] = useState('');
  const [pendingClaimResult, setPendingClaimResult] = useState(null);

  // Teacher register form state
  const [teacherName, setTeacherName] = useState('');
  const [teacherSubjects, setTeacherSubjects] = useState('Mathematics');
  const [teacherClasses, setTeacherClasses] = useState('Grade 6-A');
  const [pendingTeacherResult, setPendingTeacherResult] = useState(null);

  // Student activation state
  const [inviteCode, setInviteCode] = useState('');
  const [studentName, setStudentName] = useState('');

  // Status & feedback
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const expiredFlag = searchParams.get('expired') === '1';
  const signedOutFlag = searchParams.get('signedout') === '1';

  useEffect(() => {
    const t = searchParams.get('tab');
    const m = searchParams.get('mode');
    if (t && ['student', 'teacher', 'school'].includes(t)) {
      setActiveTab(t);
    }
    if (m && ['login', 'register', 'activate', 'reset'].includes(m)) {
      setMode(m);
    }
  }, [searchParams]);

  const switchTab = (nextTab) => {
    setActiveTab(nextTab);
    setMode('login');
    setErrorMsg('');
    setSuccessMsg('');
    setPendingClaimResult(null);
    setPendingTeacherResult(null);
  };

  const handleSchoolLookup = async (e) => {
    e?.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    const q = lookupCode.trim();
    if (q.length < 3) {
      setErrorMsg(
        isNe
          ? 'कृपया कम्तीमा ३ अक्षरको IEMIS कोड, PAN वा विद्यालयको नाम लेख्नुहोस्।'
          : 'Please enter at least 3 characters (IEMIS code, PAN, or school name).'
      );
      return;
    }

    setLookupLoading(true);
    setLookupPerformed(false);
    setSelectedSchool(null);
    try {
      const res = await fetch(`/api/school-claims?q=${encodeURIComponent(q)}`, {
        method: 'GET',
        cache: 'no-store',
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.message || (isNe ? 'विद्यालय खोजी असफल भयो।' : 'School lookup failed.'));
        setLookupMatches([]);
        return;
      }
      const list = Array.isArray(data.matches) ? data.matches : [];
      setLookupMatches(list);
      setNeedsDisambiguation(Boolean(data.needsCampusDisambiguation || list.length > 1));
      setLookupPerformed(true);
      if (list.length === 1) {
        setSelectedSchool(list[0]);
      }
    } catch {
      setErrorMsg(isNe ? 'नेटवर्क त्रुटि। पुनः प्रयास गर्नुहोस्।' : 'Network error. Please try again.');
    } finally {
      setLookupLoading(false);
    }
  };

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setErrorMsg(isNe ? 'कृपया मान्य इमेल ठेगाना लेख्नुहोस्।' : 'Please enter a valid email address.');
      return;
    }
    if (!password) {
      setErrorMsg(isNe ? 'कृपया पासवर्ड लेख्नुहोस्।' : 'Please enter your password.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          email: cleanEmail,
          password,
          role: activeTab,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(
          data.message ||
            (isNe
              ? 'साइन इन असफल भयो। कृपया पोर्टल र विवरण जाँच गर्नुहोस्।'
              : 'Sign in failed. Please verify your portal selection and credentials.')
        );
        return;
      }

      await refreshUser();
      const target = portalDestination(data.user?.role || activeTab);
      router.push(target);
      router.refresh();
    } catch {
      setErrorMsg(isNe ? 'सर्भरसँग जडान हुन सकेन।' : 'Unable to reach the authentication server.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setErrorMsg(isNe ? 'कृपया मान्य इमेल ठेगाना लेख्नुहोस्।' : 'Please enter a valid email address.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.message || (isNe ? 'पासवर्ड रिसेट असफल भयो।' : 'Password reset request failed.'));
        return;
      }
      setSuccessMsg(
        data.message ||
          (isNe
            ? 'यदि खाता उपलब्ध छ भने पासवर्ड रिसेट लिङ्क पठाइएको छ।'
            : 'If an account exists for that email, a reset link has been sent.')
      );
    } catch {
      setErrorMsg(isNe ? 'नेटवर्क त्रुटि भयो।' : 'Network error occurred.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSchoolClaimSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    if (!selectedSchool) {
      setErrorMsg(isNe ? 'कृपया पहिले सही विद्यालय वा शाखा छान्नुहोस्।' : 'Please select your matched school or campus first.');
      return;
    }
    if (!repName.trim() || !verifiedContact.trim()) {
      setErrorMsg(
        isNe
          ? 'प्रतिनिधिको नाम र प्रमाणित सम्पर्क (इमेल वा फोन) आवश्यक छ।'
          : 'Representative name and verified contact (email or phone) are required.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/school-claims', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          directoryId: selectedSchool.directoryId || selectedSchool.id || selectedSchool.directory_id,
          submittedCode: lookupCode.trim() || selectedSchool.iemisCode || selectedSchool.iemis_code || '',
          representativeName: repName.trim(),
          representativeRole: repRole.trim() || 'Principal',
          verifiedContact: verifiedContact.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.message || (isNe ? 'विद्यालय दाबी पेश गर्न सकिएन।' : 'Could not submit school claim.'));
        return;
      }
      setPendingClaimResult({
        school: selectedSchool,
        claim: data.claim || null,
        message: data.message,
      });
    } catch {
      setErrorMsg(isNe ? 'नेटवर्क त्रुटि भयो।' : 'Network error occurred.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleTeacherRegisterSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    if (!selectedSchool) {
      setErrorMsg(isNe ? 'कृपया पहिले आफ्नो विद्यालय खोजेर छान्नुहोस्।' : 'Please look up and select your school first.');
      return;
    }
    if (!teacherName.trim() || !email.trim().includes('@') || password.length < 8) {
      setErrorMsg(
        isNe
          ? 'पूरा नाम, मान्य इमेल, र कम्तीमा ८ अक्षरको पासवर्ड आवश्यक छ।'
          : 'Full name, valid email, and a password of at least 8 characters are required.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/register-teacher', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          directoryId: selectedSchool.directoryId || selectedSchool.id || selectedSchool.directory_id || null,
          schoolId: selectedSchool.schoolId || selectedSchool.school_id || null,
          fullName: teacherName.trim(),
          email: email.trim(),
          password,
          requestedSubjects: teacherSubjects,
          requestedClasses: teacherClasses,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.message || (isNe ? 'शिक्षक दर्ता असफल भयो।' : 'Teacher registration failed.'));
        return;
      }
      setPendingTeacherResult({
        school: selectedSchool,
        email: email.trim(),
        message: data.message,
      });
    } catch {
      setErrorMsg(isNe ? 'नेटवर्क त्रुटि भयो।' : 'Network error occurred.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStudentActivateSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    if (!inviteCode.trim() || !email.trim().includes('@') || password.length < 8) {
      setErrorMsg(
        isNe
          ? 'विद्यालयको निमन्त्रणा कोड, मान्य इमेल र कम्तीमा ८ अक्षरको पासवर्ड आवश्यक छ।'
          : 'School invitation code, valid email, and a password of at least 8 characters are required.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/activate-student', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          invitationCode: inviteCode.trim(),
          email: email.trim(),
          password,
          fullName: studentName.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.message || (isNe ? 'विद्यार्थी खाता सक्रिय हुन सकेन।' : 'Could not activate student account.'));
        return;
      }
      setSuccessMsg(
        data.message ||
          (isNe
            ? 'खाता सक्रिय भयो! अब विद्यार्थी पोर्टलमा साइन इन गर्नुहोस्।'
            : 'Student account activated! You can now sign in to the Student portal.')
      );
      setMode('login');
      setInviteCode('');
    } catch {
      setErrorMsg(isNe ? 'नेटवर्क त्रुटि भयो।' : 'Network error occurred.');
    } finally {
      setSubmitting(false);
    }
  };

  const fillSampleAccount = () => {
    const acct = SAMPLE_ACCOUNTS[activeTab] || SAMPLE_ACCOUNTS.teacher;
    setMode('login');
    setEmail(acct.email);
    setPassword(acct.password);
    setErrorMsg('');
    setSuccessMsg(
      isNe
        ? `${acct.labelNe} को विवरण भरियो — अब साइन इन गर्नुहोस्।`
        : `${acct.labelEn} filled — press Sign in to continue.`
    );
  };

  const tabs = useMemo(
    () => [
      {
        id: 'student',
        icon: GraduationCap,
        en: 'Student',
        ne: 'विद्यार्थी',
        subEn: 'My passport & marks',
        subNe: 'मेरो पासपोर्ट र अङ्क',
      },
      {
        id: 'teacher',
        icon: BookOpen,
        en: 'Teacher',
        ne: 'शिक्षक',
        subEn: 'Classroom tools',
        subNe: 'कक्षाकोठा उपकरण',
      },
      {
        id: 'school',
        icon: Building2,
        en: 'School',
        ne: 'विद्यालय',
        subEn: 'School administration',
        subNe: 'विद्यालय प्रशासन',
      },
    ],
    []
  );

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-[#F4F6FD] dark:bg-[#080B27] text-[#161736] dark:text-white">
      {/* LEFT BRAND PANEL (Split Screen — theme-aware light lavender / dark cosmic) */}
      <aside
        aria-label={isNe ? 'सिकाऔँ नेपाल परिचय' : 'Sikau Nepal introduction'}
        className="lg:col-span-5 relative overflow-hidden bg-[#ECEFFE] dark:bg-[#080B27] text-[#161736] dark:text-white border-b lg:border-b-0 lg:border-r border-[#DCE1F7] dark:border-[#252E63] p-6 sm:p-10 flex flex-col justify-between gap-8"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage:
              'radial-gradient(ellipse at 15% 15%, rgba(147,51,234,0.16) 0%, transparent 48%), radial-gradient(circle at 85% 80%, rgba(37,99,235,0.14) 0%, transparent 50%)',
          }}
        />
        <div className="relative flex items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 text-[#161736] dark:text-white no-underline font-extrabold text-lg tracking-tight"
          >
            <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#9333EA] via-[#4F46E5] to-[#2563EB] flex items-center justify-center shadow-sm">
              <GraduationCap className="w-5 h-5 text-white" aria-hidden="true" />
            </span>
            <span>{isNe ? 'सिकाऔँ नेपाल' : 'Sikau Nepal'}</span>
          </Link>

          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#4B5570] dark:text-[#B8C1E0] hover:text-[#161736] dark:hover:text-white no-underline"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{isNe ? 'गृहपृष्ठ' : 'Home'}</span>
          </Link>
        </div>

        <div className="relative flex flex-col items-center text-center space-y-5 my-auto">
          <div className="relative w-48 sm:w-64 lg:w-72">
            <div
              aria-hidden="true"
              className="absolute inset-0 rounded-full bg-radial from-[#8B5CF6]/28 dark:from-[#8B5CF6]/45 via-[#3B82F6]/15 to-transparent blur-2xl"
            />
            <img
              src={`${BASE_PATH}/learner.webp`}
              alt={isNe ? 'ल्यापटप र कक्षाको कार्ड बोकेका विद्यार्थी' : 'Student holding classroom card with laptop'}
              width={420}
              height={420}
              className="relative w-full h-auto mx-auto sk-float"
            />
          </div>

          <div className="max-w-md space-y-2">
            <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#161736] dark:text-white">
              {isNe
                ? 'हरेक विद्यार्थीको आवाज। हरेक सिकारुलाई साथ।'
                : 'Every Student Heard. Every Learner Supported.'}
            </h2>
            <p className="text-xs sm:text-sm text-[#4B5570] dark:text-[#B8C1E0] leading-relaxed">
              {isNe
                ? 'एकै ठाउँबाट कक्षा बुझाइ जाँच्नुहोस्, साथी सिकाइ जोडी मिलाउनुहोस् र विद्यार्थीको सिकाइ अभिलेख सुरक्षित राख्नुहोस्।'
                : 'Hear every pupil with printed cards, coordinate peer learning, and maintain private continuous learner records.'}
            </p>
          </div>
        </div>

        <div className="relative text-xs text-[#59627A] dark:text-[#B8C1E0]/80 text-center lg:text-left">
          {isNe
            ? 'अफलाइन-प्रथम कक्षाकोठा प्रणाली · नेपाल'
            : 'Offline-ready classroom platform · Nepal'}
        </div>
      </aside>

      {/* RIGHT AUTH FORM PANEL */}
      <main id="main-content" className="lg:col-span-7 flex flex-col px-4 sm:px-8 lg:px-12 py-6 sm:py-8">
        {/* Top Utility Controls: Language & Theme */}
        <div className="flex items-center justify-end gap-2 mb-6">
          <button
            type="button"
            onClick={toggleLang}
            aria-label={isNe ? 'Switch language to English' : 'भाषा नेपालीमा बदल्नुहोस्'}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] text-xs sm:text-sm font-semibold cursor-pointer"
          >
            <Globe className="w-4 h-4 text-[#6941D9] dark:text-[#22D3EE]" aria-hidden="true" />
            <span>{isNe ? 'EN' : 'नेपाली'}</span>
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] text-xs sm:text-sm font-semibold cursor-pointer"
          >
            {mounted && theme === 'dark' ? (
              <Sun className="w-4 h-4 text-[#FBBF24]" aria-hidden="true" />
            ) : (
              <Moon className="w-4 h-4 text-[#6941D9]" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">
              {mounted && theme === 'dark' ? (isNe ? 'उज्यालो' : 'Light') : isNe ? 'अँध्यारो' : 'Dark'}
            </span>
          </button>
        </div>

        <div className="w-full max-w-xl mx-auto my-auto space-y-5">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#161736] dark:text-white tracking-tight">
              {isNe ? 'सिकाऔँ नेपालमा साइन इन' : 'Sign in to Sikau Nepal'}
            </h1>
            <p className="mt-1 text-sm text-[#59627A] dark:text-[#B8C1E0]">
              {isNe ? 'जारी राख्न आफ्नो भूमिका छान्नुहोस्।' : 'Select your role to continue.'}
            </p>
          </div>

          {expiredFlag && (
            <StatusBanner
              variant="warning"
              title={isNe ? 'सत्रको समय सकियो' : 'Session expired'}
              message={isNe ? 'कृपया पुनः साइन इन गर्नुहोस्।' : 'Your session expired. Please sign in again.'}
            />
          )}
          {signedOutFlag && (
            <StatusBanner
              variant="info"
              title={isNe ? 'तपाईं बाहिरिनुभयो' : 'Signed out'}
              message={isNe ? 'तपाईं सफलतापूर्वक साइन आउट हुनुभयो।' : 'You have signed out cleanly.'}
            />
          )}
          {user && user.status === 'approved' && (
            <StatusBanner
              variant="success"
              title={
                isNe
                  ? `पहिले नै साइन इन हुनुहुन्छ: ${user.fullName || user.email}`
                  : `Signed in as ${user.fullName || user.email}`
              }
              action={
                <Link
                  href={portalDestination(user.role)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl bg-gradient-to-r from-[#9333EA] via-[#4F46E5] to-[#2563EB] text-white text-xs sm:text-sm font-bold no-underline"
                >
                  <span>{isNe ? 'मेरो पोर्टल खोल्नुहोस्' : 'Open workspace'}</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>
              }
            />
          )}

          {/* 3 Large Selectable Role Cards */}
          <div
            role="tablist"
            aria-label={isNe ? 'पोर्टल भूमिका छान्नुहोस्' : 'Choose your role'}
            className="grid grid-cols-3 gap-2.5"
          >
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => switchTab(tab.id)}
                  className={`min-h-[76px] p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                    selected
                      ? 'bg-gradient-to-br from-[#9333EA] via-[#4F46E5] to-[#2563EB] text-white border-transparent shadow-md'
                      : 'bg-white dark:bg-[#111638] text-[#161736] dark:text-white border-[#E2E6F8] dark:border-[#252E63] hover:border-[#6941D9] dark:hover:border-[#8B5CF6]'
                  }`}
                >
                  <Icon
                    className={`w-5 h-5 mb-1.5 ${selected ? 'text-white' : 'text-[#6941D9] dark:text-[#8B5CF6]'}`}
                    aria-hidden="true"
                  />
                  <div className="font-extrabold text-sm leading-tight">
                    {isNe ? tab.ne : tab.en}
                  </div>
                  <div
                    className={`text-[11px] mt-0.5 hidden sm:block truncate ${
                      selected ? 'text-white/85' : 'text-[#59627A] dark:text-[#B8C1E0]'
                    }`}
                  >
                    {isNe ? tab.subNe : tab.subEn}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Unobtrusive sample-data notice ONLY when sample/demo mode is active */}
          {demoMode ? (
            <div className="rounded-xl border border-[#E2E6F8] dark:border-[#252E63] bg-white/80 dark:bg-[#111638] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#59627A] dark:text-[#B8C1E0]">
              <span>
                {isNe
                  ? 'नमुना डेटा सक्रिय छ — वास्तविक विद्यार्थी विवरण होइन।'
                  : 'Sample data mode — fictional records only.'}
              </span>
              <button
                type="button"
                onClick={fillSampleAccount}
                className="font-bold text-[#6941D9] dark:text-[#22D3EE] underline cursor-pointer"
              >
                {isNe ? 'नमुना खाता प्रयोग गर्नुहोस्' : 'Use sample account'}
              </button>
            </div>
          ) : null}

          {/* Main Form Card */}
          <div className="rounded-2xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] p-5 sm:p-6 shadow-xs space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E2E6F8] dark:border-[#252E63]">
              <h2 className="text-lg font-extrabold text-[#161736] dark:text-white m-0">
                {activeTab === 'student' &&
                  (mode === 'activate'
                    ? isNe
                      ? 'विद्यार्थी निमन्त्रणा सक्रियता'
                      : 'Activate student invite'
                    : mode === 'reset'
                      ? isNe
                        ? 'पासवर्ड रिसेट'
                        : 'Reset password'
                      : isNe
                        ? 'विद्यार्थी साइन इन'
                        : 'Student sign in')}
                {activeTab === 'teacher' &&
                  (mode === 'register'
                    ? isNe
                      ? 'शिक्षक खाता दर्ता'
                      : 'Request teacher access'
                    : mode === 'reset'
                      ? isNe
                        ? 'पासवर्ड रिसेट'
                        : 'Reset password'
                      : isNe
                        ? 'शिक्षक साइन इन'
                        : 'Teacher sign in')}
                {activeTab === 'school' &&
                  (mode === 'register'
                    ? isNe
                      ? 'विद्यालय दर्ता / दाबी'
                      : 'Register or claim school'
                    : mode === 'reset'
                      ? isNe
                        ? 'पासवर्ड रिसेट'
                        : 'Reset password'
                      : isNe
                        ? 'विद्यालय प्रशासक साइन इन'
                        : 'School admin sign in')}
              </h2>

              <div className="flex flex-wrap gap-2 text-xs font-bold">
                {mode !== 'login' ? (
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setErrorMsg('');
                      setSuccessMsg('');
                    }}
                    className="text-[#6941D9] dark:text-[#22D3EE] hover:underline min-h-[36px] px-2 cursor-pointer"
                  >
                    {isNe ? 'साइन इनमा फर्कनुहोस्' : 'Back to sign in'}
                  </button>
                ) : (
                  <>
                    {activeTab === 'school' && (
                      <button
                        type="button"
                        onClick={() => {
                          setMode('register');
                          setErrorMsg('');
                          setSuccessMsg('');
                        }}
                        className="text-[#6941D9] dark:text-[#22D3EE] hover:underline min-h-[36px] px-2 cursor-pointer"
                      >
                        {isNe ? 'विद्यालय दर्ता' : 'Register school'}
                      </button>
                    )}
                    {activeTab === 'teacher' && (
                      <button
                        type="button"
                        onClick={() => {
                          setMode('register');
                          setErrorMsg('');
                          setSuccessMsg('');
                        }}
                        className="text-[#6941D9] dark:text-[#22D3EE] hover:underline min-h-[36px] px-2 cursor-pointer"
                      >
                        {isNe ? 'नयाँ शिक्षक दर्ता' : 'Register as teacher'}
                      </button>
                    )}
                    {activeTab === 'student' && (
                      <button
                        type="button"
                        onClick={() => {
                          setMode('activate');
                          setErrorMsg('');
                          setSuccessMsg('');
                        }}
                        className="text-[#6941D9] dark:text-[#22D3EE] hover:underline min-h-[36px] px-2 cursor-pointer"
                      >
                        {isNe ? 'निमन्त्रणा कोड सक्रिय गर्नुहोस्' : 'Activate invite code'}
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>

            {activeTab === 'student' && mode === 'login' && (
              <p className="text-xs text-[#59627A] dark:text-[#B8C1E0] m-0">
                {isNe
                  ? 'कक्षामा सहभागी हुन अनलाइन खाता अनिवार्य छैन — कागज कार्ड पर्याप्त छ। अनलाइन पासपोर्ट हेर्न विद्यालयले दिएको इमेल र पासवर्ड प्रयोग गर्नुहोस्।'
                  : 'Students can participate in class using paper cards without an online account. Sign in with your activated account to view your private passport.'}
              </p>
            )}

            {errorMsg && <StatusBanner variant="error" message={errorMsg} />}
            {successMsg && <StatusBanner variant="success" message={successMsg} />}

            {/* SIGN IN FORM */}
            {mode === 'login' && (
              <form onSubmit={handleLoginSubmit} className="space-y-4" noValidate>
                <div>
                  <label htmlFor="login-email" className="block text-sm font-semibold mb-1.5">
                    {isNe ? 'इमेल ठेगाना' : 'Email address'}
                  </label>
                  <input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@school.edu.np"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E2E6F8] dark:border-[#252E63] bg-[#F7F8FF] dark:bg-[#0D1235] text-sm"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label htmlFor="login-password" className="block text-sm font-semibold">
                      {isNe ? 'पासवर्ड' : 'Password'}
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setMode('reset');
                        setErrorMsg('');
                        setSuccessMsg('');
                      }}
                      className="text-xs font-semibold text-[#6941D9] dark:text-[#22D3EE] hover:underline cursor-pointer"
                    >
                      {isNe ? 'पासवर्ड बिर्सनुभयो?' : 'Forgot password?'}
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full min-h-[44px] pl-3.5 pr-12 py-2 rounded-xl border border-[#E2E6F8] dark:border-[#252E63] bg-[#F7F8FF] dark:bg-[#0D1235] text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={
                        showPassword
                          ? isNe
                            ? 'पासवर्ड लुकाउनुहोस्'
                            : 'Hide password'
                          : isNe
                            ? 'पासवर्ड देखाउनुहोस्'
                            : 'Show password'
                      }
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-lg text-[#59627A] hover:text-[#161736] dark:text-[#B8C1E0] cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#9333EA] via-[#4F46E5] to-[#2563EB] hover:brightness-110 disabled:opacity-60 text-white font-bold text-sm transition-all cursor-pointer shadow-sm"
                >
                  {submitting
                    ? isNe
                      ? 'जाँच हुँदैछ...'
                      : 'Signing in...'
                    : activeTab === 'school'
                      ? isNe
                        ? 'विद्यालय पोर्टलमा साइन इन'
                        : 'Sign in as School'
                      : activeTab === 'teacher'
                        ? isNe
                          ? 'शिक्षक पोर्टलमा साइन इन'
                          : 'Sign in as Teacher'
                        : isNe
                          ? 'विद्यार्थी पोर्टलमा साइन इन'
                          : 'Sign in as Student'}
                </button>
              </form>
            )}

            {/* PASSWORD RESET FORM */}
            {mode === 'reset' && (
              <form onSubmit={handleResetSubmit} className="space-y-4" noValidate>
                <p className="text-sm text-[#59627A] dark:text-[#B8C1E0]">
                  {isNe
                    ? 'तपाईंको दर्ता इमेल लेख्नुहोस्। पासवर्ड रिसेट निर्देशन पठाइनेछ।'
                    : 'Enter your registered email address to request a password reset link.'}
                </p>
                <div>
                  <label htmlFor="reset-email" className="block text-sm font-semibold mb-1.5">
                    {isNe ? 'इमेल ठेगाना' : 'Email address'}
                  </label>
                  <input
                    id="reset-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E2E6F8] dark:border-[#252E63] bg-[#F7F8FF] dark:bg-[#0D1235] text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#9333EA] via-[#4F46E5] to-[#2563EB] text-white font-bold text-sm cursor-pointer"
                >
                  {submitting
                    ? isNe
                      ? 'पठाउँदै...'
                      : 'Sending...'
                    : isNe
                      ? 'रिसेट अनुरोध पठाउनुहोस्'
                      : 'Send reset link'}
                </button>
              </form>
            )}

            {/* SCHOOL CLAIM / REGISTRATION FLOW */}
            {activeTab === 'school' && mode === 'register' && (
              <div className="space-y-5">
                {pendingClaimResult ? (
                  <div className="rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/30 p-5 space-y-3">
                    <div className="inline-flex items-center gap-2 text-sm font-bold text-amber-950 dark:text-[#FBBF24]">
                      <Clock className="w-5 h-5" aria-hidden="true" />
                      {isNe ? 'विद्यालय दाबी स्वीकृतिको प्रतीक्षामा' : 'School Claim Pending Verification'}
                    </div>
                    <p className="text-sm text-[#161736] dark:text-[#B8C1E0]">
                      {isNe
                        ? `${pendingClaimResult.school?.name || ''} को दाबी दर्ता भयो। प्रमाणित सम्पर्क वा प्रशासक स्वीकृति पछि सक्रिय हुनेछ।`
                        : `Your claim for ${pendingClaimResult.school?.name || 'the selected school'} was submitted and is awaiting verification.`}
                    </p>
                  </div>
                ) : (
                  <>
                    <form onSubmit={handleSchoolLookup} className="space-y-3">
                      <label htmlFor="school-lookup-code" className="block text-sm font-semibold">
                        {isNe ? 'विद्यालयको IEMIS कोड वा PAN' : 'School IEMIS code or PAN'}
                      </label>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          id="school-lookup-code"
                          type="text"
                          value={lookupCode}
                          onChange={(e) => setLookupCode(e.target.value)}
                          placeholder={isNe ? 'उदा: 27010001 वा PAN' : 'e.g. 27010001 or PAN'}
                          className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E2E6F8] dark:border-[#252E63] bg-[#F7F8FF] dark:bg-[#0D1235] text-sm"
                        />
                        <button
                          type="submit"
                          disabled={lookupLoading}
                          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl bg-[#0D1235] dark:bg-[#18204D] text-white text-sm font-bold cursor-pointer shrink-0"
                        >
                          <Search className="w-4 h-4" aria-hidden="true" />
                          <span>{lookupLoading ? (isNe ? 'खोज्दै...' : 'Searching...') : isNe ? 'विद्यालय खोज्नुहोस्' : 'Find school'}</span>
                        </button>
                      </div>
                    </form>

                    {lookupPerformed && lookupMatches.length === 0 && (
                      <StatusBanner
                        variant="empty"
                        message={isNe ? 'यो कोडसँग मिल्ने विद्यालय भेटिएन।' : 'No matching school found for that code.'}
                      />
                    )}

                    {lookupMatches.length > 0 && (
                      <fieldset className="space-y-2.5">
                        <legend className="text-sm font-bold">
                          {needsDisambiguation
                            ? isNe
                              ? 'कृपया सही विद्यालय शाखा छान्नुहोस्:'
                              : 'Multiple campuses found — choose yours:'
                            : isNe
                              ? 'विद्यालय पुष्टि गर्नुहोस्:'
                              : 'Confirm matched school:'}
                        </legend>
                        <div className="space-y-2">
                          {lookupMatches.map((m) => {
                            const mid = m.directoryId || m.id || m.directory_id;
                            const isSelected = selectedSchool && (selectedSchool.directoryId || selectedSchool.id || selectedSchool.directory_id) === mid;
                            return (
                              <label
                                key={mid}
                                className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer ${
                                  isSelected
                                    ? 'border-[#6941D9] bg-[#6941D9]/8 dark:border-[#8B5CF6] dark:bg-[#8B5CF6]/15'
                                    : 'border-[#E2E6F8] dark:border-[#252E63]'
                                }`}
                              >
                                <input
                                  type="radio"
                                  name="matched-campus"
                                  checked={Boolean(isSelected)}
                                  onChange={() => setSelectedSchool(m)}
                                  className="mt-1"
                                />
                                <div className="text-sm">
                                  <div className="font-bold">
                                    {m.name} {m.campusName || m.campus_name ? `— ${m.campusName || m.campus_name}` : ''}
                                  </div>
                                  <div className="text-xs text-[#59627A] dark:text-[#B8C1E0] mt-0.5">
                                    IEMIS: {m.iemisCode || m.iemis_code || '—'} · {[m.municipality, m.district].filter(Boolean).join(', ')}
                                  </div>
                                </div>
                              </label>
                            );
                          })}
                        </div>
                      </fieldset>
                    )}

                    {selectedSchool && (
                      <form onSubmit={handleSchoolClaimSubmit} className="space-y-3.5 pt-2 border-t border-[#E2E6F8] dark:border-[#252E63]">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label htmlFor="claim-rep-name" className="block text-sm font-semibold mb-1">
                              {isNe ? 'प्रतिनिधिको पूरा नाम' : 'Representative full name'}
                            </label>
                            <input
                              id="claim-rep-name"
                              type="text"
                              required
                              value={repName}
                              onChange={(e) => setRepName(e.target.value)}
                              className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#E2E6F8] dark:border-[#252E63] bg-[#F7F8FF] dark:bg-[#0D1235] text-sm"
                            />
                          </div>
                          <div>
                            <label htmlFor="claim-rep-role" className="block text-sm font-semibold mb-1">
                              {isNe ? 'पद' : 'Role'}
                            </label>
                            <input
                              id="claim-rep-role"
                              type="text"
                              value={repRole}
                              onChange={(e) => setRepRole(e.target.value)}
                              className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#E2E6F8] dark:border-[#252E63] bg-[#F7F8FF] dark:bg-[#0D1235] text-sm"
                            />
                          </div>
                        </div>

                        <div>
                          <label htmlFor="claim-contact" className="block text-sm font-semibold mb-1">
                            {isNe ? 'आधिकारिक सम्पर्क इमेल वा फोन' : 'Verified school email or phone'}
                          </label>
                          <input
                            id="claim-contact"
                            type="text"
                            required
                            value={verifiedContact}
                            onChange={(e) => setVerifiedContact(e.target.value)}
                            placeholder="principal@school.edu.np"
                            className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#E2E6F8] dark:border-[#252E63] bg-[#F7F8FF] dark:bg-[#0D1235] text-sm"
                          />
                        </div>

                        <button
                          type="submit"
                          disabled={submitting}
                          className="w-full min-h-[46px] px-4 rounded-xl bg-gradient-to-r from-[#9333EA] via-[#4F46E5] to-[#2563EB] text-white font-bold text-sm cursor-pointer"
                        >
                          {submitting
                            ? isNe
                              ? 'पठाउँदै...'
                              : 'Submitting...'
                            : isNe
                              ? 'विद्यालय दाबी पेश गर्नुहोस्'
                              : 'Submit school verification request'}
                        </button>
                      </form>
                    )}
                  </>
                )}
              </div>
            )}

            {/* TEACHER REGISTRATION FLOW */}
            {activeTab === 'teacher' && mode === 'register' && (
              <div className="space-y-5">
                {pendingTeacherResult ? (
                  <div className="rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/30 p-5 space-y-2.5">
                    <div className="inline-flex items-center gap-2 text-sm font-bold text-amber-950 dark:text-[#FBBF24]">
                      <Clock className="w-5 h-5" aria-hidden="true" />
                      {isNe ? 'विद्यालय प्रशासकको स्वीकृति पर्खिरहेको छ' : 'Teacher Request Pending Approval'}
                    </div>
                    <p className="text-sm text-[#161736] dark:text-[#B8C1E0]">
                      {isNe
                        ? `${pendingTeacherResult.school?.name || ''} मा तपाईंको शिक्षक अनुरोध दर्ता भयो। प्रशासकले स्वीकृत गरी कक्षा र विषय तोकेपछि मात्र विद्यार्थी अभिलेख देख्न मिल्नेछ।`
                        : `Your request for ${pendingTeacherResult.school?.name || 'your school'} has been submitted. You will see your assigned students once your school administrator approves your account.`}
                    </p>
                  </div>
                ) : (
                  <>
                    <form onSubmit={handleSchoolLookup} className="space-y-2.5">
                      <label htmlFor="teacher-school-lookup" className="block text-sm font-semibold">
                        {isNe ? '१. आफ्नो विद्यालय IEMIS कोड वा PAN बाट खोज्नुहोस्' : '1. Enter your school PAN, registration number, or IEMIS code'}
                      </label>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          id="teacher-school-lookup"
                          type="text"
                          value={lookupCode}
                          onChange={(e) => setLookupCode(e.target.value)}
                          placeholder={isNe ? 'उदा: 27010001 वा विद्यालयको नाम' : 'e.g. 27010001 or school name'}
                          className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E2E6F8] dark:border-[#252E63] bg-[#F7F8FF] dark:bg-[#0D1235] text-sm"
                        />
                        <button
                          type="submit"
                          disabled={lookupLoading}
                          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl bg-[#0D1235] dark:bg-[#18204D] text-white text-sm font-bold cursor-pointer shrink-0"
                        >
                          <Search className="w-4 h-4" aria-hidden="true" />
                          <span>{lookupLoading ? (isNe ? 'खोज्दै...' : 'Searching...') : isNe ? 'खोज्नुहोस्' : 'Find school'}</span>
                        </button>
                      </div>
                    </form>

                    {lookupMatches.length > 0 && (
                      <div className="space-y-2">
                        {lookupMatches.map((m) => {
                          const mid = m.directoryId || m.id || m.directory_id;
                          const isSelected = selectedSchool && (selectedSchool.directoryId || selectedSchool.id || selectedSchool.directory_id) === mid;
                          return (
                            <label
                              key={mid}
                              className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer ${
                                isSelected
                                  ? 'border-[#6941D9] bg-[#6941D9]/8 dark:border-[#8B5CF6] dark:bg-[#8B5CF6]/15'
                                  : 'border-[#E2E6F8] dark:border-[#252E63]'
                              }`}
                            >
                              <input
                                type="radio"
                                name="teacher-matched-school"
                                checked={Boolean(isSelected)}
                                onChange={() => setSelectedSchool(m)}
                                className="mt-1"
                              />
                              <div className="text-sm">
                                <div className="font-bold">
                                  {m.name} {m.campusName || m.campus_name ? `— ${m.campusName || m.campus_name}` : ''}
                                </div>
                                <div className="text-xs text-[#59627A] dark:text-[#B8C1E0]">
                                  IEMIS: {m.iemisCode || m.iemis_code || '—'} · {m.municipality || ''}
                                </div>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    )}

                    {selectedSchool && (
                      <form onSubmit={handleTeacherRegisterSubmit} className="space-y-3.5 pt-2 border-t border-[#E2E6F8] dark:border-[#252E63]">
                        <div>
                          <label htmlFor="t-reg-name" className="block text-sm font-semibold mb-1">
                            {isNe ? 'पूरा नाम' : 'Full name'}
                          </label>
                          <input
                            id="t-reg-name"
                            type="text"
                            required
                            value={teacherName}
                            onChange={(e) => setTeacherName(e.target.value)}
                            className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#E2E6F8] dark:border-[#252E63] bg-[#F7F8FF] dark:bg-[#0D1235] text-sm"
                          />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label htmlFor="t-reg-email" className="block text-sm font-semibold mb-1">
                              {isNe ? 'इमेल ठेगाना' : 'Email address'}
                            </label>
                            <input
                              id="t-reg-email"
                              type="email"
                              required
                              value={email}
                              onChange={(e) => setEmail(e.target.value)}
                              className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#E2E6F8] dark:border-[#252E63] bg-[#F7F8FF] dark:bg-[#0D1235] text-sm"
                            />
                          </div>
                          <div>
                            <label htmlFor="t-reg-pass" className="block text-sm font-semibold mb-1">
                              {isNe ? 'पासवर्ड (कम्तीमा ८ अक्षर)' : 'Password (min 8 chars)'}
                            </label>
                            <div className="relative">
                              <input
                                id="t-reg-pass"
                                type={showPassword ? 'text' : 'password'}
                                required
                                minLength={8}
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                className="w-full min-h-[44px] pl-3 pr-10 py-2 rounded-xl border border-[#E2E6F8] dark:border-[#252E63] bg-[#F7F8FF] dark:bg-[#0D1235] text-sm"
                              />
                              <button
                                type="button"
                                onClick={() => setShowPassword((p) => !p)}
                                aria-label={showPassword ? 'Hide password' : 'Show password'}
                                className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] inline-flex items-center justify-center text-[#59627A] cursor-pointer"
                              >
                                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                              </button>
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label htmlFor="t-reg-subjects" className="block text-sm font-semibold mb-1">
                              {isNe ? 'पढाउने विषयहरू' : 'Subjects taught'}
                            </label>
                            <input
                              id="t-reg-subjects"
                              type="text"
                              value={teacherSubjects}
                              onChange={(e) => setTeacherSubjects(e.target.value)}
                              className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#E2E6F8] dark:border-[#252E63] bg-[#F7F8FF] dark:bg-[#0D1235] text-sm"
                            />
                          </div>
                          <div>
                            <label htmlFor="t-reg-classes" className="block text-sm font-semibold mb-1">
                              {isNe ? 'कक्षाहरू' : 'Requested classes'}
                            </label>
                            <input
                              id="t-reg-classes"
                              type="text"
                              value={teacherClasses}
                              onChange={(e) => setTeacherClasses(e.target.value)}
                              className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#E2E6F8] dark:border-[#252E63] bg-[#F7F8FF] dark:bg-[#0D1235] text-sm"
                            />
                          </div>
                        </div>

                        <button
                          type="submit"
                          disabled={submitting}
                          className="w-full min-h-[46px] px-4 rounded-xl bg-gradient-to-r from-[#9333EA] via-[#4F46E5] to-[#2563EB] text-white font-bold text-sm cursor-pointer"
                        >
                          {submitting
                            ? isNe
                              ? 'पठाउँदै...'
                              : 'Submitting...'
                            : isNe
                              ? 'शिक्षक स्वीकृति अनुरोध पठाउनुहोस्'
                              : 'Submit verification request'}
                        </button>
                      </form>
                    )}
                  </>
                )}
              </div>
            )}

            {/* STUDENT ACTIVATION FLOW */}
            {activeTab === 'student' && mode === 'activate' && (
              <form onSubmit={handleStudentActivateSubmit} className="space-y-4" noValidate>
                <div>
                  <label htmlFor="st-invite" className="block text-sm font-semibold mb-1">
                    {isNe ? 'विद्यालयको निमन्त्रणा कोड' : 'Single-use school invitation code'}
                  </label>
                  <input
                    id="st-invite"
                    type="text"
                    required
                    value={inviteCode}
                    onChange={(e) => setInviteCode(e.target.value)}
                    placeholder="SKN-INV-..."
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E2E6F8] dark:border-[#252E63] bg-[#F7F8FF] dark:bg-[#0D1235] text-sm font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="st-name" className="block text-sm font-semibold mb-1">
                    {isNe ? 'तपाईंको नाम (वैकल्पिक)' : 'Your name (optional)'}
                  </label>
                  <input
                    id="st-name"
                    type="text"
                    value={studentName}
                    onChange={(e) => setStudentName(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E2E6F8] dark:border-[#252E63] bg-[#F7F8FF] dark:bg-[#0D1235] text-sm"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="st-email" className="block text-sm font-semibold mb-1">
                      {isNe ? 'इमेल ठेगाना' : 'Email address'}
                    </label>
                    <input
                      id="st-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E2E6F8] dark:border-[#252E63] bg-[#F7F8FF] dark:bg-[#0D1235] text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="st-pass" className="block text-sm font-semibold mb-1">
                      {isNe ? 'नयाँ पासवर्ड (कम्तीमा ८ अक्षर)' : 'Create password (min 8 chars)'}
                    </label>
                    <input
                      id="st-pass"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E2E6F8] dark:border-[#252E63] bg-[#F7F8FF] dark:bg-[#0D1235] text-sm"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full min-h-[46px] px-4 rounded-xl bg-gradient-to-r from-[#9333EA] via-[#4F46E5] to-[#2563EB] text-white font-bold text-sm cursor-pointer"
                >
                  {submitting
                    ? isNe
                      ? 'सक्रिय गर्दै...'
                      : 'Activating...'
                    : isNe
                      ? 'विद्यार्थी खाता सक्रिय गर्नुहोस्'
                      : 'Activate student account'}
                </button>
              </form>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
