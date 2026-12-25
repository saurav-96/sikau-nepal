'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Award,
  Camera,
  ChevronLeft,
  ChevronRight,
  CloudDownload,
  CloudOff,
  ExternalLink,
  Globe,
  HelpCircle,
  Home,
  LogOut,
  Moon,
  Printer,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Sun,
  User,
  Users,
  Wifi,
  Wrench,
} from 'lucide-react';
import { useAuth, useTheme } from '@/components/providers/AppProviders';
import { useI18n } from '@/lib/i18n';
import { StatusBanner } from '@/components/layout/StatusBanner';
import { useTeacherWorkspace } from '@/components/teacher/TeacherWorkspaceContext';

const BASE_PATH = (process.env.NEXT_PUBLIC_BASE_PATH || '').replace(/\/+$/, '');

const NAV_ITEMS = [
  { id: 'home', href: '/teacher/', icon: Home, en: 'Home', mobileEn: 'Home', ne: 'गृह', mobileNe: 'गृह' },
  { id: 'pulse', href: '/teacher/pulse/', icon: Camera, en: 'ClassPulse', mobileEn: 'Pulse', ne: 'क्लासपल्स', mobileNe: 'पल्स' },
  { id: 'sathi', href: '/teacher/sathi/', icon: Users, en: 'Sikau Sathi', mobileEn: 'Sathi', ne: 'सिकाऔँ साथी', mobileNe: 'साथी' },
  { id: 'passports', href: '/teacher/passports/', icon: Award, en: 'E-Passport', mobileEn: 'Passport', ne: 'ई-पासपोर्ट', mobileNe: 'पासपोर्ट' },
];

