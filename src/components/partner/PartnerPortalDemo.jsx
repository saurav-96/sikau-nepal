'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  BookOpen,
  Building2,
  Calendar,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  CreditCard,
  ExternalLink,
  Globe,
  LayoutDashboard,
  Maximize2,
  Minimize2,
  Moon,
  Settings,
  ShieldAlert,
  Sparkles,
  Sun,
  User,
} from 'lucide-react';
import { useAuth, useTheme } from '@/components/providers/AppProviders';
import { useI18n } from '@/lib/i18n';

const BASE_PATH = (process.env.NEXT_PUBLIC_BASE_PATH || '').replace(/\/+$/, '');
const IS_STATIC_PAGES = process.env.NEXT_PUBLIC_STATIC_PAGES === 'true';

const PARTNER_SCHOOLS = [
  {
    id: 'school-a',
    key: 'janata',
    nameEn: 'Janata Secondary School ERP',
    nameNe: 'जनता माध्यमिक विद्यालय ERP',
    location: 'Ward 4, Lalitpur',
  },
  {
    id: 'school-b',
    key: 'himalaya',
    nameEn: 'Himalaya Model School ERP',
    nameNe: 'हिमालय मोडेल स्कूल ERP',
    location: 'Ward 2, Pokhara',
  },
];

