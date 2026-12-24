'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  ExternalLink,
  Globe,
  LogIn,
  LogOut,
  Menu,
  Moon,
  RotateCcw,
  Sun,
  X,
} from 'lucide-react';
import { useAuth, useTheme } from '@/components/providers/AppProviders';
import { useI18n } from '@/lib/i18n';

const BASE_PATH = (process.env.NEXT_PUBLIC_BASE_PATH || '').replace(/\/+$/, '');

function portalPathForRole(role) {
  if (role === 'teacher') return '/teacher';
  if (role === 'school') return '/school';
  if (role === 'student') return '/student';
  return '/login';
}

function roleLabel(role, lang) {
  if (role === 'teacher') return lang === 'ne' ? 'शिक्षक' : 'Teacher';
  if (role === 'school') return lang === 'ne' ? 'विद्यालय' : 'School Admin';
  if (role === 'student') return lang === 'ne' ? 'विद्यार्थी' : 'Student';
  return role || '';
}

export function AppHeader({ embedded = false, activePortal = null, showNav = true, standaloneUrl = null }) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, toggleTheme, mounted } = useTheme();
  const { user, logout, demoMode } = useAuth();
  const { lang, toggleLang } = useI18n();

  const [menuOpen, setMenuOpen] = useState(false);
  const [resetting, setResetting] = useState(false);

  const isNe = lang === 'ne';

  const handleSignOut = async () => {
    await logout();
    setMenuOpen(false);
    if (!embedded) {
      router.push('/login');
      router.refresh();
    } else {
      router.refresh();
    }
  };

  const handleResetDemo = async () => {
    if (!demoMode || resetting) return;
    const confirmed = window.confirm(
      isNe
        ? 'के तपाईं सबै काल्पनिक डेमो डेटा सुरुको अवस्थामा रिसेट गर्न चाहनुहुन्छ?'
        : 'Reset all fictional demo data back to its initial state?'
    );
    if (!confirmed) return;
    setResetting(true);
    try {
      const res = await fetch('/api/demo/reset', {
        method: 'POST',
        credentials: 'same-origin',
      });
      if (res.ok) {
        window.location.reload();
      }
    } finally {
      setResetting(false);
    }
  };

  const handleOpenStandalone = () => {
    const targetPath =
      standaloneUrl ||
      (pathname && pathname.startsWith('/embed/')
        ? pathname.replace(/^\/embed/, '')
        : portalPathForRole(user?.role || activePortal));

    if (typeof window !== 'undefined' && window.parent && window.parent !== window) {
      try {
        window.parent.postMessage(
          { type: 'sikau:open-standalone', path: targetPath },
          window.location.origin
        );
      } catch {
        // Fallback to opening directly below
      }
      window.open(`${BASE_PATH}${targetPath}`, '_blank', 'noopener,noreferrer');
    } else {
      router.push(targetPath);
    }
  };

  const navLinks = [
    { href: '/', label: isNe ? 'गृहपृष्ठ' : 'Home' },
    ...(user && user.status === 'approved'
      ? [
          {
            href: portalPathForRole(user.role),
            label: isNe ? 'मेरो पोर्टल' : 'My Workspace',
          },
        ]
      : []),
    { href: '/partner-demo', label: isNe ? 'साझेदार डेमो' : 'Partner Demo' },
    { href: '/help', label: isNe ? 'सहायता' : 'Help' },
  ];

  const themeLabel = mounted
    ? theme === 'dark'
      ? isNe
        ? 'उज्यालो'
        : 'Light'
      : isNe
        ? 'अँध्यारो'
        : 'Dark'
    : isNe
      ? 'थिम'
      : 'Theme';

  return (
    <header
      data-sikau-header="true"
      className="no-print sticky top-0 z-40 w-full bg-[#122F46] text-white border-b border-white/15 shadow-sm"
    >
      {/* Dedicated slim Demo Data strip across all viewports so the main nav row never crowds or overlaps */}
      {demoMode ? (
        <div className="w-full bg-[#0B1F30] border-b border-white/10">
          <div className="max-w-7xl mx-auto px-3 sm:px-6 py-1.5 flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#FFB460] text-[#122F46] whitespace-nowrap shrink-0">
                {isNe ? 'डेमो डेटा' : 'Demo Data'}
              </span>
              <span className="text-white/80 truncate hidden sm:inline">
                {isNe
                  ? 'काल्पनिक अभ्यास डेटा सक्रिय छ — वास्तविक विद्यार्थी विवरण छैन'
                  : 'Fictional demo data active — no real student records'}
              </span>
            </div>
            {!embedded ? (
              <button
                type="button"
                onClick={handleResetDemo}
                disabled={resetting}
                title={isNe ? 'डेमो डेटा रिसेट गर्नुहोस्' : 'Reset demo data'}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-white/10 hover:bg-white/20 text-white border border-white/20 cursor-pointer min-h-[28px] shrink-0 whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {resetting
                    ? isNe
                      ? 'रिसेट हुँदै...'
                      : 'Resetting...'
                    : isNe
                      ? 'डेमो रिसेट'
                      : 'Reset Demo'}
                </span>
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      <div className="max-w-7xl mx-auto px-3 sm:px-6">
        <div
          className={`flex items-center justify-between gap-2 sm:gap-3 ${
            embedded ? 'min-h-14 py-1.5' : 'min-h-16 py-2'
          }`}
        >
          {/* Brand */}
          <div className="flex items-center gap-2 min-w-0 shrink-0">
            <Link
              href={embedded ? '#' : '/'}
              onClick={
                embedded
                  ? (e) => {
                      e.preventDefault();
                      handleOpenStandalone();
                    }
                  : undefined
              }
              className="flex items-center gap-2 text-white no-underline rounded-lg py-1 pr-1 shrink-0 focus-visible:outline-[#FFB460]"
            >
              <img
                src={`${BASE_PATH}/icons/sikau-icon.svg`}
                alt=""
                aria-hidden="true"
                className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg shrink-0"
              />
              <span className="flex flex-col leading-tight">
                <span className="font-bold text-sm sm:text-base tracking-tight whitespace-nowrap">
                  {isNe ? 'सिकाऔँ नेपाल' : 'Sikau Nepal'}
                </span>
                <span className="text-[11px] text-white/80 whitespace-nowrap">
                  {isNe ? 'Sikau Nepal' : 'सिकाऔँ नेपाल'}
                </span>
              </span>
            </Link>
          </div>

          {/* Desktop nav (standalone only, lg+ so 768px-1023px uses clean drawer without overlap) */}
          {!embedded && showNav ? (
            <nav
              data-sikau-nav="true"
              aria-label={isNe ? 'मुख्य नेभिगेसन' : 'Primary navigation'}
              className="hidden lg:flex items-center gap-1 min-w-0 shrink"
            >
              {navLinks.map((item) => {
                const isActive =
                  item.href === '/'
                    ? pathname === '/'
                    : pathname === item.href || pathname?.startsWith(`${item.href}/`);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={isActive ? 'page' : undefined}
                    className={`px-2.5 xl:px-3 py-2 rounded-lg text-sm font-medium no-underline min-h-[44px] inline-flex items-center whitespace-nowrap transition-colors ${
                      isActive
                        ? 'bg-white/15 text-[#FFB460]'
                        : 'text-white/90 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          ) : null}

          {/* Persistent Controls: EN/नेपाली, Light/Dark, Embedded standalone link, Auth */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleLang}
              aria-label={isNe ? 'Switch language to English' : 'भाषा नेपालीमा बदल्नुहोस्'}
              className="inline-flex items-center justify-center gap-1 px-2 sm:px-3 min-h-[44px] min-w-[44px] rounded-lg text-xs sm:text-sm font-semibold bg-white/10 hover:bg-white/20 text-white border border-white/20 cursor-pointer whitespace-nowrap"
            >
              <Globe className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 text-[#FFB460]" aria-hidden="true" />
              <span>{isNe ? 'EN' : 'नेपाली'}</span>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={
                theme === 'dark'
                  ? isNe
                    ? 'उज्यालो मोडमा जानुहोस्'
                    : 'Switch to light theme'
                  : isNe
                    ? 'अँध्यारो मोडमा जानुहोस्'
                    : 'Switch to dark theme'
              }
              className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 min-h-[44px] min-w-[44px] rounded-lg text-xs sm:text-sm font-semibold bg-white/10 hover:bg-white/20 text-white border border-white/20 cursor-pointer whitespace-nowrap"
            >
              {mounted && theme === 'dark' ? (
                <Sun className="w-4 h-4 shrink-0 text-[#FFB460]" aria-hidden="true" />
              ) : (
                <Moon className="w-4 h-4 shrink-0 text-[#FFB460]" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">{themeLabel}</span>
            </button>

            {embedded ? (
              <button
                type="button"
                onClick={handleOpenStandalone}
                aria-label={isNe ? 'स्ट्यान्डअलोन खोल्नुहोस्' : 'Open Standalone'}
                className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 min-h-[44px] min-w-[44px] rounded-lg text-xs sm:text-sm font-semibold bg-[#006E64] hover:bg-[#005850] text-white border border-white/15 cursor-pointer whitespace-nowrap"
              >
                <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">
                  {isNe ? 'स्ट्यान्डअलोन खोल्नुहोस्' : 'Open Standalone'}
                </span>
              </button>
            ) : null}

            {!embedded ? (
              <div className="hidden lg:flex items-center gap-2 shrink-0">
                {user ? (
                  <>
                    <span
                      title={`${user.fullName || user.email} (${roleLabel(user.role, lang)})`}
                      className="hidden xl:inline-block text-xs text-white/90 px-2.5 py-1.5 rounded-md bg-white/10 max-w-[140px] truncate"
                    >
                      {user.fullName || user.email}
                    </span>
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="inline-flex items-center gap-1.5 px-3 min-h-[44px] rounded-lg text-sm font-semibold bg-white/10 hover:bg-white/20 text-white border border-white/20 cursor-pointer whitespace-nowrap"
                    >
                      <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{isNe ? 'बाहिरिनुहोस्' : 'Sign out'}</span>
                    </button>
                  </>
                ) : (
                  <Link
                    href="/login"
                    className="inline-flex items-center gap-1.5 px-3.5 min-h-[44px] rounded-lg text-sm font-semibold bg-[#006E64] hover:bg-[#005850] text-white no-underline whitespace-nowrap"
                  >
                    <LogIn className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{isNe ? 'साइन इन' : 'Sign in'}</span>
                  </Link>
                )}
              </div>
            ) : null}

            {/* Mobile/tablet menu toggle (standalone, < lg) */}
            {!embedded && showNav ? (
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                aria-expanded={menuOpen}
                aria-label={
                  menuOpen
                    ? isNe
                      ? 'मेनु बन्द गर्नुहोस्'
                      : 'Close menu'
                    : isNe
                      ? 'मेनु खोल्नुहोस्'
                      : 'Open menu'
                }
                className="lg:hidden inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-lg bg-white/10 hover:bg-white/20 text-white border border-white/20 cursor-pointer"
              >
                {menuOpen ? (
                  <X className="w-5 h-5" aria-hidden="true" />
                ) : (
                  <Menu className="w-5 h-5" aria-hidden="true" />
                )}
              </button>
            ) : null}
          </div>
        </div>

        {/* Mobile/tablet navigation drawer (< lg) */}
        {!embedded && showNav && menuOpen ? (
          <nav
            data-sikau-nav="true"
            aria-label={isNe ? 'मोबाइल नेभिगेसन' : 'Mobile navigation'}
            className="lg:hidden border-t border-white/15 py-3 flex flex-col gap-1.5"
          >
            {navLinks.map((item) => {
              const isActive =
                item.href === '/'
                  ? pathname === '/'
                  : pathname === item.href || pathname?.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMenuOpen(false)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`px-3 py-2.5 rounded-lg text-sm font-medium no-underline min-h-[44px] flex items-center ${
                    isActive
                      ? 'bg-white/15 text-[#FFB460]'
                      : 'text-white/95 hover:bg-white/10'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}

            {demoMode ? (
              <button
                type="button"
                onClick={handleResetDemo}
                disabled={resetting}
                className="mt-1 px-3 py-2.5 rounded-lg text-sm font-semibold text-left bg-[#FFB460]/15 text-[#FFB460] border border-[#FFB460]/40 min-h-[44px] flex items-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                <span>{isNe ? 'डेमो डेटा रिसेट गर्नुहोस्' : 'Reset Demo Data'}</span>
              </button>
            ) : null}

            <div className="pt-2 mt-1 border-t border-white/15 flex items-center justify-between gap-2">
              {user ? (
                <>
                  <span className="text-xs text-white/85 truncate">
                    {user.fullName || user.email} ({roleLabel(user.role, lang)})
                  </span>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="inline-flex items-center gap-1.5 px-3 min-h-[44px] rounded-lg text-sm font-semibold bg-white/10 text-white border border-white/20 cursor-pointer shrink-0"
                  >
                    <LogOut className="w-4 h-4" aria-hidden="true" />
                    <span>{isNe ? 'बाहिरिनुहोस्' : 'Sign out'}</span>
                  </button>
                </>
              ) : (
                <Link
                  href="/login"
                  onClick={() => setMenuOpen(false)}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 min-h-[44px] rounded-lg text-sm font-semibold bg-[#006E64] text-white no-underline"
                >
                  <LogIn className="w-4 h-4" aria-hidden="true" />
                  <span>{isNe ? 'साइन इन' : 'Sign in'}</span>
                </Link>
              )}
            </div>
          </nav>
        ) : null}
      </div>
    </header>
  );
}

export default AppHeader;