export default function TeacherNavShell({
  activeRoute = 'home',
  onNavigateEmbedded = null,
  children,
}) {
  const router = useRouter();
  const { user, authLoading, logout, demoMode } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { lang, toggleLang } = useI18n();
  const isNe = lang === 'ne';

  const {
    classes,
    selectedClassId,
    setSelectedClassId,
    loading,
    errorMsg,
    offline,
    embedded,
    hostSchoolId,
    schoolMismatch,
    resolveParentOrigin,
  } = useTeacherWorkspace();

  const [collapsedSidebar, setCollapsedSidebar] = useState(false);
  const [syncMenuOpen, setSyncMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [resettingDemo, setResettingDemo] = useState(false);
  const shellRef = useRef(null);

  // Close popovers on Escape
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setSyncMenuOpen(false);
        setAccountMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Emit resize height to approved parent ERP origin when embedded
  useEffect(() => {
    if (!embedded || typeof window === 'undefined' || window.parent === window) return;
    const targetOrigin = resolveParentOrigin();
    if (!targetOrigin) return;

    const sendHeight = () => {
      const h = Math.max(
        600,
        shellRef.current?.scrollHeight || document.documentElement.scrollHeight || 680
      );
      window.parent.postMessage({ type: 'sikau:resize', portal: 'teacher', height: h }, targetOrigin);
    };

    sendHeight();
    let observer = null;
    if (typeof ResizeObserver !== 'undefined' && shellRef.current) {
      observer = new ResizeObserver(() => sendHeight());
      observer.observe(shellRef.current);
    }
    const timer = setInterval(sendHeight, 1200);
    return () => {
      if (observer) observer.disconnect();
      clearInterval(timer);
    };
  }, [embedded, resolveParentOrigin, activeRoute, selectedClassId]);

  const handleResetDemo = async () => {
    if (!demoMode || resettingDemo) return;
    const ok = window.confirm(
      isNe
        ? 'के तपाईं सबै काल्पनिक डेमो डाटा सुरुको अवस्थामा फर्काउन चाहनुहुन्छ?'
        : 'Reset all fictional demo data back to its initial state?'
    );
    if (!ok) return;
    setResettingDemo(true);
    try {
      await fetch('/api/demo/reset', { method: 'POST', credentials: 'same-origin' });
      window.location.reload();
    } finally {
      setResettingDemo(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    router.push('/login/');
  };

  const handleStandaloneFallback = () => {
    const targetPath =
      activeRoute === 'pulse'
        ? '/teacher/pulse/'
        : activeRoute === 'sathi'
          ? '/teacher/sathi/'
          : activeRoute === 'passports'
            ? '/teacher/passports/'
            : '/teacher/';
    window.open(`${BASE_PATH}${targetPath}`, '_blank', 'noopener,noreferrer');
  };

  const pendingCount = offline?.pendingCount || 0;
  const conflictCount = offline?.conflicts?.length || 0;
  const isOnline = offline?.online ?? true;
  const syncLabel = !isOnline
    ? isNe
      ? 'अफलाइन'
      : 'Offline'
    : pendingCount > 0
      ? isNe
        ? `${pendingCount} सिङ्क बाँकी`
        : `${pendingCount} waiting`
      : isNe
        ? 'अनलाइन'
        : 'Online';

  // Gate unauthenticated / wrong-portal / mismatched-school states BEFORE rendering workspace
  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F8FA] dark:bg-[#0B1620] p-4">
        <StatusBanner variant="loading" title={isNe ? 'लोड हुँदैछ...' : 'Loading classroom workspace...'} />
      </div>
    );
  }

  if (!user || user.role !== 'teacher') {
    return (
      <div className="min-h-screen bg-[#F7F8FA] dark:bg-[#0B1620] p-4 sm:p-8 flex items-center justify-center">
        <div className="max-w-lg w-full space-y-4">
          <StatusBanner
            variant="forbidden"
            title={isNe ? 'शिक्षक प्रवेश आवश्यक छ' : 'Teacher sign-in required'}
            message={
              user && user.role !== 'teacher'
                ? isNe
                  ? `तपाईं ${user.role} खाताबाट लग-इन हुनुहुन्छ। शिक्षक पोर्टल प्रयोग गर्न शिक्षक खाताबाट साइन इन गर्नुहोस्।`
                  : `You are signed in as ${user.role}. Sign in with an approved teacher account to access this workspace.`
                : isNe
                  ? 'कक्षा जाँच र ई-पासपोर्ट प्रयोग गर्न कृपया शिक्षक खाताबाट साइन इन गर्नुहोस्।'
                  : 'Please sign in with your approved teacher account to open your classroom.'
            }
          />
          <div className="flex flex-wrap gap-2">
            <Link
              href="/login/?tab=teacher"
              className="inline-flex items-center justify-center min-h-[44px] px-5 rounded-xl bg-[#006E64] text-white font-bold text-sm no-underline"
            >
              {isNe ? 'शिक्षक साइन इन' : 'Sign in as Teacher'}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (schoolMismatch) {
    return (
      <div className="min-h-[380px] bg-[#F7F8FA] dark:bg-[#0B1620] p-6 flex items-center justify-center">
        <div className="max-w-lg w-full rounded-2xl border-2 border-red-300 dark:border-red-800 bg-white dark:bg-[#122333] p-6 space-y-4 shadow-sm">
          <div className="flex items-start gap-3">
            <ShieldAlert className="w-6 h-6 text-red-600 dark:text-red-400 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <h2 className="text-lg font-extrabold text-[#122F46] dark:text-white">
                {isNe ? 'यो खाता अर्को विद्यालयको हो' : 'This account belongs to another school'}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                {isNe
                  ? `तपाईं हाल ${user.schoolName || user.schoolId} को शिक्षकको रूपमा साइन इन हुनुहुन्छ, त्यसैले अर्को विद्यालय (${hostSchoolId}) को पोर्टल भित्र यो कार्यक्षेत्र देखाउन मिल्दैन।`
                  : `You are currently signed in to ${user.schoolName || user.schoolId}. For strict school data isolation, this account cannot be mounted inside a different school's ERP frame.`}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleLogout}
              className="min-h-[44px] px-4 rounded-xl bg-[#006E64] text-white text-sm font-bold cursor-pointer"
            >
              {isNe ? 'अर्को खाताबाट साइन इन गर्नुहोस्' : 'Switch account'}
            </button>
            <button
              type="button"
              onClick={handleStandaloneFallback}
              className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-600 text-sm font-bold cursor-pointer"
            >
              {isNe ? 'आफ्नो विद्यालयको एप खोल्नुहोस्' : 'Open your school workspace'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={shellRef}
      className={`${embedded ? 'min-h-[600px]' : 'min-h-screen pb-20 md:pb-0'} flex flex-col bg-[#F7F8FA] dark:bg-[#0B1620] text-[#102436] dark:text-[#F1F5F9]`}
    >
      {/* Slim Header */}
      {!embedded ? (
        <header className="sticky top-0 z-30 bg-[#122F46] text-white border-b border-white/10">
          <div className="max-w-7xl mx-auto px-3 sm:px-5 h-14 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <Link
                href="/teacher/"
                className="flex items-center gap-2 text-white no-underline shrink-0"
              >
                <img
                  src={`${BASE_PATH}/icons/sikau-icon.svg`}
                  alt=""
                  aria-hidden="true"
                  className="w-7 h-7 rounded-md shrink-0"
                />
                <span className="font-extrabold text-sm sm:text-base tracking-tight whitespace-nowrap">
                  {isNe ? 'सिकाऔँ नेपाल' : 'Sikau Nepal'}
                </span>
              </Link>

              {demoMode ? (
                <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#FFB460] text-[#122F46] whitespace-nowrap">
                  {isNe ? 'डेमो डाटा' : 'Demo data'}
                </span>
              ) : null}

              {classes.length > 0 ? (
                <label className="sr-only" htmlFor="teacher-header-class">
                  {isNe ? 'कक्षा छान्नुहोस्' : 'Select class'}
                </label>
              ) : null}
              {classes.length > 0 ? (
                <select
                  id="teacher-header-class"
                  value={selectedClassId}
                  onChange={(e) => setSelectedClassId(e.target.value)}
                  className="max-w-[145px] sm:max-w-[220px] min-h-[36px] rounded-lg bg-white/10 border border-white/20 px-2.5 text-xs sm:text-sm font-semibold text-white truncate"
                >
                  {classes.map((cls) => (
                    <option key={cls.id} value={cls.id} className="text-slate-900">
                      {cls.name}
                    </option>
                  ))}
                </select>
              ) : null}
            </div>

            <div className="flex items-center gap-1.5 shrink-0 relative">
              {/* Tappable compact Sync indicator */}
              <button
                type="button"
                onClick={() => {
                  setSyncMenuOpen((o) => !o);
                  setAccountMenuOpen(false);
                }}
                aria-expanded={syncMenuOpen}
                className={`inline-flex items-center gap-1.5 min-h-[36px] px-2.5 rounded-lg text-xs font-bold border cursor-pointer ${
                  !isOnline
                    ? 'bg-amber-500/20 border-amber-300/60 text-[#FFC47A]'
                    : pendingCount > 0 || conflictCount > 0
                      ? 'bg-amber-500/20 border-amber-300/60 text-[#FFB460]'
                      : 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`w-2 h-2 rounded-full ${
                    !isOnline
                      ? 'bg-amber-400'
                      : pendingCount > 0
                        ? 'bg-[#FFB460]'
                        : 'bg-emerald-400'
                  }`}
                />
                <span className="hidden xs:inline sm:inline whitespace-nowrap">{syncLabel}</span>
              </button>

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
                {theme === 'dark' ? (
                  <Sun className="w-4 h-4 text-[#FFB460]" aria-hidden="true" />
                ) : (
                  <Moon className="w-4 h-4" aria-hidden="true" />
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setAccountMenuOpen((o) => !o);
                  setSyncMenuOpen(false);
                }}
                aria-label={isNe ? 'खाता र उपकरण' : 'Account and tools'}
                aria-expanded={accountMenuOpen}
                className="inline-flex items-center gap-1.5 min-h-[36px] px-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold text-white cursor-pointer"
              >
                <User className="w-4 h-4" aria-hidden="true" />
                <span className="hidden lg:inline max-w-[110px] truncate">{user.fullName}</span>
              </button>

              {/* Sync Dropdown Popover */}
              {syncMenuOpen ? (
                <div
                  role="dialog"
                  aria-label={isNe ? 'सिङ्क विवरण' : 'Sync details'}
                  className="absolute right-0 top-12 w-72 sm:w-80 rounded-xl bg-white dark:bg-[#122333] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 shadow-xl p-4 space-y-3 z-50"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      {isNe ? 'अफलाइन र सिङ्क स्थिति' : 'Sync & Offline Status'}
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-[#006E64] dark:text-[#2AB3A6]">
                      {isOnline ? <Wifi className="w-3.5 h-3.5" /> : <CloudOff className="w-3.5 h-3.5" />}
                      {isOnline ? (isNe ? 'अनलाइन' : 'Online') : isNe ? 'अफलाइन' : 'Offline'}
                    </span>
                  </div>
                  <div className="text-xs space-y-1 text-slate-600 dark:text-slate-300">
                    <div>
                      <strong>{isNe ? 'सिङ्क हुन बाँकी परिवर्तनहरू:' : 'Changes waiting to sync:'}</strong>{' '}
                      {pendingCount}
                    </div>
                    <div>
                      <strong>{isNe ? 'पछिल्लो सिङ्क:' : 'Last sync:'}</strong>{' '}
                      {offline?.lastSyncAt
                        ? new Date(offline.lastSyncAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                        : isNe
                          ? 'अझै भएको छैन'
                          : 'Not synced yet'}
                    </div>
                    <div>
                      <strong>{isNe ? 'अफलाइन कक्षा प्याक:' : 'Offline lesson pack:'}</strong>{' '}
                      {offline?.packPrepared
                        ? offline?.packExpired
                          ? isNe
                            ? 'म्याद सकियो'
                            : 'Expired'
                          : isNe
                            ? 'तयार छ'
                            : 'Ready'
                        : isNe
                          ? 'तयार गरिएको छैन'
                          : 'Not prepared'}
                    </div>
                  </div>

                  {conflictCount > 0 ? (
                    <div className="rounded-lg bg-amber-50 dark:bg-amber-900/30 border border-amber-300 dark:border-amber-700 p-2.5 text-xs text-amber-950 dark:text-amber-100">
                      {isNe
                        ? `${conflictCount} सिङ्क द्वन्द्व समीक्षा गर्न आवश्यक छ।`
                        : `${conflictCount} sync conflict(s) need review.`}
                    </div>
                  ) : null}

                  <div className="flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => offline?.syncNow?.()}
                      disabled={!isOnline || offline?.syncStatus === 'syncing'}
                      className="w-full min-h-[40px] rounded-lg bg-[#006E64] text-white text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                      {offline?.syncStatus === 'syncing'
                        ? isNe
                          ? 'सिङ्क हुँदैछ...'
                          : 'Syncing...'
                        : isNe
                          ? 'अहिले सिङ्क / पुनःप्रयास गर्नुहोस्'
                          : 'Sync / Retry Now'}
                    </button>
                    <button
                      type="button"
                      onClick={() => offline?.preparePack?.()}
                      className="w-full min-h-[40px] rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <CloudDownload className="w-3.5 h-3.5" aria-hidden="true" />
                      {isNe ? 'अफलाइन प्याक तयार गर्नुहोस्' : 'Prepare Offline Pack'}
                    </button>
                  </div>
                </div>
              ) : null}

              {/* Account & Tools Popover */}
              {accountMenuOpen ? (
                <div
                  role="dialog"
                  aria-label={isNe ? 'खाता मेनु' : 'Account menu'}
                  className="absolute right-0 top-12 w-64 rounded-xl bg-white dark:bg-[#122333] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 shadow-xl p-3 space-y-2 z-50"
                >
                  <div className="px-2 py-1 border-b border-slate-200 dark:border-slate-700">
                    <div className="text-sm font-bold truncate">{user.fullName}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {user.schoolName}
                    </div>
                  </div>
                  <Link
                    href="/print/cards/"
                    onClick={() => setAccountMenuOpen(false)}
                    className="flex items-center gap-2 min-h-[40px] px-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold no-underline text-inherit"
                  >
                    <Printer className="w-4 h-4 text-[#006E64] dark:text-[#2AB3A6]" aria-hidden="true" />
                    {isNe ? 'कक्षा कार्ड र कार्यपत्र प्रिन्ट' : 'Print Cards & Worksheets'}
                  </Link>
                  <Link
                    href="/help/"
                    onClick={() => setAccountMenuOpen(false)}
                    className="flex items-center gap-2 min-h-[40px] px-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold no-underline text-inherit"
                  >
                    <HelpCircle className="w-4 h-4 text-[#006E64] dark:text-[#2AB3A6]" aria-hidden="true" />
                    {isNe ? 'सहायता र गाइड' : 'Help & Guide'}
                  </Link>
                  {demoMode ? (
                    <button
                      type="button"
                      onClick={handleResetDemo}
                      disabled={resettingDemo}
                      className="w-full flex items-center gap-2 min-h-[40px] px-2 rounded-lg hover:bg-amber-50 dark:hover:bg-amber-950/40 text-xs font-semibold text-amber-800 dark:text-[#FFC47A] cursor-pointer text-left"
                    >
                      <RotateCcw className="w-4 h-4" aria-hidden="true" />
                      {isNe ? 'डेमो डाटा रिसेट गर्नुहोस्' : 'Demo Tools: Reset Demo Data'}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full flex items-center gap-2 min-h-[40px] px-2 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40 text-xs font-bold text-red-700 dark:text-red-400 cursor-pointer text-left"
                  >
                    <LogOut className="w-4 h-4" aria-hidden="true" />
                    {isNe ? 'साइन आउट' : 'Sign out'}
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </header>
      ) : (
        /* Native Embedded Sub-Bar (no nested outer header or duplicate controls) */
        <div className="bg-white dark:bg-[#122333] border-b border-slate-200 dark:border-slate-700 px-3 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            {classes.length > 0 ? (
              <select
                aria-label={isNe ? 'कक्षा छान्नुहोस्' : 'Select class'}
                value={selectedClassId}
                onChange={(e) => setSelectedClassId(e.target.value)}
                className="min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0B1620] px-2.5 text-xs sm:text-sm font-bold text-[#122F46] dark:text-white"
              >
                {classes.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    {cls.name}
                  </option>
                ))}
              </select>
            ) : null}
            <nav aria-label={isNe ? 'सिकाऔँ नेपाल कार्यक्षेत्र' : 'Sikau workspace navigation'} className="flex flex-wrap items-center gap-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeRoute === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onNavigateEmbedded && onNavigateEmbedded(item.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-lg text-xs sm:text-sm font-bold cursor-pointer ${
                      active
                        ? 'bg-[#006E64] text-white'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{isNe ? item.ne : item.en}</span>
                  </button>
                );
              })}
            </nav>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
              <span
                aria-hidden="true"
                className={`w-2 h-2 rounded-full ${
                  !isOnline ? 'bg-amber-400' : pendingCount > 0 ? 'bg-[#FFB460]' : 'bg-emerald-500'
                }`}
              />
              {syncLabel}
            </span>
            <button
              type="button"
              onClick={handleStandaloneFallback}
              className="inline-flex items-center gap-1 min-h-[36px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-bold text-[#122F46] dark:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isNe ? 'सिकाऔँमा खोल्नुहोस्' : 'View in Sikau'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Body Layout: Desktop Collapsible Rail + Main Area */}
      <div className="flex-1 flex max-w-7xl w-full mx-auto">
        {!embedded ? (
          <aside
            aria-label={isNe ? 'शिक्षक नेभिगेसन' : 'Teacher navigation'}
            className={`hidden md:flex flex-col shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#122333] transition-[width] duration-150 ${
              collapsedSidebar ? 'w-16' : 'w-56'
            }`}
          >
            <div className="p-2.5 flex-1 flex flex-col gap-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeRoute === item.id;
                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className={`flex items-center gap-3 min-h-[44px] px-3 rounded-xl text-sm font-bold no-underline transition-colors ${
                      active
                        ? 'bg-[#006E64] text-white shadow-sm'
                        : 'text-[#122F46] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Icon className="w-5 h-5 shrink-0" aria-hidden="true" />
                    {!collapsedSidebar ? (
                      <span className="truncate">{isNe ? item.ne : item.en}</span>
                    ) : null}
                  </Link>
                );
              })}

              <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-700 space-y-1">
                <button
                  type="button"
                  onClick={() => setToolsOpen((o) => !o)}
                  aria-expanded={toolsOpen}
                  className="w-full flex items-center gap-3 min-h-[44px] px-3 rounded-xl text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer text-left"
                >
                  <Wrench className="w-5 h-5 shrink-0" aria-hidden="true" />
                  {!collapsedSidebar ? (
                    <span className="truncate">{isNe ? 'कक्षा उपकरण' : 'Class Tools'}</span>
                  ) : null}
                </button>
                {toolsOpen && !collapsedSidebar ? (
                  <div className="pl-4 space-y-1">
                    <Link
                      href="/print/cards/"
                      className="flex items-center gap-2 min-h-[38px] px-2.5 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 no-underline"
                    >
                      <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                      {isNe ? 'प्रिन्ट कार्ड र कार्यपत्र' : 'Print Cards & Sheets'}
                    </Link>
                    <button
                      type="button"
                      onClick={() => offline?.preparePack?.()}
                      className="w-full flex items-center gap-2 min-h-[38px] px-2.5 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer text-left"
                    >
                      <CloudDownload className="w-3.5 h-3.5" aria-hidden="true" />
                      {isNe ? 'अफलाइन प्याक डाउनलोड' : 'Offline Lesson Pack'}
                    </button>
                    {demoMode ? (
                      <button
                        type="button"
                        onClick={handleResetDemo}
                        className="w-full flex items-center gap-2 min-h-[38px] px-2.5 rounded-lg text-xs font-semibold text-amber-800 dark:text-[#FFC47A] hover:bg-amber-50 dark:hover:bg-amber-950/30 cursor-pointer text-left"
                      >
                        <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                        {isNe ? 'डेमो डाटा रिसेट' : 'Reset Demo Data'}
                      </button>
                    ) : null}
                  </div>
                ) : null}

                <Link
                  href="/help/"
                  className="flex items-center gap-3 min-h-[44px] px-3 rounded-xl text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 no-underline"
                >
                  <HelpCircle className="w-5 h-5 shrink-0" aria-hidden="true" />
                  {!collapsedSidebar ? (
                    <span className="truncate">{isNe ? 'सहायता' : 'Help'}</span>
                  ) : null}
                </Link>
              </div>
            </div>

            <div className="p-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setCollapsedSidebar((c) => !c)}
                aria-label={collapsedSidebar ? 'Expand sidebar' : 'Collapse sidebar'}
                className="w-full flex items-center justify-center min-h-[38px] rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 cursor-pointer"
              >
                {collapsedSidebar ? (
                  <ChevronRight className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </aside>
        ) : null}

        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 min-w-0 px-3 sm:px-6 py-4 sm:py-6 space-y-5 focus:outline-none"
        >
          {errorMsg ? (
            <StatusBanner variant="error" title={isNe ? 'सूचना' : 'Notice'} message={errorMsg} />
          ) : null}
          {offline?.packRevoked ? (
            <StatusBanner
              variant="forbidden"
              title={isNe ? 'पहुँच रद्द गरिएको छ' : 'Access revoked'}
              message={
                isNe
                  ? 'तपाईंको शिक्षक पहुँच रद्द भएकाले अफलाइन प्याक लक गरिएको छ।'
                  : 'Teacher access was revoked. Local offline packs have been locked.'
              }
            />
          ) : null}
          {!loading && classes.length === 0 ? (
            <StatusBanner
              variant="empty"
              title={isNe ? 'कुनै कक्षा तोकिएको छैन' : 'No assigned classes yet'}
              message={
                isNe
                  ? 'तपाईंको विद्यालय प्रशासकले कक्षा तोकेपछि यहाँ देखिनेछ।'
                  : 'Your school administrator has not assigned any classes to your account yet.'
              }
            />
          ) : (
            children
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      {!embedded ? (
        <nav
          aria-label={isNe ? 'मोबाइल नेभिगेसन' : 'Mobile navigation'}
          className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white dark:bg-[#122333] border-t border-slate-200 dark:border-slate-700 grid grid-cols-4 h-16 px-1"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeRoute === item.id;
            return (
              <Link
                key={item.id}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`flex flex-col items-center justify-center gap-0.5 rounded-lg text-[11px] font-bold no-underline ${
                  active
                    ? 'text-[#006E64] dark:text-[#2AB3A6] bg-[#006E64]/10 dark:bg-[#2AB3A6]/15'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Icon className="w-5 h-5" aria-hidden="true" />
                <span className="truncate max-w-[76px]">
                  {isNe ? item.mobileNe : item.mobileEn}
                </span>
              </Link>
            );
          })}
        </nav>
      ) : null}
    </div>
  );
}
