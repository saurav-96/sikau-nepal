'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import AppHeader from '@/components/layout/AppHeader';
import StatusBanner from '@/components/layout/StatusBanner';
import { useAuth } from '@/components/providers/AppProviders';
import { useI18n } from '@/lib/i18n';
import {
  GraduationCap,
  BookOpen,
  Building2,
  Eye,
  EyeOff,
  Search,
  CheckCircle2,
  KeyRound,
  RotateCcw,
  ShieldAlert,
  ArrowRight,
  Clock,
} from 'lucide-react';

// Fictional Demo Accounts (rendered ONLY when demoMode === true from server)
const DEMO_ACCOUNTS = [
  {
    id: 'school-a',
    role: 'school',
    labelEn: 'School A Admin — Janata Secondary School (Demo)',
    labelNe: 'विद्यालय A प्रशासक — जनता माध्यमिक विद्यालय (डेमो)',
    email: 'admin.janata@sikau.demo',
    password: 'DemoPass#2026',
    noteEn: 'Verified school admin (Classes, Teachers, Roster, Transfers)',
    noteNe: 'प्रमाणित विद्यालय प्रशासक (कक्षा, शिक्षक, विद्यार्थी, स्थानान्तरण)',
  },
  {
    id: 'teacher-a',
    role: 'teacher',
    labelEn: 'Teacher A — Sita Devi Paudel (Grade 6-A Math)',
    labelNe: 'शिक्षक A — सीता देवी पौडेल (कक्षा ६-A गणित)',
    email: 'sita.teacher@sikau.demo',
    password: 'DemoPass#2026',
    noteEn: 'Approved for Grade 6-A only (Asha fractions lesson)',
    noteNe: 'कक्षा ६-A मात्र तोकिएको (आशाको भिन्न पाठ)',
  },
  {
    id: 'pending-teacher',
    role: 'teacher',
    labelEn: 'Pending Teacher — Binod Koirala',
    labelNe: 'स्वीकृति पर्खिरहेको शिक्षक — विनोद कोइराला',
    email: 'pending.teacher@sikau.demo',
    password: 'DemoPass#2026',
    noteEn: 'Blocked until School A approves & assigns classes',
    noteNe: 'विद्यालय A ले स्वीकृत नगरेसम्म पहुँच बन्द',
  },
  {
    id: 'student-asha',
    role: 'student',
    labelEn: 'Student — Asha Tamang (Grade 6-A)',
    labelNe: 'विद्यार्थी — आशा तामाङ (कक्षा ६-A)',
    email: 'asha.student@sikau.demo',
    password: 'DemoPass#2026',
    noteEn: 'Private read-only passport, term marks & corrections',
    noteNe: 'निजी पासपोर्ट, त्रैमासिक अङ्क र सच्याउने अनुरोध',
  },
  {
    id: 'school-b',
    role: 'school',
    labelEn: 'School B Admin — Himalaya Model School (Demo)',
    labelNe: 'विद्यालय B प्रशासक — हिमालय मोडेल स्कूल (डेमो)',
    email: 'admin.himalaya@sikau.demo',
    password: 'DemoPass#2026',
    noteEn: 'Receiving school for cross-school transfer demo',
    noteNe: 'स्थानान्तरण प्राप्त गर्ने विद्यालय (डेमो)',
  },
  {
    id: 'teacher-b',
    role: 'teacher',
    labelEn: 'Teacher B — Ram Bahadur Thapa (School B)',
    labelNe: 'शिक्षक B — राम बहादुर थापा (विद्यालय B)',
    email: 'ram.teacher@sikau.demo',
    password: 'DemoPass#2026',
    noteEn: 'Isolated to School B (cannot see School A pupils)',
    noteNe: 'विद्यालय B मा सीमित (विद्यालय A देख्दैन)',
  },
];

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
  const { lang } = useI18n();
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
  const [resettingDemo, setResettingDemo] = useState(false);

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

  const fillDemoAccount = (acct) => {
    setActiveTab(acct.role);
    setMode('login');
    setEmail(acct.email);
    setPassword(acct.password);
    setErrorMsg('');
    setSuccessMsg(
      isNe
        ? `${acct.labelNe} का विवरण भरियो — अब "साइन इन गर्नुहोस्" थिच्नुहोस्।`
        : `Credentials filled for ${acct.labelEn} — click "Sign in" to authenticate via server.`
    );
  };

  const handleDemoReset = async () => {
    if (!demoMode || resettingDemo) return;
    setResettingDemo(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/demo/reset', {
        method: 'POST',
        credentials: 'same-origin',
      });
      if (res.ok) {
        setSuccessMsg(
          isNe
            ? 'काल्पनिक डेमो डेटा सुरुको अवस्थामा रिसेट गरियो।'
            : 'Fictional demo fixtures reset to clean initial state.'
        );
      } else {
        setErrorMsg(isNe ? 'डेमो रिसेट असफल भयो।' : 'Demo reset failed.');
      }
    } finally {
      setResettingDemo(false);
    }
  };

  const tabs = [
    {
      id: 'student',
      icon: GraduationCap,
      en: 'Student',
      ne: 'विद्यार्थी',
      subEn: 'Private passport & results',
      subNe: 'निजी पासपोर्ट र अङ्क',
    },
    {
      id: 'teacher',
      icon: BookOpen,
      en: 'Teacher',
      ne: 'शिक्षक',
      subEn: 'Assigned classes & ClassPulse',
      subNe: 'तोकिएका कक्षा र क्लासपल्स',
    },
    {
      id: 'school',
      icon: Building2,
      en: 'School',
      ne: 'विद्यालय',
      subEn: 'Verified school administrator',
      subNe: 'प्रमाणित विद्यालय प्रशासक',
    },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F8FA] dark:bg-[#0B1620] text-slate-900 dark:text-slate-100">
      <AppHeader />

      <main id="main-content" className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-10">
        <div className="mb-6">
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#122F46] dark:text-white tracking-tight">
            {isNe ? 'सिकाऔँ नेपाल पोर्टल पहुँच' : 'Sign in to Sikau Nepal'}
          </h1>
          <p className="mt-1.5 text-sm sm:text-base text-slate-600 dark:text-slate-300">
            {isNe
              ? 'आफ्नो भूमिका छान्नुहोस्। वास्तविक पहुँच सर्भरमा प्रमाणित विद्यालय सदस्यताबाट मात्र तय हुन्छ।'
              : 'Choose your entry portal below. Portal tabs only select the form — actual access is strictly enforced by server-verified membership.'}
          </p>
        </div>

        {/* Session notices */}
        <div className="space-y-3 mb-6">
          {expiredFlag && (
            <StatusBanner
              variant="warning"
              title={isNe ? 'सत्रको समय सकियो' : 'Session expired'}
              message={
                isNe
                  ? 'सुरक्षाका लागि तपाईंको सत्र समाप्त भयो। कृपया पुनः साइन इन गर्नुहोस्।'
                  : 'Your session expired for security. Please sign in again.'
              }
            />
          )}
          {signedOutFlag && (
            <StatusBanner
              variant="info"
              title={isNe ? 'तपाईं बाहिरिनुभयो' : 'Signed out'}
              message={
                isNe
                  ? 'तपाईं सफलतापूर्वक साइन आउट हुनुभयो र यस उपकरणको निजी अफलाइन डेटा खाली गरियो।'
                  : 'You have signed out cleanly and local offline data for this account was cleared.'
              }
            />
          )}
          {user && user.status === 'approved' && (
            <StatusBanner
              variant="success"
              title={
                isNe
                  ? `पहिले नै साइन इन हुनुहुन्छ: ${user.fullName || user.email}`
                  : `Already signed in as ${user.fullName || user.email}`
              }
              action={
                <Link
                  href={portalDestination(user.role)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg bg-[#006E64] text-white text-sm font-bold no-underline"
                >
                  <span>{isNe ? 'मेरो पोर्टल खोल्नुहोस्' : 'Go to my workspace'}</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>
              }
            />
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Main Auth Card */}
          <div className={demoMode ? 'lg:col-span-7' : 'lg:col-span-8 lg:col-start-3'}>
            {/* Exactly 3 Entry Tabs: Student, Teacher, School */}
            <div
              role="tablist"
              aria-label={isNe ? 'पोर्टल भूमिका छान्नुहोस्' : 'Choose entry portal'}
              className="grid grid-cols-3 gap-2 mb-4"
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
                    className={`min-h-[56px] p-3 rounded-xl border text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFB460] cursor-pointer ${
                      selected
                        ? 'bg-[#122F46] dark:bg-[#006E64] text-white border-[#122F46] dark:border-[#2AB3A6] shadow-sm'
                        : 'bg-white dark:bg-[#122333] text-[#122F46] dark:text-slate-100 border-slate-200 dark:border-slate-700 hover:border-[#006E64]'
                    }`}
                  >
                    <div className="flex items-center gap-2 font-bold text-sm">
                      <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{isNe ? tab.ne : tab.en}</span>
                    </div>
                    <div className={`text-[11px] mt-0.5 hidden sm:block ${selected ? 'text-white/80' : 'text-slate-500 dark:text-slate-400'}`}>
                      {isNe ? tab.subNe : tab.subEn}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#122333] p-5 sm:p-6 shadow-xs space-y-5">
              {/* Sub-mode switcher per portal */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                <h2 className="text-lg font-extrabold text-[#122F46] dark:text-white">
                  {activeTab === 'student' &&
                    (mode === 'activate'
                      ? isNe
                        ? 'विद्यार्थी निमन्त्रणा सक्रिय गर्नुहोस्'
                        : 'Activate student invite'
                      : mode === 'reset'
                        ? isNe
                          ? 'पासवर्ड रिसेट अनुरोध'
                          : 'Reset password'
                        : isNe
                          ? 'विद्यार्थी साइन इन'
                          : 'Student sign in')}
                  {activeTab === 'teacher' &&
                    (mode === 'register'
                      ? isNe
                        ? 'शिक्षक खाता दर्ता अनुरोध'
                        : 'Request teacher access'
                      : mode === 'reset'
                        ? isNe
                          ? 'पासवर्ड रिसेट अनुरोध'
                          : 'Reset password'
                        : isNe
                          ? 'शिक्षक साइन इन'
                          : 'Teacher sign in')}
                  {activeTab === 'school' &&
                    (mode === 'register'
                      ? isNe
                        ? 'विद्यालय दाबी / दर्ता गर्नुहोस्'
                        : 'Claim / Register school'
                      : mode === 'reset'
                        ? isNe
                          ? 'पासवर्ड रिसेट अनुरोध'
                          : 'Reset password'
                        : isNe
                          ? 'प्रमाणित विद्यालय प्रशासक साइन इन'
                          : 'Verified school admin sign in')}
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
                      className="text-[#006E64] dark:text-[#2AB3A6] hover:underline min-h-[36px] px-2 cursor-pointer"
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
                          className="text-[#006E64] dark:text-[#2AB3A6] hover:underline min-h-[36px] px-2 cursor-pointer"
                        >
                          {isNe ? 'विद्यालय दर्ता / दाबी' : 'Register school'}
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
                          className="text-[#006E64] dark:text-[#2AB3A6] hover:underline min-h-[36px] px-2 cursor-pointer"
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
                          className="text-[#006E64] dark:text-[#2AB3A6] hover:underline min-h-[36px] px-2 cursor-pointer"
                        >
                          {isNe ? 'निमन्त्रणा कोड छ?' : 'Activate invite code'}
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>

              {/* Student paper-only notice */}
              {activeTab === 'student' && (
                <div className="rounded-xl bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800 p-3.5 text-xs sm:text-sm text-slate-700 dark:text-slate-200">
                  <strong>{isNe ? 'कागज कार्ड मात्र पर्याप्त छ:' : 'Paper-card participation requires no account:'}</strong>{' '}
                  {isNe
                    ? 'विद्यार्थीले अनलाइन खाता नभए पनि कक्षामा कागजको A/B/C/D कार्डबाट सहभागी हुन सक्छन्। अनलाइन खाता विद्यालयले जारी गरेको एकपटकको निमन्त्रणा कोडबाट मात्र सक्रिय हुन्छ।'
                    : 'Students can participate fully in ClassPulse using printed paper cards without an online account. Online login is optional and activated only with a single-use school invite code.'}
                </div>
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
                      className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0F2130] text-slate-900 dark:text-white text-sm"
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
                        className="text-xs font-semibold text-[#006E64] dark:text-[#2AB3A6] hover:underline cursor-pointer"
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
                        className="w-full min-h-[44px] pl-3.5 pr-12 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0F2130] text-slate-900 dark:text-white text-sm"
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
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-800 dark:text-slate-300 cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#006E64] hover:bg-[#005850] disabled:opacity-60 text-white font-bold text-sm transition-colors cursor-pointer"
                  >
                    {submitting
                      ? isNe
                        ? 'जाँच हुँदैछ...'
                        : 'Signing in...'
                      : activeTab === 'school'
                        ? isNe
                          ? 'विद्यालय पोर्टलमा साइन इन'
                          : 'Sign in to School portal'
                        : activeTab === 'teacher'
                          ? isNe
                            ? 'शिक्षक पोर्टलमा साइन इन'
                            : 'Sign in to Teacher portal'
                          : isNe
                            ? 'विद्यार्थी पोर्टलमा साइन इन'
                            : 'Sign in to Student portal'}
                  </button>
                </form>
              )}

              {/* PASSWORD RESET FORM */}
              {mode === 'reset' && (
                <form onSubmit={handleResetSubmit} className="space-y-4" noValidate>
                  <p className="text-sm text-slate-600 dark:text-slate-300">
                    {isNe
                      ? 'तपाईंको दर्ता इमेल लेख्नुहोस्। हामी पासवर्ड रिसेट निर्देशन पठाउनेछौँ।'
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
                      className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0F2130] text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#122F46] hover:bg-[#1a3f5c] text-white font-bold text-sm cursor-pointer"
                  >
                    {submitting
                      ? isNe
                        ? 'पठाउँदै...'
                        : 'Sending...'
                      : isNe
                        ? 'रिसेट अनुरोध पठाउनुहोस्'
                        : 'Send password reset request'}
                  </button>
                </form>
              )}

              {/* SCHOOL CLAIM / REGISTRATION FLOW */}
              {activeTab === 'school' && mode === 'register' && (
                <div className="space-y-5">
                  {pendingClaimResult ? (
                    <div className="rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/30 p-5 space-y-3">
                      <div className="inline-flex items-center gap-2 text-sm font-bold text-amber-950 dark:text-amber-200">
                        <Clock className="w-5 h-5" aria-hidden="true" />
                        {isNe ? 'विद्यालय दाबी स्वीकृतिको प्रतीक्षामा (Pending Claim)' : 'Pending School Claim Verification'}
                      </div>
                      <p className="text-sm text-slate-700 dark:text-slate-200">
                        {isNe
                          ? `${pendingClaimResult.school?.name || ''} को दाबी दर्ता भयो। सुरक्षाका लागि स्वतः स्वीकृति बन्द छ।`
                          : `Claim recorded for ${pendingClaimResult.school?.name || 'selected school'}. Self-approval is disabled for child-data safety.`}
                      </p>
                      <div className="rounded-lg bg-white dark:bg-[#122333] border border-slate-200 dark:border-slate-700 p-3 text-xs space-y-1.5 text-slate-700 dark:text-slate-200">
                        <p className="font-semibold">
                          {isNe ? 'सक्रियता प्रक्रिया:' : 'How activation completes:'}
                        </p>
                        <p>
                          {isNe
                            ? '१. पूर्व-प्रमाणित विद्यालय सम्पर्कमा एकपटक प्रयोग हुने निमन्त्रणा पठाइन्छ, वा'
                            : '1. A single-use activation invite is sent to the school preverified contact, or'}
                        </p>
                        <p>
                          {isNe
                            ? '२. सर्भर-साइड अपरेटरले CLI बाट स्वीकृत गर्छन्:'
                            : '2. A trusted operator approves the claim server-side via:'}{' '}
                          <code className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono">
                            npm.cmd run approve:school
                          </code>
                        </p>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="rounded-xl bg-slate-50 dark:bg-[#183044] border border-slate-200 dark:border-slate-700 p-3.5 text-xs text-slate-700 dark:text-slate-200">
                        {isNe
                          ? 'हामी कहिल्यै तपाईंको IEMIS पासवर्ड माग्दैनौँ। केवल विद्यालयको IEMIS कोड वा PAN बाट निर्देशिकामा मिलान जाँच गरिन्छ।'
                          : 'We never ask for your IEMIS password. Enter your IEMIS code or PAN to match your school campus in the directory (minimal campus info only — never student rosters).'}
                      </div>

                      <form onSubmit={handleSchoolLookup} className="space-y-3">
                        <label htmlFor="school-lookup-code" className="block text-sm font-semibold">
                          {isNe ? 'विद्यालयको IEMIS कोड वा PAN (एउटै बक्स)' : 'School IEMIS code or PAN (single field)'}
                        </label>
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            id="school-lookup-code"
                            type="text"
                            value={lookupCode}
                            onChange={(e) => setLookupCode(e.target.value)}
                            placeholder={isNe ? 'उदा: 27010001 वा 605551100 (दुई शाखा)' : 'e.g. 27010001 or 605551100 (multi-campus)'}
                            className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0F2130] text-sm"
                          />
                          <button
                            type="submit"
                            disabled={lookupLoading}
                            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl bg-[#122F46] hover:bg-[#1a3f5c] text-white text-sm font-bold cursor-pointer shrink-0"
                          >
                            <Search className="w-4 h-4" aria-hidden="true" />
                            <span>{lookupLoading ? (isNe ? 'खोज्दै...' : 'Searching...') : isNe ? 'विद्यालय खोज्नुहोस्' : 'Find school'}</span>
                          </button>
                        </div>
                      </form>

                      {/* Matched campuses / Disambiguation */}
                      {lookupPerformed && lookupMatches.length === 0 && (
                        <StatusBanner
                          variant="empty"
                          message={
                            isNe
                              ? 'यो IEMIS वा PAN सँग मिल्ने विद्यालय भेटिएन।'
                              : 'No matching school found for that IEMIS code or PAN.'
                          }
                        />
                      )}

                      {lookupMatches.length > 0 && (
                        <fieldset className="space-y-2.5">
                          <legend className="text-sm font-bold text-[#122F46] dark:text-white">
                            {needsDisambiguation
                              ? isNe
                                ? 'एउटै PAN मा धेरै शाखा भेटियो — कृपया सही क्याम्पस छान्नुहोस्:'
                                : 'Multiple campuses share this PAN — select the exact branch:'
                              : isNe
                                ? 'मिलान भएको विद्यालय पुष्टि गर्नुहोस्:'
                                : 'Confirm matched school:'}
                          </legend>
                          <div className="space-y-2">
                            {lookupMatches.map((m) => {
                              const mid = m.directoryId || m.id || m.directory_id;
                              const isSelected = selectedSchool && (selectedSchool.directoryId || selectedSchool.id || selectedSchool.directory_id) === mid;
                              return (
                                <label
                                  key={mid}
                                  className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-colors ${
                                    isSelected
                                      ? 'border-[#006E64] bg-teal-50/70 dark:bg-teal-950/40'
                                      : 'border-slate-200 dark:border-slate-700 hover:border-slate-400'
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
                                    <div className="font-bold text-[#122F46] dark:text-white">
                                      {m.name} {m.campusName || m.campus_name ? `— ${m.campusName || m.campus_name}` : ''}
                                    </div>
                                    <div className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                                      IEMIS: {m.iemisCode || m.iemis_code || '—'} · PAN: {m.panMasked || m.pan || '—'} ·{' '}
                                      {[m.ward ? `Ward ${m.ward}` : '', m.municipality, m.district].filter(Boolean).join(', ')}
                                    </div>
                                  </div>
                                </label>
                              );
                            })}
                          </div>
                        </fieldset>
                      )}

                      {selectedSchool && (
                        <form onSubmit={handleSchoolClaimSubmit} className="space-y-4 pt-2 border-t border-slate-100 dark:border-slate-800">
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
                                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0F2130] text-sm"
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
                                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0F2130] text-sm"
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
                              className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0F2130] text-sm"
                            />
                          </div>

                          <button
                            type="submit"
                            disabled={submitting}
                            className="w-full min-h-[46px] px-4 rounded-xl bg-[#006E64] hover:bg-[#005850] text-white font-bold text-sm cursor-pointer"
                          >
                            {submitting
                              ? isNe
                                ? 'दाबी पठाउँदै...'
                                : 'Submitting claim...'
                              : isNe
                                ? 'विद्यालय दाबी पेश गर्नुहोस्'
                                : 'Submit school claim for verification'}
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
                      <div className="inline-flex items-center gap-2 text-sm font-bold text-amber-950 dark:text-amber-200">
                        <Clock className="w-5 h-5" aria-hidden="true" />
                        {isNe ? 'विद्यालय प्रशासकको स्वीकृति पर्खिरहेको छ (Pending Approval)' : 'Teacher Request Pending Approval'}
                      </div>
                      <p className="text-sm text-slate-700 dark:text-slate-200">
                        {isNe
                          ? `${pendingTeacherResult.school?.name || ''} मा तपाईंको शिक्षक अनुरोध पेश भयो। विद्यालय प्रशासकले तपाईंको खाता स्वीकृत गरी कक्षा र विषय तोकेपछि मात्र विद्यार्थी अभिलेख देख्न मिल्नेछ।`
                          : `Your request for ${pendingTeacherResult.school?.name || 'your school'} has been recorded. No student records are visible until a verified school administrator approves your account and assigns specific classes.`}
                      </p>
                    </div>
                  ) : (
                    <>
                      <form onSubmit={handleSchoolLookup} className="space-y-2.5">
                        <label htmlFor="teacher-school-lookup" className="block text-sm font-semibold">
                          {isNe ? '१. आफ्नो विद्यालय IEMIS कोड वा PAN बाट खोज्नुहोस्' : '1. Look up your school by IEMIS code or PAN'}
                        </label>
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            id="teacher-school-lookup"
                            type="text"
                            value={lookupCode}
                            onChange={(e) => setLookupCode(e.target.value)}
                            placeholder={isNe ? 'उदा: 270140012 वा Himalaya' : 'e.g. 270140012 or Himalaya'}
                            className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0F2130] text-sm"
                          />
                          <button
                            type="submit"
                            disabled={lookupLoading}
                            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl bg-[#122F46] text-white text-sm font-bold cursor-pointer shrink-0"
                          >
                            <Search className="w-4 h-4" aria-hidden="true" />
                            <span>{lookupLoading ? (isNe ? 'खोज्दै...' : 'Searching...') : isNe ? 'खोज्नुहोस्' : 'Search'}</span>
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
                                    ? 'border-[#006E64] bg-teal-50/70 dark:bg-teal-950/40'
                                    : 'border-slate-200 dark:border-slate-700'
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
                                  <div className="text-xs text-slate-500 dark:text-slate-400">
                                    IEMIS: {m.iemisCode || m.iemis_code || '—'} · {m.municipality || ''}
                                  </div>
                                </div>
                              </label>
                            );
                          })}
                        </div>
                      )}

                      {selectedSchool && (
                        <form onSubmit={handleTeacherRegisterSubmit} className="space-y-3.5 pt-2 border-t border-slate-100 dark:border-slate-800">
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
                              className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0F2130] text-sm"
                            />
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label htmlFor="t-reg-email" className="block text-sm font-semibold mb-1">
                                {isNe ? 'इमेल ठेगाना' : 'Verified email'}
                              </label>
                              <input
                                id="t-reg-email"
                                type="email"
                                required
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0F2130] text-sm"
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
                                  className="w-full min-h-[44px] pl-3 pr-10 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0F2130] text-sm"
                                />
                                <button
                                  type="button"
                                  onClick={() => setShowPassword((p) => !p)}
                                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                                  className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] inline-flex items-center justify-center text-slate-500 cursor-pointer"
                                >
                                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                </button>
                              </div>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label htmlFor="t-reg-subjects" className="block text-sm font-semibold mb-1">
                                {isNe ? 'पढाउने विषयहरू' : 'Requested subjects'}
                              </label>
                              <input
                                id="t-reg-subjects"
                                type="text"
                                value={teacherSubjects}
                                onChange={(e) => setTeacherSubjects(e.target.value)}
                                placeholder="Mathematics, Science"
                                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0F2130] text-sm"
                              />
                            </div>
                            <div>
                              <label htmlFor="t-reg-classes" className="block text-sm font-semibold mb-1">
                                {isNe ? 'अनुरोध गरिएका कक्षाहरू' : 'Requested classes'}
                              </label>
                              <input
                                id="t-reg-classes"
                                type="text"
                                value={teacherClasses}
                                onChange={(e) => setTeacherClasses(e.target.value)}
                                placeholder="Grade 6-A, Grade 7-B"
                                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0F2130] text-sm"
                              />
                            </div>
                          </div>

                          <button
                            type="submit"
                            disabled={submitting}
                            className="w-full min-h-[46px] px-4 rounded-xl bg-[#006E64] hover:bg-[#005850] text-white font-bold text-sm cursor-pointer"
                          >
                            {submitting
                              ? isNe
                                ? 'पठाउँदै...'
                                : 'Submitting...'
                              : isNe
                                ? 'शिक्षक स्वीकृति अनुरोध पठाउनुहोस्'
                                : 'Submit teacher registration request'}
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
                      {isNe ? 'विद्यालयको एकपटकको निमन्त्रणा कोड' : 'Single-use school invitation code'}
                    </label>
                    <input
                      id="st-invite"
                      type="text"
                      required
                      value={inviteCode}
                      onChange={(e) => setInviteCode(e.target.value)}
                      placeholder="SKN-INV-..."
                      className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0F2130] text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label htmlFor="st-name" className="block text-sm font-semibold mb-1">
                      {isNe ? 'तपाईंको नाम (वैकल्पिक पुष्टि)' : 'Your name (optional confirmation)'}
                    </label>
                    <input
                      id="st-name"
                      type="text"
                      value={studentName}
                      onChange={(e) => setStudentName(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0F2130] text-sm"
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
                        className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0F2130] text-sm"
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
                        className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0F2130] text-sm"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full min-h-[46px] px-4 rounded-xl bg-[#006E64] hover:bg-[#005850] text-white font-bold text-sm cursor-pointer"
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

          {/* DEMO HELPER PANEL — RENDERED ONLY WHEN demoMode === true */}
          {demoMode && (
            <aside
              aria-label={isNe ? 'डेमो खाता सहायक' : 'Demo credentials helper'}
              className="lg:col-span-5 rounded-2xl border-2 border-[#FFB460] bg-amber-50/70 dark:bg-[#162535] p-5 space-y-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-[#FFB460] text-[#122F46]">
                    <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                    {isNe ? 'काल्पनिक डेमो मोड सक्रिय' : 'Fictional Demo Mode Active'}
                  </span>
                  <h2 className="mt-2 text-base font-extrabold text-[#122F46] dark:text-white">
                    {isNe ? 'परीक्षण खाताहरू (वास्तविक साइन इन)' : 'Demo accounts (real login POST)'}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={handleDemoReset}
                  disabled={resettingDemo}
                  className="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-lg text-xs font-bold bg-[#122F46] hover:bg-[#1a3f5c] text-white cursor-pointer shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{resettingDemo ? (isNe ? 'रिसेट...' : 'Resetting...') : isNe ? 'डेमो रिसेट' : 'Reset Demo Data'}</span>
                </button>
              </div>

              <p className="text-xs text-slate-700 dark:text-slate-300">
                {isNe
                  ? '"विवरण भर्नुहोस्" ले इमेल र पासवर्ड मात्र भर्छ; वास्तविक प्रमाणीकरण सर्भरको /api/auth/login बाटै हुन्छ। गलत पोर्टल छान्दा सर्भरले अस्वीकार गर्छ।'
                  : '"Fill credentials" populates the form and still runs real server authentication via POST /api/auth/login. Trying the wrong portal tab is rejected server-side.'}
              </p>

              <div className="space-y-2.5">
                {DEMO_ACCOUNTS.map((acct) => (
                  <div
                    key={acct.id}
                    className="rounded-xl bg-white dark:bg-[#122333] border border-slate-200 dark:border-slate-700 p-3 flex flex-col gap-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-[#122F46] dark:text-white">
                          {isNe ? acct.labelNe : acct.labelEn}
                        </div>
                        <div className="text-[11px] font-mono text-slate-600 dark:text-slate-300 truncate">
                          {acct.email}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {isNe ? acct.noteNe : acct.noteEn}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => fillDemoAccount(acct)}
                        className="shrink-0 min-h-[38px] px-2.5 py-1.5 rounded-lg text-xs font-bold bg-[#006E64] hover:bg-[#005850] text-white cursor-pointer"
                      >
                        {isNe ? 'भर्नुहोस्' : 'Fill'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="text-[11px] text-slate-600 dark:text-slate-400 flex items-start gap-1.5 pt-1">
                <ShieldAlert className="w-4 h-4 shrink-0 text-amber-700 dark:text-[#FFB460] mt-0.5" aria-hidden="true" />
                <span>
                  {isNe
                    ? 'वास्तविक Supabase उत्पादन मोडमा यो डेमो प्यानल पूर्ण रूपमा लुक्छ।'
                    : 'This helper panel is strictly disabled in real Supabase production mode.'}
                </span>
              </div>
            </aside>
          )}
        </div>
      </main>
    </div>
  );
}
