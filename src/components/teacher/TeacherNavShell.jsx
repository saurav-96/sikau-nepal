'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Award,
  BarChart3,
  BookOpen,
  Camera,
  ChevronLeft,
  ChevronRight,
  CloudDownload,
  CloudOff,
  ExternalLink,
  Globe,
  GraduationCap,
  HelpCircle,
  Home,
  LogOut,
  Moon,
  RefreshCw,
  Settings,
  ShieldAlert,
  Sun,
  User,
  Users,
  Wifi,
} from 'lucide-react';
import { useAuth, useTheme } from '@/components/providers/AppProviders';
import { useI18n } from '@/lib/i18n';
import { StatusBanner } from '@/components/layout/StatusBanner';
import { useTeacherWorkspace } from '@/components/teacher/TeacherWorkspaceContext';

const BASE_PATH = (process.env.NEXT_PUBLIC_BASE_PATH || '').replace(/\/+$/, '');

const SIDEBAR_ITEMS = [
  { id: 'home', href: '/teacher/', icon: Home, en: 'Dashboard', ne: 'गृहपृष्ठ' },
  { id: 'pulse', href: '/teacher/pulse/', icon: Camera, en: 'ClassPulse', ne: 'क्लासपल्स' },
  { id: 'sathi', href: '/teacher/sathi/', icon: Users, en: 'Sikau Sathi', ne: 'सिकाऔँ साथी' },
  { id: 'passports', href: '/teacher/passports/', icon: Award, en: 'E-Passport', ne: 'ई-पासपोर्ट' },
  { id: 'classes', href: '/teacher/classes/', icon: BookOpen, en: 'My Classes', ne: 'मेरा कक्षाहरू' },
  { id: 'reports', href: '/teacher/reports/', icon: BarChart3, en: 'Reports', ne: 'प्रतिवेदन' },
  { id: 'settings', href: '/teacher/settings/', icon: Settings, en: 'Settings', ne: 'सेटिङ' },
];

const MOBILE_NAV_ITEMS = [
  { id: 'home', href: '/teacher/', icon: Home, en: 'Home', ne: 'गृह' },
  { id: 'pulse', href: '/teacher/pulse/', icon: Camera, en: 'ClassPulse', ne: 'पल्स' },
  { id: 'sathi', href: '/teacher/sathi/', icon: Users, en: 'Sathi', ne: 'साथी' },
  { id: 'passports', href: '/teacher/passports/', icon: Award, en: 'Passport', ne: 'पासपोर्ट' },
];