export default function PartnerPortalDemo() {
  const router = useRouter();
  const { user, loading: authLoading, logout, demoMode } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { lang, toggleLang } = useI18n();
  const isNe = lang === 'ne';

  const [selectedHostSchoolId, setSelectedHostSchoolId] = useState('school-a');
  const [erpSection, setErpSection] = useState('sikau'); // dashboard | attendance | homework | exam | fees | sikau | settings
  const [iframeHeight, setIframeHeight] = useState(760);
  const [fullScreen, setFullScreen] = useState(false);
  const [showGuide, setShowGuide] = useState(true);
  const [showDevDetails, setShowDevDetails] = useState(false);
  const [lastPostMsg, setLastPostMsg] = useState('');
  const [standaloneUrl, setStandaloneUrl] = useState('/teacher/passports/?learnerId=learner-asha');
  const iframeRef = useRef(null);

  // Align initial ERP host with signed-in user's school if no mismatch test is selected yet
  useEffect(() => {
    if (user?.schoolId && PARTNER_SCHOOLS.some((s) => s.id === user.schoolId)) {
      setSelectedHostSchoolId(user.schoolId);
    }
  }, [user?.schoolId]);

  const activeHost =
    PARTNER_SCHOOLS.find((s) => s.id === selectedHostSchoolId) || PARTNER_SCHOOLS[0];

  const isSchoolMismatch = Boolean(
    user && user.schoolId && String(user.schoolId) !== String(activeHost.id)
  );

  // Build iframe src strictly only when authenticated, matched school, and Sikau tab active
  const embedSrc =
    user && !isSchoolMismatch && erpSection === 'sikau'
      ? `${BASE_PATH}/embed/teacher/?hostSchoolId=${encodeURIComponent(activeHost.id)}&view=home`
      : null;

  useEffect(() => {
    const handleMessage = (event) => {
      if (typeof window === 'undefined' || event.origin !== window.location.origin) {
        return;
      }
      const data = event.data;
      if (!data || typeof data !== 'object' || typeof data.type !== 'string') return;
      if (data.type === 'sikau:resize' && Number.isFinite(Number(data.height))) {
        const clamped = Math.max(600, Math.min(2200, Math.round(Number(data.height)) + 16));
        setIframeHeight(clamped);
        setLastPostMsg(`sikau:resize (${clamped}px)`);
      } else if (data.type === 'sikau:open-standalone' && typeof data.url === 'string') {
        if (data.url.startsWith('/') && !data.url.startsWith('//')) {
          setStandaloneUrl(data.url);
        }
        setLastPostMsg(`sikau:open-standalone`);
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  const sidebarItems = [
    { id: 'dashboard', icon: LayoutDashboard, en: 'Dashboard', ne: 'ड्यासबोर्ड' },
    { id: 'attendance', icon: ClipboardCheck, en: 'Attendance', ne: 'हाजिरी' },
    { id: 'homework', icon: BookOpen, en: 'Homework', ne: 'गृहकार्य' },
    { id: 'exam', icon: Calendar, en: 'Examination', ne: 'परीक्षा' },
    { id: 'fees', icon: CreditCard, en: 'Fees', ne: 'शुल्क' },
    { id: 'sikau', icon: Sparkles, en: 'Sikau Nepal', ne: 'सिकाऔँ नेपाल', highlight: true },
    { id: 'settings', icon: Settings, en: 'Settings', ne: 'सेटिङ' },
  ];

  const handleSwitchHostToUsersSchool = () => {
    if (user?.schoolId && PARTNER_SCHOOLS.some((s) => s.id === user.schoolId)) {
      setSelectedHostSchoolId(user.schoolId);
    }
  };

  const handleSwitchAccount = async () => {
    await logout();
    router.push('/login/?tab=teacher');
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F8FA] dark:bg-[#0B1620] text-[#102436] dark:text-[#F1F5F9]">
      {/* Single Native Partner School ERP Top Bar (NO outer Sikau header or duplicate controls) */}
      <header className="bg-[#122F46] text-white border-b border-white/10">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <Building2 className="w-5 h-5 text-[#FFB460] shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <div className="font-extrabold text-sm sm:text-base truncate">
                {isNe ? activeHost.nameNe : activeHost.nameEn}
              </div>
              <div className="text-[11px] text-white/75 truncate hidden sm:block">
                {activeHost.location} · {isNe ? 'साझेदार विद्यालय ERP' : 'Partner School Portal'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <select
              aria-label={isNe ? 'साझेदार विद्यालय' : 'Partner school portal'}
              value={selectedHostSchoolId}
              onChange={(e) => setSelectedHostSchoolId(e.target.value)}
              className="max-w-[140px] sm:max-w-[200px] min-h-[36px] rounded-lg bg-white/10 border border-white/20 px-2 text-xs font-bold text-white"
            >
              {PARTNER_SCHOOLS.map((s) => (
                <option key={s.id} value={s.id} className="text-slate-900">
                  {isNe ? s.nameNe : s.nameEn}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={toggleLang}
              aria-label={isNe ? 'Switch to English' : 'नेपालीमा बदल्नुहोस्'}
              className="inline-flex items-center gap-1 min-h-[36px] px-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold text-white cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isNe ? 'EN' : 'नेपाली'}</span>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              className="inline-flex items-center justify-center min-h-[36px] min-w-[36px] rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4 text-[#FFB460]" /> : <Moon className="w-4 h-4" />}
            </button>

            {user ? (
              <Link
                href="/teacher/passports/?learnerId=learner-asha"
                className="hidden sm:inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg bg-[#006E64] hover:bg-[#005850] text-white text-xs font-bold no-underline"
              >
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                {isNe ? 'सिकाऔँमा त्यही रेकर्ड हेर्नुहोस्' : 'View same record in Sikau'}
              </Link>
            ) : (
              <Link
                href="/login/?tab=teacher"
                className="inline-flex items-center gap-1 min-h-[36px] px-3 rounded-lg bg-[#FFB460] text-[#122F46] text-xs font-extrabold no-underline"
              >
                <User className="w-3.5 h-3.5" aria-hidden="true" />
                {isNe ? 'साइन इन' : 'Sign in'}
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Main Partner Layout: Sidebar + Native Content */}
      <div className="flex-1 flex flex-col md:flex-row max-w-7xl w-full mx-auto">
        {/* Partner ERP Sidebar */}
        <aside
          aria-label={isNe ? 'विद्यालय ERP मेनु' : 'Partner ERP navigation'}
          className="md:w-56 shrink-0 border-b md:border-b-0 md:border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#122333] p-2.5"
        >
          <div className="flex md:flex-col gap-1 overflow-x-auto md:overflow-visible pb-1 md:pb-0">
            {sidebarItems.map((item) => {
              const Icon = item.icon;
              const active = erpSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setErpSection(item.id)}
                  className={`shrink-0 flex items-center gap-2.5 min-h-[42px] px-3 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap cursor-pointer transition-colors ${
                    active
                      ? item.highlight
                        ? 'bg-[#006E64] text-white'
                        : 'bg-[#122F46] text-white'
                      : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{isNe ? item.ne : item.en}</span>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Main ERP Workspace Area */}
        <main id="main-content" className="flex-1 min-w-0 p-3 sm:p-5 space-y-4">
          {erpSection === 'sikau' ? (
            <>
              {/* 30-second Judge Walkthrough Strip + Honest Storage Disclosure */}
              {showGuide ? (
                <div className="rounded-2xl border border-[#006E64]/30 bg-white dark:bg-[#122333] p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs sm:text-sm font-extrabold text-[#122F46] dark:text-white">
                      {isNe
                        ? '३०-सेकेन्ड एकीकरण परीक्षण (काल्पनिक डेमो)'
                        : '30-Second Integration Walkthrough (Fictional Demo)'}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 dark:bg-amber-900/40 text-amber-900 dark:text-[#FFC47A]">
                        {IS_STATIC_PAGES
                          ? isNe
                            ? 'स्थानीय ब्राउजर सिमुलेसन (localStorage)'
                            : 'Simulated shared store (same-browser localStorage)'
                          : demoMode
                            ? isNe
                              ? 'स्थानीय डेमो भण्डारण'
                              : 'Shared local demo store'
                            : isNe
                              ? 'सर्भर-प्रमाणित डाटाबेस'
                              : 'Server-verified database'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowGuide(false)}
                        className="text-xs font-bold text-slate-500 hover:underline cursor-pointer"
                      >
                        {isNe ? 'लुकाउनुहोस्' : 'Hide'}
                      </button>
                    </div>
                  </div>
                  <ol className="text-xs text-slate-600 dark:text-slate-300 grid grid-cols-1 md:grid-cols-3 gap-2">
                    <li className="rounded-lg bg-slate-50 dark:bg-[#0B1620] px-3 py-2">
                      <strong>1.</strong>{' '}
                      {isNe
                        ? 'तल सिकाऔँ ट्याबमा आशा तामाङको ई-पासपोर्ट खोल्नुहोस्।'
                        : "Open Asha Tamang's E-Passport inside the embedded workspace below."}
                    </li>
                    <li className="rounded-lg bg-slate-50 dark:bg-[#0B1620] px-3 py-2">
                      <strong>2.</strong>{' '}
                      {isNe
                        ? '"समीक्षा थप्नुहोस्" थिची अर्को अभ्यास कदम सुरक्षित गर्नुहोस्।'
                        : 'Click Add Review, update her next step, and save.'}
                    </li>
                    <li className="rounded-lg bg-slate-50 dark:bg-[#0B1620] px-3 py-2">
                      <strong>3.</strong>{' '}
                      <Link
                        href={standaloneUrl}
                        className="font-bold text-[#006E64] dark:text-[#2AB3A6] underline"
                      >
                        {isNe ? 'सिकाऔँमा त्यही रेकर्ड हेर्नुहोस् →' : 'View same record in Sikau →'}
                      </Link>
                    </li>
                  </ol>
                </div>
              ) : null}

              {/* Strict School Identity Check BEFORE mounting embed */}
              {authLoading ? (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#122333] p-8 text-center text-sm">
                  {isNe ? 'पहुँच जाँच हुँदैछ...' : 'Verifying school membership...'}
                </div>
              ) : !user ? (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#122333] p-6 sm:p-8 space-y-3">
                  <h2 className="text-lg font-extrabold text-[#122F46] dark:text-white">
                    {isNe
                      ? `${activeHost.nameNe} भित्र सिकाऔँ नेपाल खोल्न साइन इन गर्नुहोस्`
                      : `Sign in to open Sikau Nepal inside ${activeHost.nameEn}`}
                  </h2>
                  <p className="text-sm text-slate-600 dark:text-slate-300">
                    {isNe
                      ? 'शिक्षक खाताको विद्यालय र यो साझेदार पोर्टलको विद्यालय मिलेपछि मात्र कार्यक्षेत्र खुल्छ।'
                      : 'We verify your authenticated school membership before mounting the embedded classroom workspace.'}
                  </p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Link
                      href="/login/?tab=teacher"
                      className="inline-flex items-center min-h-[44px] px-5 rounded-xl bg-[#006E64] text-white text-sm font-bold no-underline"
                    >
                      {isNe ? 'शिक्षक साइन इन' : 'Sign in as Teacher'}
                    </Link>
                    <Link
                      href="/"
                      className="inline-flex items-center min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-600 text-sm font-bold no-underline text-inherit"
                    >
                      {isNe ? 'गृहपृष्ठ' : 'Back to Home'}
                    </Link>
                  </div>
                </div>
              ) : isSchoolMismatch ? (
                <div
                  role="alert"
                  className="rounded-2xl border-2 border-red-300 dark:border-red-800 bg-white dark:bg-[#122333] p-6 space-y-4"
                >
                  <div className="flex items-start gap-3">
                    <ShieldAlert className="w-6 h-6 text-red-600 dark:text-red-400 shrink-0 mt-0.5" aria-hidden="true" />
                    <div className="space-y-1">
                      <h2 className="text-lg font-extrabold text-[#122F46] dark:text-white">
                        {isNe ? 'यो खाता अर्को विद्यालयको हो' : 'This account belongs to another school'}
                      </h2>
                      <p className="text-sm text-slate-600 dark:text-slate-300">
                        {isNe
                          ? `तपाईं "${user.schoolName}" को शिक्षकको रूपमा साइन इन हुनुहुन्छ, तर अहिले "${activeHost.nameNe}" छानिएको छ। विद्यालयको डाटा अलग राख्न यो एम्बेड रोकिएको छ।`
                          : `You are signed in to "${user.schoolName}", while "${activeHost.nameEn}" is selected. To protect school isolation, the embedded workspace has been unmounted.`}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleSwitchHostToUsersSchool}
                      className="min-h-[44px] px-4 rounded-xl bg-[#006E64] text-white text-sm font-bold cursor-pointer"
                    >
                      {isNe
                        ? `${user.schoolName} पोर्टलमा फर्कनुहोस्`
                        : `Switch to ${user.schoolName} ERP`}
                    </button>
                    <button
                      type="button"
                      onClick={handleSwitchAccount}
                      className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-600 text-sm font-bold cursor-pointer"
                    >
                      {isNe ? 'खाता बदल्नुहोस्' : 'Switch account'}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  {/* Single Embedded Frame (no duplicate header, single scroll owner) */}
                  <div
                    className={`rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#122333] overflow-hidden ${
                      fullScreen ? 'fixed inset-2 z-50 shadow-2xl flex flex-col' : ''
                    }`}
                  >
                    <div className="px-3.5 py-2 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2 bg-slate-50 dark:bg-[#0F2130]">
                      <span className="text-xs font-bold text-[#006E64] dark:text-[#2AB3A6]">
                        {isNe ? 'सिकाऔँ नेपाल · कक्षा सिकाइ' : 'Classroom Learning · Powered by Sikau Nepal'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setFullScreen((f) => !f)}
                        className="inline-flex items-center gap-1 text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-[#006E64] cursor-pointer"
                      >
                        {fullScreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                        {fullScreen ? (isNe ? 'सामान्य' : 'Exit Fullscreen') : isNe ? 'पूरा स्क्रिन' : 'Fullscreen'}
                      </button>
                    </div>

                    <iframe
                      ref={iframeRef}
                      src={embedSrc}
                      title="Sikau Nepal Embedded Classroom Workspace"
                      allow="camera"
                      style={{ height: fullScreen ? '100%' : `${iframeHeight}px` }}
                      className="w-full border-0 bg-white dark:bg-[#0B1620]"
                    />
                  </div>

                  {/* Collapsed Technical Integration Details (off judge screen by default) */}
                  <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#122333]">
                    <button
                      type="button"
                      onClick={() => setShowDevDetails((d) => !d)}
                      aria-expanded={showDevDetails}
                      className="w-full px-4 py-2.5 flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
                    >
                      <span>{isNe ? 'प्राविधिक एकीकरण विवरण (विकासकर्ताका लागि)' : 'Integration details (CSP, origin & postMessage)'}</span>
                      {showDevDetails ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>
                    {showDevDetails ? (
                      <div className="px-4 pb-3 pt-1 border-t border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 space-y-1 font-mono">
                        <div>iframe src: {embedSrc}</div>
                        <div>CSP: frame-ancestors &apos;self&apos; + SIKAU_ALLOWED_EMBED_ORIGINS</div>
                        <div>Last postMessage: {lastPostMsg || 'none yet'}</div>
                      </div>
                    ) : null}
                  </div>
                </div>
              )}
            </>
          ) : (
            /* Minimal working sample views for Partner ERP non-Sikau tabs */
            <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#122333] p-6 space-y-3">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {isNe ? activeHost.nameNe : activeHost.nameEn}
              </div>
              <h2 className="text-lg font-extrabold text-[#122F46] dark:text-white capitalize">
                {sidebarItems.find((i) => i.id === erpSection)?.[isNe ? 'ne' : 'en']}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                {isNe
                  ? 'यो साझेदार विद्यालयको विद्यमान ERP मोड्युलको नमुना हो। सिकाऔँ नेपाल प्रयोग गर्न देब्रे मेनुमा "सिकाऔँ नेपाल" छान्नुहोस्।'
                  : 'Sample partner ERP module (fees, attendance, and timetable remain in the school’s existing ERP). Select Sikau Nepal in the sidebar to open the embedded classroom workspace.'}
              </p>
              <button
                type="button"
                onClick={() => setErpSection('sikau')}
                className="min-h-[42px] px-4 rounded-xl bg-[#006E64] text-white text-xs sm:text-sm font-bold cursor-pointer"
              >
                {isNe ? 'सिकाऔँ नेपाल खोल्नुहोस्' : 'Open Sikau Nepal'}
              </button>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
