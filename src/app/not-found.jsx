'use client';

import Link from 'next/link';
import AppHeader from '@/components/layout/AppHeader';
import { useI18n } from '@/lib/i18n';
import { Compass } from 'lucide-react';

export default function NotFoundPage() {
  const { lang } = useI18n();
  const isNe = lang === 'ne';

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F6FD] dark:bg-[#0D1235] text-slate-900 dark:text-slate-100">
      <AppHeader />
      <main id="main-content" className="flex-1 max-w-xl w-full mx-auto px-4 py-16 text-center space-y-5">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-[#0D1235] text-[#FBBF24] flex items-center justify-center">
          <Compass className="w-7 h-7" aria-hidden="true" />
        </div>
        <p className="text-xs font-extrabold uppercase tracking-widest text-[#6941D9] dark:text-[#22D3EE]">
          404
        </p>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#161736] dark:text-white">
          {isNe ? 'पृष्ठ भेटिएन' : 'Page not found'}
        </h1>
        <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300">
          {isNe
            ? 'तपाईंले खोज्नुभएको ठेगाना उपलब्ध छैन वा सारिएको हुन सक्छ।'
            : 'The page you requested does not exist or may have moved.'}
        </p>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <Link
            href="/"
            className="inline-flex items-center justify-center min-h-[44px] px-5 rounded-xl bg-gradient-to-r from-[#9333EA] via-[#4F46E5] to-[#2563EB] hover:brightness-110 text-white text-sm font-bold no-underline"
          >
            {isNe ? 'गृहपृष्ठमा फर्कनुहोस्' : 'Go to home'}
          </Link>
          <Link
            href="/login"
            className="inline-flex items-center justify-center min-h-[44px] px-5 rounded-xl border border-[#DCE1F7] dark:border-[#252E63] text-sm font-bold text-[#161736] dark:text-white no-underline"
          >
            {isNe ? 'साइन इन' : 'Sign in'}
          </Link>
        </div>
      </main>
    </div>
  );
}
