'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import AppHeader from '@/components/layout/AppHeader';
import StatusBanner from '@/components/layout/StatusBanner';
import { useI18n } from '@/lib/i18n';

export default function GlobalError({ error, reset }) {
  const { lang } = useI18n();
  const isNe = lang === 'ne';

  useEffect(() => {
    // Log minimal non-PII diagnostic in dev only
    if (process.env.NODE_ENV !== 'production' && error) {
      console.error('Route error boundary caught:', error.message || 'Unknown error');
    }
  }, [error]);

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F8FA] dark:bg-[#0B1620] text-slate-900 dark:text-slate-100">
      <AppHeader />
      <main id="main-content" className="flex-1 max-w-2xl w-full mx-auto px-4 py-14 space-y-6">
        <StatusBanner
          variant="error"
          title={isNe ? 'केही प्राविधिक समस्या आयो' : 'Something went wrong'}
          message={
            isNe
              ? 'यो पृष्ठ लोड गर्दा अस्थायी त्रुटि आयो। कृपया पुनः प्रयास गर्नुहोस् वा गृहपृष्ठमा फर्कनुहोस्।'
              : 'An unexpected error interrupted this page. Your saved records remain protected. Please try again or return home.'
          }
          onRetry={() => reset && reset()}
          retryLabel={isNe ? 'पुनः प्रयास गर्नुहोस्' : 'Try again'}
        />

        <div className="flex flex-wrap gap-3">
          <Link
            href="/"
            className="inline-flex items-center justify-center min-h-[44px] px-4 rounded-xl bg-[#122F46] text-white text-sm font-bold no-underline"
          >
            {isNe ? 'गृहपृष्ठमा जानुहोस्' : 'Return to home'}
          </Link>
          <Link
            href="/help"
            className="inline-flex items-center justify-center min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-600 text-sm font-bold text-[#122F46] dark:text-white no-underline"
          >
            {isNe ? 'सहायता पृष्ठ' : 'Help & troubleshooting'}
          </Link>
        </div>
      </main>
    </div>
  );
}