export default function TeacherNavShell({
  activeRoute = 'home',
  onNavigateEmbedded = null,
  children,
}) {
  const router = useRouter();
  const { user, authLoading, logout, demoMode } = useAuth();
  const { theme, toggleTheme, mounted } = useTheme();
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
  const shellRef = useRef(null);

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

  const handleLogout = async () => {
    await logout();
    router.push('/login/');
  };

  const handleStandaloneFallback = () => {
    const routeMap = {
      pulse: '/teacher/pulse/',
      sathi: '/teacher/sathi/',
      passports: '/teacher/passports/',
      classes: '/teacher/classes/',
      reports: '/teacher/reports/',
      settings: '/teacher/settings/',
    };
    const targetPath = routeMap[activeRoute] || '/teacher/';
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

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F8FF] dark:bg-[#080B27] p-4">
        <StatusBanner variant="loading" title={isNe ? 'लोड हुँदैछ...' : 'Loading classroom workspace...'} />
      </div>
    );
  }

  if (!user || user.role !== 'teacher') {
    return (
      <div className="min-h-screen bg-[#F7F8FF] dark:bg-[#080B27] p-4 sm:p-8 flex items-center justify-center">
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
              className="inline-flex items-center justify-center min-h-[44px] px-5 rounded-xl bg-gradient-to-r from-[#9333EA] via-[#4F46E5] to-[#2563EB] text-white font-bold text-sm no-underline"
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
      <div className="min-h-[380px] bg-[#F7F8FF] dark:bg-[#080B27] p-6 flex items-center justify-center">
        <div className="max-w-lg w-full rounded-2xl border-2 border-red-300 dark:border-red-800 bg-white dark:bg-[#111638] p-6 space-y-4 shadow-sm">
          <div className="flex items-start gap-3">
            <ShieldAlert className="w-6 h-6 text-red-600 dark:text-[#F87171] shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <h2 className="text-lg font-extrabold text-[#161736] dark:text-white">
                {isNe ? 'यो खाता अर्को विद्यालयको हो' : 'This account belongs to another school'}
              </h2>
              <p className="text-sm text-[#59627A] dark:text-[#B8C1E0] mt-1">
                {isNe
                  ? `तपाईं हाल ${user.schoolName || user.schoolId} को शिक्षकको रूपमा साइन इन हुनुहुन्छ, त्यसैले अर्को विद्यालय (${hostSchoolId}) भित्र देखाउन मिल्दैन।`
                  : `You are signed in to ${user.schoolName || user.schoolId}. For strict school data isolation, this account cannot be mounted inside another school's portal.`}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleLogout}
              className="min-h-[44px] px-4 rounded-xl bg-gradient-to-r from-[#9333EA] via-[#4F46E5] to-[#2563EB] text-white text-sm font-bold cursor-pointer"
            >
              {isNe ? 'अर्को खाताबाट साइन इन गर्नुहोस्' : 'Switch account'}
            </button>
            <button
              type="button"
              onClick={handleStandaloneFallback}
              className="min-h-[44px] px-4 rounded-xl border border-[#E2E6F8] dark:border-[#252E63] text-sm font-bold cursor-pointer"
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
      className={`${embedded ? 'min-h-[600px]' : 'min-h-screen pb-20 md:pb-0'} flex flex-col bg-[#F7F8FF] dark:bg-[#080B27] text-[#161736] dark:text-white`}
    >
      {/* Top Navigation */}
      {!embedded ? (
        <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#0D1235]/95 backdrop-blur-md border-b border-[#E2E6F8] dark:border-[#252E63]">
          <div className="max-w-7xl mx-auto px-3 sm:px-5 py-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            {/* Row 1 on mobile: Brand + Actions */}
            <div className="flex items-center justify-between gap-2 min-w-0 sm:flex-1">
              <div className="flex items-center gap-2.5 min-w-0">
                <Link
                  href="/teacher/"
                  className="flex items-center gap-2 text-[#161736] dark:text-white no-underline shrink-0"
                >
                  <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#9333EA] via-[#4F46E5] to-[#2563EB] flex items-center justify-center shadow-xs shrink-0">
                    <GraduationCap className="w-4 h-4 text-white" aria-hidden="true" />
                  </span>
                  <span className="font-extrabold text-sm sm:text-base tracking-tight whitespace-nowrap">
                    {isNe ? 'सिकाऔँ नेपाल' : 'Sikau Nepal'}
                  </span>
                </Link>

                {demoMode ? (
                  <span className="hidden lg:inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#6941D9]/10 dark:bg-[#8B5CF6]/20 text-[#6941D9] dark:text-[#C4B5FD] whitespace-nowrap">
                    {isNe ? 'नमुना डेटा' : 'Sample data'}
                  </span>
                ) : null}

                {classes.length > 0 ? (
                  <div className="hidden sm:block">
                    <label className="sr-only" htmlFor="teacher-header-class">
                      {isNe ? 'कक्षा छान्नुहोस्' : 'Select class'}
                    </label>
                    <select
                      id="teacher-header-class"
                      value={selectedClassId}
                      onChange={(e) => setSelectedClassId(e.target.value)}
                      className="max-w-[230px] h-[38px] py-1.5 leading-snug rounded-xl bg-[#F7F8FF] dark:bg-[#111638] border border-[#E2E6F8] dark:border-[#252E63] px-3 text-xs sm:text-sm font-bold text-[#161736] dark:text-white truncate"
                    >
                      {classes.map((cls) => (
                        <option key={cls.id} value={cls.id}>
                          {cls.name}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : null}
              </div>

              <div className="flex items-center gap-1.5 shrink-0 relative">
                {/* Compact Online/Sync Pill */}
                <button
                  type="button"
                  onClick={() => {
                    setSyncMenuOpen((o) => !o);
                    setAccountMenuOpen(false);
                  }}
                  aria-expanded={syncMenuOpen}
                  aria-label={isNe ? 'अफलाइन र सिङ्क स्थिति' : 'Sync status'}
                  className={`inline-flex items-center gap-1.5 min-h-[38px] px-2.5 rounded-xl text-xs font-bold border cursor-pointer ${
                    !isOnline
                      ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700 text-amber-900 dark:text-[#FBBF24]'
                      : pendingCount > 0 || conflictCount > 0
                        ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700 text-amber-900 dark:text-[#FBBF24]'
                        : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-[#34D399]'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`w-2 h-2 rounded-full ${
                      !isOnline ? 'bg-amber-500' : pendingCount > 0 ? 'bg-amber-500' : 'bg-[#34D399]'
                    }`}
                  />
                  <span className="hidden xs:inline sm:inline whitespace-nowrap">{syncLabel}</span>
                </button>

                <button
                  type="button"
                  onClick={toggleLang}
                  aria-label={isNe ? 'Switch to English' : 'नेपालीमा बदल्नुहोस्'}
                  className="inline-flex items-center gap-1 min-h-[38px] px-2.5 rounded-xl border border-[#E2E6F8] dark:border-[#252E63] bg-[#F7F8FF] dark:bg-[#111638] text-xs font-bold cursor-pointer"
                >
                  <Globe className="w-3.5 h-3.5 text-[#6941D9] dark:text-[#22D3EE]" aria-hidden="true" />
                  <span>{isNe ? 'EN' : 'नेपाली'}</span>
                </button>

                <button
                  type="button"
                  onClick={toggleTheme}
                  aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
                  className="inline-flex items-center justify-center min-h-[38px] min-w-[38px] rounded-xl border border-[#E2E6F8] dark:border-[#252E63] bg-[#F7F8FF] dark:bg-[#111638] cursor-pointer"
                >
                  {mounted && theme === 'dark' ? (
                    <Sun className="w-4 h-4 text-[#FBBF24]" aria-hidden="true" />
                  ) : (
                    <Moon className="w-4 h-4 text-[#6941D9]" aria-hidden="true" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setAccountMenuOpen((o) => !o);
                    setSyncMenuOpen(false);
                  }}
                  aria-label={isNe ? 'शिक्षक प्रोफाइल' : 'Teacher profile'}
                  aria-expanded={accountMenuOpen}
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-2.5 rounded-xl border border-[#E2E6F8] dark:border-[#252E63] bg-[#F7F8FF] dark:bg-[#111638] text-xs font-bold cursor-pointer"
                >
                  <User className="w-4 h-4 text-[#6941D9] dark:text-[#8B5CF6]" aria-hidden="true" />
                  <span className="hidden lg:inline max-w-[120px] truncate">{user.fullName}</span>
                </button>

                {/* Sync Dropdown Popover */}
                {syncMenuOpen ? (
                  <div
                    role="dialog"
                    aria-label={isNe ? 'सिङ्क विवरण' : 'Sync details'}
                    className="absolute right-0 top-12 w-72 sm:w-80 rounded-2xl bg-white dark:bg-[#111638] text-[#161736] dark:text-white border border-[#E2E6F8] dark:border-[#252E63] shadow-xl p-4 space-y-3 z-50"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold uppercase tracking-wider text-[#59627A] dark:text-[#B8C1E0]">
                        {isNe ? 'अफलाइन र सिङ्क स्थिति' : 'Sync & Offline Status'}
                      </span>
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-[#6941D9] dark:text-[#22D3EE]">
                        {isOnline ? <Wifi className="w-3.5 h-3.5" /> : <CloudOff className="w-3.5 h-3.5" />}
                        {isOnline ? (isNe ? 'अनलाइन' : 'Online') : isNe ? 'अफलाइन' : 'Offline'}
                      </span>
                    </div>
                    <div className="text-xs space-y-1 text-[#59627A] dark:text-[#B8C1E0]">
                      <div>
                        <strong className="text-[#161736] dark:text-white">
                          {isNe ? 'सिङ्क हुन बाँकी परिवर्तनहरू:' : 'Changes waiting to sync:'}
                        </strong>{' '}
                        {pendingCount}
                      </div>
                      <div>
                        <strong className="text-[#161736] dark:text-white">
                          {isNe ? 'पछिल्लो सिङ्क:' : 'Last sync:'}
                        </strong>{' '}
                        {offline?.lastSyncAt
                          ? new Date(offline.lastSyncAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                          : isNe
                            ? 'अझै भएको छैन'
                            : 'Not synced yet'}
                      </div>
                      <div>
                        <strong className="text-[#161736] dark:text-white">
                          {isNe ? 'अफलाइन कक्षा प्याक:' : 'Offline lesson pack:'}
                        </strong>{' '}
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
                      <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 p-2.5 text-xs text-amber-950 dark:text-[#FBBF24]">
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
                        className="w-full min-h-[40px] rounded-xl bg-gradient-to-r from-[#9333EA] via-[#4F46E5] to-[#2563EB] text-white text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                        {offline?.syncStatus === 'syncing'
                          ? isNe
                            ? 'सिङ्क हुँदैछ...'
                            : 'Syncing...'
                          : isNe
                            ? 'अहिले सिङ्क गर्नुहोस्'
                            : 'Sync / Retry Now'}
                      </button>
                      <button
                        type="button"
                        onClick={() => offline?.preparePack?.()}
                        className="w-full min-h-[40px] rounded-xl border border-[#E2E6F8] dark:border-[#252E63] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <CloudDownload className="w-3.5 h-3.5" aria-hidden="true" />
                        {isNe ? 'अफलाइन प्याक तयार गर्नुहोस्' : 'Prepare Offline Pack'}
                      </button>
                    </div>
                  </div>
                ) : null}

                {/* Account Dropdown Popover */}
                {accountMenuOpen ? (
                  <div
                    role="dialog"
                    aria-label={isNe ? 'खाता मेनु' : 'Account menu'}
                    className="absolute right-0 top-12 w-64 rounded-2xl bg-white dark:bg-[#111638] text-[#161736] dark:text-white border border-[#E2E6F8] dark:border-[#252E63] shadow-xl p-3 space-y-1.5 z-50"
                  >
                    <div className="px-2 py-1.5 border-b border-[#E2E6F8] dark:border-[#252E63]">
                      <div className="text-sm font-bold truncate">{user.fullName}</div>
                      <div className="text-xs text-[#59627A] dark:text-[#B8C1E0] truncate">
                        {user.schoolName}
                      </div>
                    </div>
                    <Link
                      href="/teacher/classes/"
                      onClick={() => setAccountMenuOpen(false)}
                      className="flex items-center gap-2 min-h-[38px] px-2 rounded-xl hover:bg-[#F7F8FF] dark:hover:bg-[#18204D] text-xs font-semibold no-underline text-inherit"
                    >
                      <BookOpen className="w-4 h-4 text-[#6941D9] dark:text-[#8B5CF6]" aria-hidden="true" />
                      {isNe ? 'मेरा कक्षाहरू' : 'My Classes'}
                    </Link>
                    <Link
                      href="/teacher/reports/"
                      onClick={() => setAccountMenuOpen(false)}
                      className="flex items-center gap-2 min-h-[38px] px-2 rounded-xl hover:bg-[#F7F8FF] dark:hover:bg-[#18204D] text-xs font-semibold no-underline text-inherit"
                    >
                      <BarChart3 className="w-4 h-4 text-[#2563EB] dark:text-[#22D3EE]" aria-hidden="true" />
                      {isNe ? 'प्रतिवेदन' : 'Reports'}
                    </Link>
                    <Link
                      href="/teacher/settings/"
                      onClick={() => setAccountMenuOpen(false)}
                      className="flex items-center gap-2 min-h-[38px] px-2 rounded-xl hover:bg-[#F7F8FF] dark:hover:bg-[#18204D] text-xs font-semibold no-underline text-inherit"
                    >
                      <Settings className="w-4 h-4 text-[#6941D9] dark:text-[#8B5CF6]" aria-hidden="true" />
                      {isNe ? 'सेटिङ र कार्ड प्रिन्ट' : 'Settings & Printable Cards'}
                    </Link>
                    <Link
                      href="/help/"
                      onClick={() => setAccountMenuOpen(false)}
                      className="flex items-center gap-2 min-h-[38px] px-2 rounded-xl hover:bg-[#F7F8FF] dark:hover:bg-[#18204D] text-xs font-semibold no-underline text-inherit"
                    >
                      <HelpCircle className="w-4 h-4 text-[#6941D9] dark:text-[#22D3EE]" aria-hidden="true" />
                      {isNe ? 'सहायता' : 'Help Center'}
                    </Link>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="w-full flex items-center gap-2 min-h-[38px] px-2 rounded-xl hover:bg-red-50 dark:hover:bg-red-950/30 text-xs font-bold text-[#DC2626] dark:text-[#F87171] cursor-pointer text-left"
                    >
                      <LogOut className="w-4 h-4" aria-hidden="true" />
                      {isNe ? 'साइन आउट' : 'Sign out'}
                    </button>
                  </div>
                ) : null}
              </div>
            </div>

            {/* Clean non-overlapping Class Selector row on narrow mobile screens (< sm) */}
            {classes.length > 0 ? (
              <div className="sm:hidden w-full">
                <label className="sr-only" htmlFor="teacher-mobile-class">
                  {isNe ? 'कक्षा छान्नुहोस्' : 'Select class'}
                </label>
                <select
                  id="teacher-mobile-class"
                  value={selectedClassId}
                  onChange={(e) => setSelectedClassId(e.target.value)}
                  className="w-full h-[38px] py-1.5 leading-snug rounded-xl bg-[#F7F8FF] dark:bg-[#111638] border border-[#E2E6F8] dark:border-[#252E63] px-3 text-xs font-bold text-[#161736] dark:text-white"
                >
                  {classes.map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      {cls.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
          </div>
        </header>
      ) : (
        /* Clean Native Embedded Sub-Bar */
        <div className="bg-white dark:bg-[#111638] border-b border-[#E2E6F8] dark:border-[#252E63] px-3 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            {classes.length > 0 ? (
              <select
                aria-label={isNe ? 'कक्षा छान्नुहोस्' : 'Select class'}
                value={selectedClassId}
                onChange={(e) => setSelectedClassId(e.target.value)}
                className="h-[38px] py-1.5 leading-snug rounded-xl border border-[#E2E6F8] dark:border-[#252E63] bg-[#F7F8FF] dark:bg-[#0D1235] px-2.5 text-xs sm:text-sm font-bold"
              >
                {classes.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    {cls.name}
                  </option>
                ))}
              </select>
            ) : null}
            <nav aria-label={isNe ? 'शिक्षक कार्यक्षेत्र' : 'Teacher workspace navigation'} className="flex flex-wrap items-center gap-1">
              {SIDEBAR_ITEMS.slice(0, 4).map((item) => {
                const Icon = item.icon;
                const active = activeRoute === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onNavigateEmbedded && onNavigateEmbedded(item.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl text-xs sm:text-sm font-bold cursor-pointer ${
                      active
                        ? 'bg-gradient-to-r from-[#9333EA] via-[#4F46E5] to-[#2563EB] text-white'
                        : 'text-[#59627A] dark:text-[#B8C1E0] hover:bg-[#F7F8FF] dark:hover:bg-[#18204D]'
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
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#59627A] dark:text-[#B8C1E0]">
              <span
                aria-hidden="true"
                className={`w-2 h-2 rounded-full ${
                  !isOnline ? 'bg-amber-400' : pendingCount > 0 ? 'bg-amber-400' : 'bg-[#34D399]'
                }`}
              />
              {syncLabel}
            </span>
            <button
              type="button"
              onClick={handleStandaloneFallback}
              className="inline-flex items-center gap-1 min-h-[36px] px-2.5 rounded-xl border border-[#E2E6F8] dark:border-[#252E63] text-xs font-bold cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isNe ? 'सिकाऔँमा खोल्नुहोस्' : 'Open Standalone'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Body Layout: Desktop Collapsible Sidebar + Main Area */}
      <div className="flex-1 flex max-w-7xl w-full mx-auto">
        {!embedded ? (
          <aside
            aria-label={isNe ? 'शिक्षक नेभिगेसन' : 'Teacher sidebar navigation'}
            className={`hidden md:flex flex-col shrink-0 border-r border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#0D1235] transition-[width] duration-150 ${
              collapsedSidebar ? 'w-16' : 'w-56'
            }`}
          >
            <div className="p-2.5 flex-1 flex flex-col gap-1">
              {SIDEBAR_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeRoute === item.id;
                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className={`flex items-center gap-3 min-h-[44px] px-3 rounded-xl text-sm font-bold no-underline transition-all ${
                      active
                        ? 'bg-gradient-to-r from-[#9333EA] via-[#4F46E5] to-[#2563EB] text-white shadow-sm'
                        : 'text-[#161736] dark:text-[#B8C1E0] hover:bg-[#F7F8FF] dark:hover:bg-[#111638] hover:text-[#6941D9] dark:hover:text-white'
                    }`}
                  >
                    <Icon className="w-5 h-5 shrink-0" aria-hidden="true" />
                    {!collapsedSidebar ? (
                      <span className="truncate">{isNe ? item.ne : item.en}</span>
                    ) : null}
                  </Link>
                );
              })}

              <div className="mt-auto pt-3 border-t border-[#E2E6F8] dark:border-[#252E63]">
                <Link
                  href="/help/"
                  className="flex items-center gap-3 min-h-[42px] px-3 rounded-xl text-sm font-semibold text-[#59627A] dark:text-[#B8C1E0] hover:bg-[#F7F8FF] dark:hover:bg-[#111638] no-underline"
                >
                  <HelpCircle className="w-5 h-5 shrink-0" aria-hidden="true" />
                  {!collapsedSidebar ? (
                    <span className="truncate">{isNe ? 'सहायता' : 'Help'}</span>
                  ) : null}
                </Link>
              </div>
            </div>

            <div className="p-2 border-t border-[#E2E6F8] dark:border-[#252E63]">
              <button
                type="button"
                onClick={() => setCollapsedSidebar((c) => !c)}
                aria-label={collapsedSidebar ? 'Expand sidebar' : 'Collapse sidebar'}
                className="w-full flex items-center justify-center min-h-[38px] rounded-xl hover:bg-[#F7F8FF] dark:hover:bg-[#111638] text-[#59627A] dark:text-[#B8C1E0] cursor-pointer"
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
          className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-[#0D1235]/95 backdrop-blur-md border-t border-[#E2E6F8] dark:border-[#252E63] grid grid-cols-4 h-16 px-1"
        >
          {MOBILE_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeRoute === item.id;
            return (
              <Link
                key={item.id}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`flex flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-bold no-underline ${
                  active
                    ? 'text-[#6941D9] dark:text-[#22D3EE] bg-[#6941D9]/10 dark:bg-[#8B5CF6]/18'
                    : 'text-[#59627A] dark:text-[#B8C1E0]'
                }`}
              >
                <Icon className="w-5 h-5" aria-hidden="true" />
                <span className="truncate max-w-[74px]">
                  {isNe ? item.ne : item.en}
                </span>
              </Link>
            );
          })}
        </nav>
      ) : null}
    </div>
  );
}
