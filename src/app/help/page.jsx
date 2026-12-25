'use client';

import Link from 'next/link';
import AppHeader from '@/components/layout/AppHeader';
import { useI18n } from '@/lib/i18n';
import {
  Printer,
  Camera,
  WifiOff,
  ShieldCheck,
  ArrowRight,
  Lock,
} from 'lucide-react';

export default function HelpPage() {
  const { lang } = useI18n();
  const isNe = lang === 'ne';

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F8FF] dark:bg-[#080B27] text-[#161736] dark:text-white">
      <AppHeader />

      <main id="main-content" className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
        <div className="space-y-2">
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#161736] dark:text-white tracking-tight">
            {isNe ? 'सहायता र छाप्ने कार्डहरू' : 'Help Center & Printable Cards'}
          </h1>
          <p className="text-sm sm:text-base text-[#59627A] dark:text-[#B8C1E0]">
            {isNe
              ? 'कागजको कार्ड छाप्ने तरिका, क्यामेरा र HTTPS समस्या समाधान, अफलाइन तयारी र गोपनीयता सुरक्षा विवरण।'
              : 'Everything needed to print classroom cards, troubleshoot camera permissions, prepare offline packs, and review privacy safeguards.'}
          </p>
        </div>

        {/* Printable Card Kit */}
        <section className="rounded-2xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] p-5 sm:p-6 space-y-3 shadow-xs">
          <div className="flex items-center gap-2 text-[#6941D9] dark:text-[#8B5CF6] font-bold text-sm">
            <Printer className="w-5 h-5" aria-hidden="true" />
            <span>{isNe ? 'छाप्न मिल्ने कागज कार्ड किट (०१–४०)' : 'Printable Paper Card Kit (Cards 01–40)'}</span>
          </div>
          <p className="text-sm text-[#59627A] dark:text-[#B8C1E0] leading-relaxed">
            {isNe
              ? 'साधारण श्यामश्वेत प्रिन्टरमा A4 कागजमा छाप्नुहोस् (प्रति पाना २ कार्ड)। चम्किलो प्लास्टिक नराखी सादा बाक्लो कागजमा छाप्दा चमक कम हुन्छ र स्क्यान छिटो हुन्छ। विद्यार्थीले रोजेको अक्षर माथि पारेर कार्ड समाउँछन्: A माथि, B बायाँतिर घुमाउँदा, C उल्टो, D दायाँतिर घुमाउँदा।'
              : 'Print on plain A4 black-and-white paper (2 cards per page). Matte paper avoids classroom glare. Students hold their chosen letter at the top: A = top, B = 90° CCW, C = 180°, D = 270° CCW.'}
          </p>
          <div className="pt-1">
            <Link
              href="/print/cards"
              className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl bg-gradient-to-r from-[#9333EA] via-[#4F46E5] to-[#2563EB] text-white text-sm font-bold no-underline shadow-sm hover:brightness-110"
            >
              <Printer className="w-4 h-4" aria-hidden="true" />
              <span>{isNe ? 'छाप्न मिल्ने कार्ड पृष्ठ खोल्नुहोस्' : 'Open Printable Cards'}</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          </div>
        </section>

        {/* Camera & HTTPS Troubleshooting */}
        <section className="rounded-2xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] p-5 sm:p-6 space-y-3 shadow-xs">
          <div className="flex items-center gap-2 text-[#2563EB] dark:text-[#22D3EE] font-bold text-sm">
            <Camera className="w-5 h-5" aria-hidden="true" />
            <span>{isNe ? 'क्यामेरा र HTTPS समस्या समाधान' : 'Camera & HTTPS Troubleshooting'}</span>
          </div>
          <ul className="list-disc list-inside space-y-2 text-sm text-[#59627A] dark:text-[#B8C1E0]">
            <li>
              <strong className="text-[#161736] dark:text-white">{isNe ? 'सुरक्षित मूल (Secure Origin):' : 'Secure origin required:'}</strong>{' '}
              {isNe
                ? 'ब्राउजरले http://localhost वा https:// मा मात्र क्यामेरा अनुमति दिन्छ। स्थानीय वाइफाइबाट फोनमा परीक्षण गर्दा HTTPS प्रयोग गर्नुहोस्।'
                : 'Browsers allow camera access only on http://localhost or https://. Serve over HTTPS when scanning from a classroom phone.'}
            </li>
            <li>
              <strong className="text-[#161736] dark:text-white">{isNe ? 'एम्बेड iframe अनुमति:' : 'Embedded workspace camera permission:'}</strong>{' '}
              {isNe
                ? 'यदि विद्यालय सफ्टवेयरभित्र क्यामेरा अनुमति नचलेमा, माथिको "स्ट्यान्डअलोन खोल्नुहोस्" बटन थिचेर पूरा स्क्यानर प्रयोग गर्नुहोस्।'
                : 'If a host school system omits camera permission in an embedded frame, click "Open Standalone" to continue with the camera directly.'}
            </li>
            <li>
              <strong className="text-[#161736] dark:text-white">{isNe ? 'म्यानुअल र कागज गणना विकल्प:' : 'Manual & paper-tally fallbacks:'}</strong>{' '}
              {isNe
                ? 'क्यामेरा उपलब्ध नभएमा शिक्षकले तुरुन्त म्यानुअल प्रविष्टि वा सारांश कागज गणना प्रयोग गर्न सक्नुहुन्छ।'
                : 'If camera access is unavailable or denied, teachers can record responses anytime using Manual Entry or summary-only Paper Tally.'}
            </li>
          </ul>
        </section>

        {/* Offline Preparation & Privacy */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <section className="rounded-2xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] p-5 sm:p-6 space-y-2.5 shadow-xs">
            <div className="flex items-center gap-2 text-[#6941D9] dark:text-[#8B5CF6] font-bold text-sm">
              <WifiOff className="w-5 h-5" aria-hidden="true" />
              <span>{isNe ? 'अफलाइन कक्षा तयारी' : 'Offline Classroom Preparation'}</span>
            </div>
            <p className="text-sm text-[#59627A] dark:text-[#B8C1E0] leading-relaxed">
              {isNe
                ? 'इन्टरनेट भएको बेला शिक्षक सेटिङ वा सिङ्क मेनुबाट "अफलाइन प्याक तयार गर्नुहोस्" थिच्नुहोस्। तोकिएको कक्षाको न्यूनतम डेटा समयसीमा सहित डिभाइसमै सुरक्षित हुन्छ र नेटवर्क आउनासाथ सुरक्षित सिङ्क गर्न सकिन्छ।'
                : 'While connected, open Sync or Settings in the Teacher Workspace and tap "Prepare Offline Pack". Only your assigned class minimal data is encrypted locally with expiry, and syncs safely once reconnected.'}
            </p>
          </section>

          <section
            id="privacy"
            className="rounded-2xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] p-5 sm:p-6 space-y-2.5 shadow-xs"
          >
            <div className="flex items-center gap-2 text-[#059669] dark:text-[#34D399] font-bold text-sm">
              <ShieldCheck className="w-5 h-5" aria-hidden="true" />
              <span>{isNe ? 'गोपनीयता र बाल-सुरक्षा' : 'Privacy & Child-Safety'}</span>
            </div>
            <p className="text-sm text-[#59627A] dark:text-[#B8C1E0] leading-relaxed">
              {isNe
                ? 'कुनै विद्यार्थीको फोटो, भिडियो वा अनुहार डेटा सुरक्षित हुँदैन। सार्वजनिक पासपोर्ट QR स्क्यानले शून्य व्यक्तिगत विवरण देखाउँछ। शिक्षकको पहुँच खारेज भए अर्को अनलाइन अनुरोधमै लागू हुन्छ।'
                : 'No student photos, videos, or facial data are ever stored. Public QR scans reveal zero child PII. Revoking teacher access takes effect on the next online request, and signing out clears per-user offline storage.'}
            </p>
            <div className="pt-1 flex items-center gap-2 text-xs font-semibold text-[#59627A] dark:text-[#B8C1E0]">
              <Lock className="w-3.5 h-3.5 text-[#6941D9] dark:text-[#22D3EE]" aria-hidden="true" />
              <span>
                {isNe
                  ? 'प्रस्तावित विद्यालय सिकाइ मञ्च — आधिकारिक सरकारी वा NEB प्रमाणपत्र प्रणाली होइन।'
                  : 'Independent educational platform — not an official NEB or government certification system.'}
              </span>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
