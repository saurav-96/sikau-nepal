'use client';

import Link from 'next/link';
import AppHeader from '@/components/layout/AppHeader';
import { useI18n } from '@/lib/i18n';
import {
  Printer,
  Clock,
  Camera,
  WifiOff,
  ShieldCheck,
  ExternalLink,
  ArrowRight,
} from 'lucide-react';

export default function HelpPage() {
  const { lang } = useI18n();
  const isNe = lang === 'ne';

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F8FA] dark:bg-[#0B1620] text-slate-900 dark:text-slate-100">
      <AppHeader />

      <main id="main-content" className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-8">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#122F46] dark:text-white tracking-tight">
            {isNe ? 'सहायता, छाप्ने किट र डेमो गाइड' : 'Help, Printable Kit & Judge Demo Guide'}
          </h1>
          <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-slate-300">
            {isNe
              ? 'कागजको कार्ड छाप्ने तरिका, ३-मिनेटको डेमो प्रवाह, क्यामेरा र HTTPS समस्या समाधान, अफलाइन तयारी, र गोपनीयता सारांश।'
              : 'Everything needed to print classroom cards, run the 3-minute walkthrough, troubleshoot camera/HTTPS permissions, prepare offline packs, and review privacy safeguards.'}
          </p>
        </div>

        {/* 1. 3-Minute Walkthrough */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#122333] p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2 text-[#006E64] dark:text-[#2AB3A6] font-bold text-sm">
            <Clock className="w-5 h-5" aria-hidden="true" />
            {isNe ? '३-मिनेटको डेमो मार्गदर्शिका (आशाको कथा)' : '3-Minute Judge Walkthrough (Asha’s Story)'}
          </div>
          <ol className="list-decimal list-inside space-y-2.5 text-sm text-slate-700 dark:text-slate-200">
            <li>
              <strong>{isNe ? 'गृहपृष्ठ (३० सेकेन्ड):' : 'Landing Page (30s):'}</strong>{' '}
              {isNe
                ? 'अन्तरक्रियात्मक नमुनामा १/२ + १/४ प्रश्न, पारेटो ८०%, र सार्वजनिक बनाम अधिकृत QR गोपनीयता हेर्नुहोस्।'
                : 'Click through the Interactive Sample (1/2 + 1/4, 5/3/2 Pareto = 80%, and Public vs Authorized QR privacy).'}
            </li>
            <li>
              <strong>{isNe ? 'शिक्षक पोर्टल (६० सेकेन्ड):' : 'Teacher Workspace (60s):'}</strong>{' '}
              {isNe
                ? 'Teacher A (सीता शर्मा) बाट साइन इन गरी ClassPulse स्क्यानर / म्यानुअल प्रविष्टि, पारेटो कारण पुष्टि, सिकाऔँ साथी (आशा ↔ विकास कागज पट्टी अभ्यास), स्वतन्त्र पुनः जाँच (1/2 + 1/6 = 4/6) र पासपोर्ट समीक्षा (Practising · अर्को हप्ता 1/2 + 1/8) सुरक्षित गर्नुहोस्।'
                : 'Sign in as Teacher A (Sita Sharma). Review ClassPulse responses, Pareto causes, Sikau Sathi paper-strip pairing (Asha ↔ Bikash), independent retest (1/2 + 1/6 = 4/6), and save the dated Practising review.'}
            </li>
            <li>
              <strong>{isNe ? 'साझेदार एम्बेड (३० सेकेन्ड):' : 'Partner Embed Demo (30s):'}</strong>{' '}
              {isNe
                ? '/partner-demo खोल्नुहोस् — उही सुरक्षित गरिएको समीक्षा एम्बेड गरिएको स्कूल ERP भित्र र स्ट्यान्डअलोन एप दुवैमा तुरुन्त देखिनेछ।'
                : 'Open /partner-demo to verify the exact same saved review appears live inside the embedded school ERP iframe and standalone app.'}
            </li>
            <li>
              <strong>{isNe ? 'विद्यार्थी र विद्यालय स्थानान्तरण (६० सेकेन्ड):' : 'Student & Cross-School Transfer (60s):'}</strong>{' '}
              {isNe
                ? 'विद्यार्थी आशाको निजी पासपोर्ट र छाप्न मिल्ने ID हेर्नुहोस्, सार्वजनिक /passport QR ले शून्य विवरण देखाउने जाँच गर्नुहोस्, र School B बाट अनुरोध गरी School A ले स्वीकृति दिएपछि स्थानान्तरण पूरा गर्नुहोस्।'
                : 'Inspect Asha’s private Student view and printable QR ID, verify public /passport reveals zero PII, then complete a scoped School B transfer request -> School A approval -> School B redemption.'}
            </li>
          </ol>
          <div className="flex flex-wrap gap-3 pt-1">
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 min-h-[42px] px-4 rounded-xl bg-[#006E64] text-white text-sm font-bold no-underline"
            >
              <span>{isNe ? 'साइन इन खोल्नुहोस्' : 'Open Sign in'}</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
            <Link
              href="/partner-demo"
              className="inline-flex items-center gap-1.5 min-h-[42px] px-4 rounded-xl bg-[#122F46] text-white text-sm font-bold no-underline"
            >
              <span>{isNe ? 'साझेदार डेमो' : 'Open Partner Demo'}</span>
              <ExternalLink className="w-4 h-4" aria-hidden="true" />
            </Link>
          </div>
        </section>

        {/* 2. Printable Kit */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#122333] p-5 sm:p-6 space-y-3">
          <div className="flex items-center gap-2 text-[#006E64] dark:text-[#2AB3A6] font-bold text-sm">
            <Printer className="w-5 h-5" aria-hidden="true" />
            {isNe ? 'छाप्न मिल्ने कागज कार्ड किट (०१–४०)' : 'Printable Paper Card Kit (Cards 01–40)'}
          </div>
          <p className="text-sm text-slate-700 dark:text-slate-200">
            {isNe
              ? 'साधारण श्यामश्वेत प्रिन्टरमा A4 कागजमा छाप्नुहोस् (प्रति पाना २ कार्ड)। चम्किलो प्लास्टिक लामिनेसन नगरी सादा बाक्लो कागजमा छाप्दा चमक कम हुन्छ र स्क्यान अझ छिटो हुन्छ। A माथि = उत्तर A, B माथि = उत्तर B, C माथि = उत्तर C, D माथि = उत्तर D।'
              : 'Print on plain A4 black-and-white paper (2 cards per page). Matte cardstock avoids classroom glare better than glossy lamination. Hold upright with your chosen letter at the top: A = top, B = 90° CCW, C = 180°, D = 270° CCW.'}
          </p>
          <Link
            href="/print/cards"
            className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl border border-slate-300 dark:border-slate-600 text-sm font-bold text-[#122F46] dark:text-white hover:border-[#006E64] no-underline"
          >
            <Printer className="w-4 h-4" aria-hidden="true" />
            <span>{isNe ? 'छाप्न मिल्ने कार्ड पृष्ठ खोल्नुहोस्' : 'Open Printable Cards (/print/cards)'}</span>
          </Link>
        </section>

        {/* 3. Camera & HTTPS Troubleshooting */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#122333] p-5 sm:p-6 space-y-3">
          <div className="flex items-center gap-2 text-[#006E64] dark:text-[#2AB3A6] font-bold text-sm">
            <Camera className="w-5 h-5" aria-hidden="true" />
            {isNe ? 'क्यामेरा र HTTPS समस्या समाधान' : 'Camera & HTTPS Troubleshooting'}
          </div>
          <ul className="list-disc list-inside space-y-2 text-sm text-slate-700 dark:text-slate-200">
            <li>
              <strong>{isNe ? 'सुरक्षित मूल (Secure Origin):' : 'Secure origin required:'}</strong>{' '}
              {isNe
                ? 'ब्राउजरले http://localhost वा https:// मा मात्र क्यामेरा अनुमति दिन्छ। स्थानीय वाइफाइ IP बाट खोल्दा HTTPS प्रयोग गर्नुहोस्।'
                : 'Browsers allow camera access only on http://localhost or https://. When testing from a phone over LAN IP, serve over HTTPS.'}
            </li>
            <li>
              <strong>{isNe ? 'एम्बेड iframe अनुमति:' : 'Embedded iframe camera permission:'}</strong>{' '}
              {isNe
                ? 'साझेदार पोर्टलले allow="camera" नदिएमा माथिको "स्ट्यान्डअलोन खोल्नुहोस्" बटन थिचेर पूरा क्यामेरा स्क्यानर प्रयोग गर्नुहोस्।'
                : 'If a partner ERP iframe omits allow="camera", click "Open Standalone" in the header to scan seamlessly without losing state.'}
            </li>
            <li>
              <strong>{isNe ? 'म्यानुअल र कागज गणना विकल्प:' : 'Manual & Paper-Tally fallbacks:'}</strong>{' '}
              {isNe
                ? 'क्यामेरा नचलेमा वा अनुमति नदिएमा शिक्षकले सिधै म्यानुअल प्रविष्टि वा सारांश कागज गणना मोड प्रयोग गर्न सक्नुहुन्छ।'
                : 'If camera permissions are denied or unavailable, teachers can record answers immediately via Manual Entry or summary-only Paper Tally.'}
            </li>
          </ul>
        </section>

        {/* 4. Offline Preparation & Privacy */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <section className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#122333] p-5 space-y-2.5">
            <div className="flex items-center gap-2 text-[#006E64] dark:text-[#2AB3A6] font-bold text-sm">
              <WifiOff className="w-5 h-5" aria-hidden="true" />
              {isNe ? 'अफलाइन कक्षा तयारी' : 'Offline Preparation Guide'}
            </div>
            <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
              {isNe
                ? 'नेटवर्क भएको बेला शिक्षक पोर्टलमा "अफलाइन प्याक तयार पार्नुहोस्" थिच्नुहोस्। तोकिएको कक्षाको न्यूनतम डेटा मात्र समयसीमा सहित इन्क्रिप्टेड IndexedDB मा सुरक्षित हुन्छ। इन्टरनेट आएपछि "सिङ्क गर्नुहोस्" ले दोहोरो प्रविष्टि नगरी सुरक्षित सिङ्क गर्छ।'
                : 'Before entering a low-signal classroom, click "Prepare Offline Pack" inside the Teacher Workspace. Only the assigned class minimal pack is encrypted locally with an expiry timestamp. Reconnect and click "Sync Now" to upload idempotently.'}
            </p>
          </section>

          <section className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#122333] p-5 space-y-2.5">
            <div className="flex items-center gap-2 text-[#006E64] dark:text-[#2AB3A6] font-bold text-sm">
              <ShieldCheck className="w-5 h-5" aria-hidden="true" />
              {isNe ? 'गोपनीयता र सुरक्षा सारांश' : 'Privacy & Child-Safety Overview'}
            </div>
            <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
              {isNe
                ? 'कुनै विद्यार्थीको फोटो सुरक्षित हुँदैन। सार्वजनिक QR स्क्यानले शून्य व्यक्तिगत विवरण देखाउँछ। शिक्षकको पहुँच खारेज भए अर्को अनलाइन अनुरोधमै तुरुन्त लागू हुन्छ र साइन आउट गर्दा स्थानीय अफलाइन डेटा खाली हुन्छ।'
                : 'No student images or biometric data are stored. Public QR scans reveal zero child PII. Revoking a teacher takes effect on the very next online request, and signing out clears per-user offline data.'}
            </p>
          </section>
        </div>
      </main>
    </div>
  );
}
