'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  ExternalLink,
  Globe,
  GraduationCap,
  LogIn,
  LogOut,
  Menu,
  Moon,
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
      className="no-print sticky top-0 z-40 w-full bg-white/95 dark:bg-[#0D1235]/95 backdrop-blur-md text-[#161736] dark:text-white border-b border-[#E0E5F6] dark:border-[#252E63] shadow-xs"
    >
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
              className="flex items-center gap-2.5 text-[#161736] dark:text-white no-underline rounded-lg py-1 pr-1 shrink-0"
            >
              <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-br from-[#9333EA] via-[#4F46E5] to-[#2563EB] flex items-center justify-center shadow-sm shrink-0">
                <GraduationCap className="w-5 h-5 text-white" aria-hidden="true" />
              </span>
              <span className="flex flex-col leading-tight">
                <span className="font-extrabold text-sm sm:text-base tracking-tight whitespace-nowrap">
                  {isNe ? 'सिकाऔँ नेपाल' : 'Sikau Nepal'}
                </span>
                <span className="text-[11px] text-[#59627A] dark:text-[#B8C1E0] whitespace-nowrap">
                  {isNe ? 'Sikau Nepal' : 'सिकाऔँ नेपाल'}
                </span>
              </span>
            </Link>
            {demoMode && !embedded ? (
              <span className="hidden md:inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#6941D9]/10 dark:bg-[#8B5CF6]/20 text-[#6941D9] dark:text-[#C4B5FD] border border-[#6941D9]/25 dark:border-[#8B5CF6]/35 whitespace-nowrap">
                {isNe ? 'नमुना डेटा' : 'Sample data'}
              </span>
            ) : null}
          </div>

          {/* Desktop nav */}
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
                    className={`px-3 py-2 rounded-xl text-sm font-semibold no-underline min-h-[42px] inline-flex items-center whitespace-nowrap transition-colors ${
                      isActive
                        ? 'bg-[#6941D9]/12 dark:bg-[#8B5CF6]/20 text-[#6941D9] dark:text-[#22D3EE]'
                        : 'text-[#59627A] dark:text-[#B8C1E0] hover:bg-[#F4F6FD] dark:hover:bg-white/10 hover:text-[#161736] dark:hover:text-white'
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
              className="inline-flex items-center justify-center gap-1 px-2 sm:px-3 min-h-[40px] min-w-[40px] rounded-xl text-xs sm:text-sm font-semibold bg-[#F4F6FD] dark:bg-[#111638] hover:bg-[#E7EBFB] dark:hover:bg-[#18204D] text-[#161736] dark:text-white border border-[#E0E5F6] dark:border-[#252E63] cursor-pointer whitespace-nowrap"
            >
              <Globe className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 text-[#6941D9] dark:text-[#22D3EE]" aria-hidden="true" />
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
              className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 min-h-[40px] min-w-[40px] rounded-xl text-xs sm:text-sm font-semibold bg-[#F4F6FD] dark:bg-[#111638] hover:bg-[#E7EBFB] dark:hover:bg-[#18204D] text-[#161736] dark:text-white border border-[#E0E5F6] dark:border-[#252E63] cursor-pointer whitespace-nowrap"
            >
              {mounted && theme === 'dark' ? (
                <Sun className="w-4 h-4 shrink-0 text-[#FBBF24]" aria-hidden="true" />
              ) : (
                <Moon className="w-4 h-4 shrink-0 text-[#6941D9]" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">{themeLabel}</span>
            </button>

            {embedded ? (
              <button
                type="button"
                onClick={handleOpenStandalone}
                aria-label={isNe ? 'स्ट्यान्डअलोन खोल्नुहोस्' : 'Open Standalone'}
                className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 min-h-[40px] min-w-[40px] rounded-xl text-xs sm:text-sm font-semibold bg-gradient-to-r from-[#9333EA] via-[#4F46E5] to-[#2563EB] text-white cursor-pointer whitespace-nowrap"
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
                      className="hidden xl:inline-block text-xs text-[#59627A] dark:text-[#B8C1E0] px-2.5 py-1.5 rounded-lg bg-[#F4F6FD] dark:bg-[#111638] border border-[#E0E5F6] dark:border-[#252E63] max-w-[150px] truncate"
                    >
                      {user.fullName || user.email}
                    </span>
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-xl text-sm font-semibold bg-[#F4F6FD] dark:bg-[#111638] hover:bg-[#E7EBFB] dark:hover:bg-[#18204D] text-[#161736] dark:text-white border border-[#E0E5F6] dark:border-[#252E63] cursor-pointer whitespace-nowrap"
                    >
                      <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{isNe ? 'बाहिरिनुहोस्' : 'Sign out'}</span>
                    </button>
                  </>
                ) : (
                  <Link
                    href="/login"
                    className="inline-flex items-center gap-1.5 px-4 min-h-[40px] rounded-xl text-sm font-bold bg-gradient-to-r from-[#9333EA] via-[#4F46E5] to-[#2563EB] hover:brightness-110 text-white no-underline whitespace-nowrap shadow-sm"
                  >
                    <LogIn className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{isNe ? 'साइन इन' : 'Sign in'}</span>
                  </Link>
                )}
              </div>
            ) : null}

            {/* Mobile/tablet menu toggle */}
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
                className="lg:hidden inline-flex items-center justify-center min-w-[40px] min-h-[40px] rounded-xl bg-[#F4F6FD] dark:bg-[#111638] hover:bg-[#E7EBFB] dark:hover:bg-[#18204D] text-[#161736] dark:text-white border border-[#E0E5F6] dark:border-[#252E63] cursor-pointer"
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

        {/* Mobile/tablet navigation drawer */}
        {!embedded && showNav && menuOpen ? (
          <nav
            data-sikau-nav="true"
            aria-label={isNe ? 'मोबाइल नेभिगेसन' : 'Mobile navigation'}
            className="lg:hidden border-t border-[#E0E5F6] dark:border-[#252E63] py-3 flex flex-col gap-1.5"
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
                  className={`px-3 py-2.5 rounded-xl text-sm font-semibold no-underline min-h-[44px] flex items-center ${
                    isActive
                      ? 'bg-[#6941D9]/12 dark:bg-[#8B5CF6]/20 text-[#6941D9] dark:text-[#22D3EE]'
                      : 'text-[#161736] dark:text-white/95 hover:bg-[#F4F6FD] dark:hover:bg-white/10'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}

            <div className="pt-2 mt-1 border-t border-[#E0E5F6] dark:border-[#252E63] flex items-center justify-between gap-2">
              {user ? (
                <>
                  <span className="text-xs text-[#59627A] dark:text-[#B8C1E0] truncate">
                    {user.fullName || user.email} ({roleLabel(user.role, lang)})
                  </span>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="inline-flex items-center gap-1.5 px-3 min-h-[42px] rounded-xl text-sm font-semibold bg-[#F4F6FD] dark:bg-[#111638] text-[#161736] dark:text-white border border-[#E0E5F6] dark:border-[#252E63] cursor-pointer shrink-0"
                  >
                    <LogOut className="w-4 h-4" aria-hidden="true" />
                    <span>{isNe ? 'बाहिरिनुहोस्' : 'Sign out'}</span>
                  </button>
                </>
              ) : (
                <Link
                  href="/login"
                  onClick={() => setMenuOpen(false)}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 min-h-[44px] rounded-xl text-sm font-bold bg-gradient-to-r from-[#9333EA] via-[#4F46E5] to-[#2563EB] text-white no-underline"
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
