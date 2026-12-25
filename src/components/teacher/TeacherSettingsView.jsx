'use client';

import Link from 'next/link';
import {
  CloudDownload,
  CloudOff,
  Globe,
  HelpCircle,
  Moon,
  Printer,
  RefreshCw,
  Settings,
  Sun,
  Wifi,
} from 'lucide-react';
import { useTheme } from '@/components/providers/AppProviders';
import { useI18n } from '@/lib/i18n';
import { useTeacherWorkspace } from '@/components/teacher/TeacherWorkspaceContext';

export default function TeacherSettingsView() {
  const { lang, toggleLang } = useI18n();
  const { theme, toggleTheme } = useTheme();
  const isNe = lang === 'ne';
  const { user, offline } = useTeacherWorkspace();

  const isOnline = offline?.online ?? true;
  const pendingCount = offline?.pendingCount || 0;

  return (
    <div className="space-y-5 max-w-4xl">
      <div>
        <h1 className="text-xl sm:text-2xl font-extrabold text-[#161736] dark:text-white flex items-center gap-2">
          <Settings className="w-6 h-6 text-[#6941D9] dark:text-[#8B5CF6]" aria-hidden="true" />
          <span>{isNe ? 'शिक्षक सेटिङ र अफलाइन तयारी' : 'Settings & Offline Tools'}</span>
        </h1>
        <p className="text-xs sm:text-sm text-[#59627A] dark:text-[#B8C1E0]">
          {isNe
            ? 'अफलाइन पाठ प्याक, सिङ्क अवस्था, प्रिन्ट किट र भाषा/थिम प्राथमिकताहरू।'
            : 'Manage offline classroom preparation, pending sync changes, printable cards, and preferences.'}
        </p>
      </div>

      {/* Offline Preparation & Sync */}
      <section className="rounded-2xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-extrabold text-[#161736] dark:text-white flex items-center gap-2">
            {isOnline ? (
              <Wifi className="w-5 h-5 text-[#059669] dark:text-[#34D399]" aria-hidden="true" />
            ) : (
              <CloudOff className="w-5 h-5 text-[#D97706] dark:text-[#FBBF24]" aria-hidden="true" />
            )}
            <span>{isNe ? 'अफलाइन र सिङ्क नियन्त्रण' : 'Offline & Sync Controls'}</span>
          </h2>
          <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-[#F7F8FF] dark:bg-[#18204D] border border-[#E2E6F8] dark:border-[#252E63]">
            {isNe ? `सिङ्क बाँकी: ${pendingCount}` : `Changes waiting to sync: ${pendingCount}`}
          </span>
        </div>

        <p className="text-sm text-[#59627A] dark:text-[#B8C1E0]">
          {isNe
            ? 'इन्टरनेट नचल्ने कक्षामा जानुअघि कक्षाको न्यूनतम प्याक डिभाइसमा सुरक्षित गर्नुहोस्। इन्टरनेट जोडिएपछि परिवर्तनहरू सिङ्क गर्नुहोस्।'
            : 'Prepare a minimal encrypted class pack before entering an offline classroom, then sync safely once connected.'}
        </p>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => offline?.preparePack?.()}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl bg-gradient-to-r from-[#9333EA] via-[#4F46E5] to-[#2563EB] text-white text-sm font-bold cursor-pointer"
          >
            <CloudDownload className="w-4 h-4" aria-hidden="true" />
            <span>{isNe ? 'अफलाइन प्याक तयार गर्नुहोस्' : 'Prepare Offline Pack'}</span>
          </button>

          <button
            type="button"
            onClick={() => offline?.syncNow?.()}
            disabled={!isOnline || offline?.syncStatus === 'syncing'}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl border border-[#E2E6F8] dark:border-[#252E63] text-sm font-bold disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" aria-hidden="true" />
            <span>{isNe ? 'अहिले सिङ्क गर्नुहोस्' : 'Sync / Retry Now'}</span>
          </button>
        </div>
      </section>

      {/* Printable Classroom Kit & Preferences */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <section className="rounded-2xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] p-5 space-y-3">
          <h2 className="text-base font-extrabold text-[#161736] dark:text-white">
            {isNe ? 'कक्षाकोठा प्रिन्ट सामग्री' : 'Printable Classroom Resources'}
          </h2>
          <p className="text-xs sm:text-sm text-[#59627A] dark:text-[#B8C1E0]">
            {isNe
              ? '०१–४० श्यामश्वेत विद्यार्थी कार्डहरू र अफलाइन कार्यपत्र छाप्नुहोस्।'
              : 'Print black-and-white cards 01–40 and offline classroom worksheets.'}
          </p>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/print/cards/"
              className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl bg-[#0D1235] dark:bg-[#18204D] text-white text-xs sm:text-sm font-bold no-underline"
            >
              <Printer className="w-4 h-4" aria-hidden="true" />
              <span>{isNe ? 'प्रिन्ट कार्ड किट' : 'Print Cards 01–40'}</span>
            </Link>
            <Link
              href="/help/"
              className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl border border-[#E2E6F8] dark:border-[#252E63] text-xs sm:text-sm font-bold text-inherit no-underline"
            >
              <HelpCircle className="w-4 h-4" aria-hidden="true" />
              <span>{isNe ? 'सहायता' : 'Help Guide'}</span>
            </Link>
          </div>
        </section>

        <section className="rounded-2xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] p-5 space-y-3">
          <h2 className="text-base font-extrabold text-[#161736] dark:text-white">
            {isNe ? 'भाषा र थिम' : 'Language & Theme'}
          </h2>
          <p className="text-xs text-[#59627A] dark:text-[#B8C1E0]">
            {user?.fullName} · {user?.schoolName}
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={toggleLang}
              className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl border border-[#E2E6F8] dark:border-[#252E63] text-xs sm:text-sm font-bold cursor-pointer"
            >
              <Globe className="w-4 h-4 text-[#6941D9] dark:text-[#22D3EE]" aria-hidden="true" />
              <span>{isNe ? 'Switch to English' : 'नेपाली भाषामा चलाउनुहोस्'}</span>
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl border border-[#E2E6F8] dark:border-[#252E63] text-xs sm:text-sm font-bold cursor-pointer"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-[#FBBF24]" aria-hidden="true" />
              ) : (
                <Moon className="w-4 h-4 text-[#6941D9]" aria-hidden="true" />
              )}
              <span>{theme === 'dark' ? (isNe ? 'उज्यालो थिम' : 'Light Mode') : isNe ? 'अँध्यारो थिम' : 'Dark Mode'}</span>
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
