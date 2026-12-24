'use client';

import Link from 'next/link';
import AppHeader from '@/components/layout/AppHeader';
import HeroIllustration from '@/components/landing/HeroIllustration';
import InteractiveSample from '@/components/landing/InteractiveSample';
import ProblemGroups from '@/components/landing/ProblemGroups';
import { useI18n } from '@/lib/i18n';
import {
  ScanLine,
  Users,
  BookOpenCheck,
  ArrowRight,
  WifiOff,
  Building2,
  ShieldCheck,
  HelpCircle,
  CalendarClock,
  ChevronDown,
  Target,
} from 'lucide-react';

const PLANNED_ITEMS = [
  {
    en: 'Offline homework sheet checking with teacher confirmation',
    ne: 'शिक्षकको पुष्टि सहित अफलाइन गृहकार्य पाना जाँच',
  },
  {
    en: 'Local-language question packs',
    ne: 'स्थानीय भाषाका प्रश्न सँगालोहरू',
  },
  {
    en: 'Multilingual audio support',
    ne: 'बहुभाषिक अडियो सहायता',
  },
  {
    en: 'Family summaries',
    ne: 'अभिभावकका लागि सरल सारांश',
  },
  {
    en: 'Teacher lesson planning',
    ne: 'शिक्षक पाठ योजना सहायता',
  },
  {
    en: 'Handwriting review',
    ne: 'हस्तलेखन समीक्षा',
  },
  {
    en: 'Government-approved registry & exam integration',
    ne: 'सरकारी स्वीकृतिपछि अभिलेख र परीक्षा प्रणाली एकीकरण',
  },
  {
    en: 'Privacy-preserving aggregate reports',
    ne: 'गोपनीयता सुरक्षित समग्र प्रतिवेदन',
  },
];

const FAQS = [
  {
    qEn: 'Do students need smartphones or internet in the classroom?',
    qNe: 'के विद्यार्थीसँग कक्षाकोठामा स्मार्टफोन वा इन्टरनेट चाहिन्छ?',
    aEn: 'No. Students only hold up a printed black-and-white paper card (A/B/C/D). Only the teacher device scans cards, and an offline lesson pack lets checks work without classroom internet.',
    aNe: 'पर्दैन। विद्यार्थीले श्यामश्वेत छापिएको कागजको कार्ड (A/B/C/D) मात्र उठाउँछन्। शिक्षकको उपकरणले मात्र स्क्यान गर्छ र अफलाइन प्याकले इन्टरनेटबिनै काम गर्छ।',
  },
  {
    qEn: 'What happens if a student loses their Shiksha Passport QR card?',
    qNe: 'यदि विद्यार्थीको शिक्षा पासपोर्ट QR कार्ड हरायो भने के हुन्छ?',
    aEn: 'Public or unauthenticated scans show a generic child-safe Lost-Card notice with zero personal information. The school admin can reissue a new QR immediately, revoking the lost token without losing the learner record.',
    aNe: 'सार्वजनिक वा अनधिकृत स्क्यानले कुनै व्यक्तिगत विवरण नदेखाई साधारण हराएको कार्ड सूचना मात्र देखाउँछ। विद्यालय प्रशासकले पुरानो QR तुरुन्त खारेज गरी नयाँ जारी गर्न सक्नुहुन्छ।',
  },
  {
    qEn: 'Does Sikau Nepal save photos or videos of children?',
    qNe: 'के सिकाऔँ नेपालले बालबालिकाको फोटो वा भिडियो सुरक्षित गर्छ?',
    aEn: 'No. Camera frames are processed on-device to decode the black-and-white marker ID and rotation, then discarded immediately. No images, video, or biometric face data are uploaded or saved.',
    aNe: 'गर्दैन। क्यामेरा फ्रेम उपकरणमै श्यामश्वेत मार्कर र दिशा पढ्न प्रयोग भई तुरुन्त हटाइन्छ। कुनै फोटो, भिडियो वा अनुहारको डेटा पठाइँदैन वा सुरक्षित गरिँदैन।',
  },
  {
    qEn: 'Is this an official government or NEB platform?',
    qNe: 'के यो आधिकारिक सरकारी वा NEB प्रणाली हो?',
    aEn: 'No. Sikau Nepal is an independent prototype and proposed school learning platform. School term marks and classroom practice reviews are clearly labelled separately, and any future registry integration requires formal authorization.',
    aNe: 'होइन। सिकाऔँ नेपाल एक स्वतन्त्र प्रोटोटाइप र प्रस्तावित विद्यालय सिकाइ मञ्च हो। विद्यालयको त्रैमासिक अङ्क र कक्षा अभ्यास अलग देखाइन्छ, र भविष्यको कुनै पनि सरकारी एकीकरणका लागि औपचारिक स्वीकृति आवश्यक हुन्छ।',
  },
];

export default function LandingContent() {
  const { lang } = useI18n();
  const isNe = lang === 'ne';

  const modules = [
    {
      icon: ScanLine,
      name: 'ClassPulse',
      nameNe: 'क्लासपल्स',
      roleEn: 'Fast whole-class checks',
      roleNe: 'छिटो सम्पूर्ण-कक्षा जाँच',
      descEn: 'Rotate printed B&W A/B/C/D paper cards, scan on-device in under two minutes, separate missing pupils from wrong answers, and spot the top error causes with Pareto.',
      descNe: 'छापिएको श्यामश्वेत A/B/C/D कार्ड घुमाउनुहोस्, उपकरणमै स्क्यान गर्नुहोस्, छुटेका विद्यार्थी अलग राख्नुहोस् र पारेटोबाट मुख्य गल्ती कारण चिन्नुहोस्।',
    },
    {
      icon: Users,
      name: 'Sikau Sathi',
      nameNe: 'सिकाऔँ साथी',
      roleEn: 'Structured peer & teacher support',
      roleNe: 'व्यवस्थित साथी र शिक्षक सहयोग',
      descEn: 'Deterministic, teacher-editable peer pairs with rotation and load caps, concrete multilingual activities, teacher-led fallback groups, and independent retests.',
      descNe: 'पालो र भार सीमासहित शिक्षकले सच्याउन मिल्ने जोडी सुझाव, बहुभाषिक अभ्यास, शिक्षक-नेतृत्व समूह र स्वतन्त्र पुनः जाँच।',
    },
    {
      icon: BookOpenCheck,
      name: 'Shiksha Passport',
      nameNe: 'शिक्षा पासपोर्ट',
      roleEn: 'Private continuity across terms & transfers',
      roleNe: 'त्रैमासिक र स्थानान्तरणमा सुरक्षित निरन्तरता',
      descEn: 'Teacher-approved dated skill reviews kept distinct from official school term marks, opaque child-safe QR cards, and scoped school-to-school transfer approvals.',
      descNe: 'आधिकारिक त्रैमासिक अङ्कभन्दा अलग राखिएको शिक्षक-समीक्षित सीप अभिलेख, बाल-सुरक्षित गोप्य QR कार्ड र स्वीकृतिमा आधारित विद्यालय स्थानान्तरण।',
    },
  ];

  const journey = [
    { step: '01', en: 'Ask', ne: 'सोध्नुहोस्', subEn: 'Paper cards + quick scan', subNe: 'कागज कार्ड + छिटो स्क्यान' },
    { step: '02', en: 'Practise', ne: 'अभ्यास गर्नुहोस्', subEn: 'Targeted peer or teacher help', subNe: 'लक्षित साथी वा शिक्षक सहयोग' },
    { step: '03', en: 'Verify', ne: 'पक्का गर्नुहोस्', subEn: 'Independent equivalent retest', subNe: 'स्वतन्त्र समतुल्य पुनः जाँच' },
    { step: '04', en: 'Carry progress', ne: 'प्रगति साथ लैजानुहोस्', subEn: 'Reviewed next step on Passport', subNe: 'पासपोर्टमा अर्को चरण सुरक्षित' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F8FA] dark:bg-[#0B1620] text-slate-900 dark:text-slate-100">
      <AppHeader />

      <main id="main-content" className="flex-1">
        {/* HERO SECTION */}
        <section className="relative overflow-hidden bg-gradient-to-b from-white via-[#F7F8FA] to-[#F7F8FA] dark:from-[#122333] dark:via-[#0B1620] dark:to-[#0B1620] border-b border-slate-200 dark:border-slate-800">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-16">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
              <div className="lg:col-span-6 space-y-5">
                <div className="inline-flex items-center gap-2 rounded-full bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 px-3 py-1 text-xs font-bold text-[#006E64] dark:text-[#2AB3A6]">
                  <span>{isNe ? 'सिकाऔँ नेपाल · अफलाइन-प्रथम कक्षाकोठा उपकरण' : 'Sikau Nepal · Offline-first classroom & continuity platform'}</span>
                </div>

                <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-[#122F46] dark:text-white tracking-tight leading-tight">
                  {isNe
                    ? 'घण्टी बज्नुअघि कसलाई सहयोग चाहिन्छ?'
                    : 'Who needs help before the bell rings?'}
                </h1>

                <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed">
                  {isNe
                    ? 'श्यामश्वेत कागजको कार्ड र शिक्षकको एउटा फोनबाट पूरै कक्षाको बुझाइ जाँच्नुहोस्, मुख्य गल्ती कारण पत्ता लगाउनुहोस्, लक्षित अभ्यास गराउनुहोस् र विद्यार्थीको अर्को चरण निजी शिक्षा पासपोर्टमा सुरक्षित राख्नुहोस्।'
                    : 'Check every pupil with printed black-and-white paper cards and one teacher phone, diagnose the few errors holding the class back, pair focused practice, and carry teacher-reviewed next steps safely across terms and school transfers.'}
                </p>

                {/* Primary CTAs */}
                <div className="flex flex-wrap gap-3 pt-1">
                  <Link
                    href="/login"
                    className="inline-flex items-center justify-center gap-2 min-h-[46px] px-5 py-2.5 rounded-xl text-sm font-bold bg-[#006E64] hover:bg-[#005850] text-white shadow-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFB460]"
                  >
                    <span>{isNe ? 'साइन इन गर्नुहोस्' : 'Sign in'}</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </Link>

                  <Link
                    href="/login?tab=school&mode=register"
                    className="inline-flex items-center justify-center min-h-[46px] px-5 py-2.5 rounded-xl text-sm font-bold bg-[#122F46] hover:bg-[#1a3f5c] dark:bg-slate-800 dark:hover:bg-slate-700 text-white border border-[#122F46] dark:border-slate-600 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFB460]"
                  >
                    {isNe ? 'विद्यालय दर्ता गर्नुहोस्' : 'Register school'}
                  </Link>

                  <a
                    href="#interactive-sample"
                    className="inline-flex items-center justify-center min-h-[46px] px-4 py-2.5 rounded-xl text-sm font-bold bg-white dark:bg-[#122333] text-[#122F46] dark:text-slate-100 border border-slate-300 dark:border-slate-600 hover:border-[#006E64] dark:hover:border-[#2AB3A6] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFB460]"
                  >
                    {isNe ? 'अन्तरक्रियात्मक नमुना हेर्नुहोस्' : 'Try interactive sample'}
                  </a>

                  <Link
                    href="/partner-demo"
                    className="inline-flex items-center justify-center min-h-[46px] px-4 py-2.5 rounded-xl text-sm font-bold bg-amber-100/80 dark:bg-amber-900/30 text-amber-950 dark:text-[#FFC47A] border border-amber-300 dark:border-amber-700/60 hover:bg-amber-200/70 dark:hover:bg-amber-900/50 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFB460]"
                  >
                    {isNe ? 'साझेदार एम्बेड डेमो' : 'Partner embed demo'}
                  </Link>
                </div>
              </div>

              <div className="lg:col-span-6">
                <HeroIllustration />
              </div>
            </div>
          </div>
        </section>

        {/* THREE MODULES & CLASSROOM JOURNEY */}
        <section aria-labelledby="modules-heading" className="py-12 sm:py-16">
          <div className="max-w-6xl mx-auto px-4 sm:px-6">
            <div className="max-w-3xl mb-8">
              <h2
                id="modules-heading"
                className="text-2xl sm:text-3xl font-extrabold text-[#122F46] dark:text-white tracking-tight"
              >
                {isNe
                  ? 'तीन जोडिएका मोड्युल: ClassPulse → Sikau Sathi → Shiksha Passport'
                  : 'Three connected modules: ClassPulse → Sikau Sathi → Shiksha Passport'}
              </h2>
              <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-slate-300">
                {isNe
                  ? 'एउटै साधारण प्रवाहमा कक्षा जाँच, साथी अभ्यास, पुनः जाँच र सुरक्षित अभिलेख जोडिन्छन्।'
                  : 'One practical classroom loop connects live paper-card checks, targeted practice, and portable learner records.'}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mb-10">
              {modules.map((m) => {
                const Icon = m.icon;
                return (
                  <div
                    key={m.name}
                    className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#122333] p-5 shadow-xs flex flex-col"
                  >
                    <div className="w-11 h-11 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 flex items-center justify-center text-[#006E64] dark:text-[#2AB3A6] mb-4">
                      <Icon className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <h3 className="text-lg font-extrabold text-[#122F46] dark:text-white">
                      {isNe ? `${m.nameNe} (${m.name})` : m.name}
                    </h3>
                    <div className="text-xs font-bold uppercase tracking-wide text-[#006E64] dark:text-[#2AB3A6] mt-1">
                      {isNe ? m.roleNe : m.roleEn}
                    </div>
                    <p className="mt-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed flex-1">
                      {isNe ? m.descNe : m.descEn}
                    </p>
                  </div>
                );
              })}
            </div>

            {/* Classroom Journey strip */}
            <div className="rounded-2xl bg-[#122F46] dark:bg-[#122333] border border-[#1d4361] dark:border-slate-700 p-5 sm:p-6 text-white">
              <div className="text-xs font-bold uppercase tracking-wider text-[#FFB460] mb-4">
                {isNe ? 'कक्षाकोठा यात्रा' : 'Classroom Journey'}
              </div>
              <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {journey.map((j) => (
                  <li
                    key={j.step}
                    className="rounded-xl bg-white/10 dark:bg-[#183044] p-4 border border-white/15 dark:border-slate-700"
                  >
                    <span className="text-xs font-mono font-bold text-[#FFB460]">{j.step}</span>
                    <div className="text-base font-extrabold mt-0.5">{isNe ? j.ne : j.en}</div>
                    <div className="text-xs text-slate-200 dark:text-slate-300 mt-1">
                      {isNe ? j.subNe : j.subEn}
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </section>

        {/* INTERACTIVE SAMPLE */}
        <InteractiveSample />

        {/* 12 TARGETED PROBLEMS IN 3 GROUPS */}
        <ProblemGroups />

        {/* STANDALONE VS EMBEDDED */}
        <section aria-labelledby="deployment-heading" className="py-12 sm:py-16">
          <div className="max-w-6xl mx-auto px-4 sm:px-6">
            <h2
              id="deployment-heading"
              className="text-2xl sm:text-3xl font-extrabold text-[#122F46] dark:text-white tracking-tight mb-2"
            >
              {isNe
                ? 'स्वतन्त्र (Standalone) वा विद्यमान विद्यालय सफ्टवेयरभित्र (Embedded)'
                : 'Built for both Standalone rural classrooms and Embedded school software'}
            </h2>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 max-w-3xl mb-8">
              {isNe
                ? 'दुवै मोडले एउटै कार्यक्षेत्र र एउटै सुरक्षित डेटाबेस प्रयोग गर्छन् — एउटामा सुरक्षित गरिएको समीक्षा अर्कोमा तुरुन्त देखिन्छ।'
                : 'Both modes run the exact same workspace and data rules — a review saved in an embedded school portal appears immediately in the standalone app.'}
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#122333] p-6 space-y-3">
                <div className="inline-flex items-center gap-2 text-sm font-bold text-[#006E64] dark:text-[#2AB3A6]">
                  <WifiOff className="w-5 h-5" aria-hidden="true" />
                  {isNe ? 'स्वतन्त्र मोड (ग्रामीण र अफलाइन कक्षा)' : 'Standalone Mode (Rural & Offline Classrooms)'}
                </div>
                <h3 className="text-xl font-extrabold text-[#122F46] dark:text-white">
                  {isNe ? 'एउटा फोन + श्यामश्वेत कागज कार्ड' : 'One teacher device + printed B&W paper cards'}
                </h3>
                <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-300 list-disc list-inside">
                  <li>{isNe ? 'कक्षाअघि अफलाइन पाठ प्याक तयार पार्नुहोस् (समयसीमा सहित इन्क्रिप्टेड)।' : 'Prepare an expiring encrypted offline lesson pack before class.'}</li>
                  <li>{isNe ? 'इन्टरनेटबिनै कार्ड स्क्यान वा म्यानुअल प्रविष्टि गर्नुहोस्।' : 'Scan cards or record manual/paper-tally checks with zero signal.'}</li>
                  <li>{isNe ? 'नेटवर्क आउँदा सुरक्षित रूपमा सिङ्क गर्नुहोस् र द्वन्द्व समीक्षा गर्नुहोस्।' : 'Idempotent sync with conflict review once connectivity returns.'}</li>
                </ul>
                <div className="pt-2">
                  <Link
                    href="/print/cards"
                    className="inline-flex items-center gap-1.5 text-sm font-bold text-[#006E64] dark:text-[#2AB3A6] hover:underline"
                  >
                    {isNe ? 'छाप्न मिल्ने १–४० कार्ड किट हेर्नुहोस्' : 'Open printable 01–40 card kit'}
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </Link>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#122333] p-6 space-y-3">
                <div className="inline-flex items-center gap-2 text-sm font-bold text-[#122F46] dark:text-[#FFB460]">
                  <Building2 className="w-5 h-5" aria-hidden="true" />
                  {isNe ? 'एम्बेड मोड (विद्यालय ERP सँगै)' : 'Embedded Mode (Inside Existing School Software)'}
                </div>
                <h3 className="text-xl font-extrabold text-[#122F46] dark:text-white">
                  {isNe ? 'सुरक्षित iframe + एक-क्लिक स्वतन्त्र विकल्प' : 'Strict allowlisted iframe + one-click standalone fallback'}
                </h3>
                <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-300 list-disc list-inside">
                  <li>{isNe ? 'CSP frame-ancestors बाट विद्यालयले अनुमोदन गरेका मूल मात्र अनुमति।' : 'Protected by CSP frame-ancestors allowlist configured per school.'}</li>
                  <li>{isNe ? 'URL मा कुनै टोकन वा व्यक्तिगत विवरण कहिल्यै पठाइँदैन।' : 'Zero secrets, tokens, or student PII in iframe URLs.'}</li>
                  <li>{isNe ? 'क्यामेरा वा कुकी रोकावट आएमा तुरुन्त स्वतन्त्र एपमा खोल्ने सुविधा।' : 'One-click "Open in standalone app" fallback if a host blocks camera or cookies.'}</li>
                </ul>
                <div className="pt-2">
                  <Link
                    href="/partner-demo"
                    className="inline-flex items-center gap-1.5 text-sm font-bold text-[#006E64] dark:text-[#2AB3A6] hover:underline"
                  >
                    {isNe ? 'साझेदार विद्यालय ERP एम्बेड डेमो चलाउनुहोस्' : 'Try the Partner School ERP embed demo'}
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* PRIVACY & CHILD SAFETY */}
        <section
          aria-labelledby="privacy-heading"
          className="py-12 sm:py-16 bg-slate-50/80 dark:bg-[#0F1E2B] border-y border-slate-200 dark:border-slate-800"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6">
            <div className="flex items-center gap-2 text-sm font-bold text-[#006E64] dark:text-[#2AB3A6] mb-2">
              <ShieldCheck className="w-5 h-5" aria-hidden="true" />
              {isNe ? 'गोपनीयता र बाल-सुरक्षा प्रतिबद्धता' : 'Privacy & Child-Safety Commitments'}
            </div>
            <h2
              id="privacy-heading"
              className="text-2xl sm:text-3xl font-extrabold text-[#122F46] dark:text-white tracking-tight mb-6"
            >
              {isNe
                ? 'न्यूनतम डेटा, स्पष्ट सीमा, र शिक्षकको नियन्त्रण'
                : 'Minimal data, strict boundaries, and teacher authority'}
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                {
                  tEn: 'Server-enforced isolation',
                  tNe: 'सर्भर-स्तरीय कडा अलगाव',
                  dEn: 'Teachers see only their approved assigned classes; students see only their own private record; schools never browse other schools.',
                  dNe: 'शिक्षकले तोकिएको कक्षा मात्र, विद्यार्थीले आफ्नै अभिलेख मात्र र विद्यालयले आफ्नै विवरण मात्र देख्छन्।',
                },
                {
                  tEn: 'Zero photos or faces saved',
                  tNe: 'फोटो वा अनुहार सुरक्षित हुँदैन',
                  dEn: 'Marker scanning runs locally in memory and discards frames immediately. No biometric tracking is used.',
                  dNe: 'मार्कर स्क्यानिङ उपकरणकै मेमोरीमा भई फ्रेम तुरुन्त मेटिन्छ। बायोमेट्रिक प्रयोग हुँदैन।',
                },
                {
                  tEn: 'Opaque QR & scoped transfers',
                  tNe: 'गोप्य QR र स्वीकृत स्थानान्तरण',
                  dEn: 'Lost QR cards expose zero child PII. Cross-school transfers require source-school review, field selection, and one-time expiring grants.',
                  dNe: 'हराएको QR ले कुनै विवरण देखाउँदैन। स्थानान्तरणका लागि स्रोत विद्यालयको स्पष्ट स्वीकृति र समयसीमा भएको टोकन चाहिन्छ।',
                },
                {
                  tEn: 'Nepal legal & ethical alignment',
                  tNe: 'नेपालको कानुनी सचेतना',
                  dEn: 'Designed with Nepal Privacy Act 2075 & Children Act 2075 safeguards in mind; schools must still complete formal legal review before live deployment.',
                  dNe: 'नेपालको गोपनीयता ऐन २०७५ र बालबालिकासम्बन्धी ऐन २०७५ को मर्मअनुसार तयार; वास्तविक प्रयोगअघि विद्यालयले औपचारिक कानुनी समीक्षा गर्नुपर्छ।',
                },
              ].map((item) => (
                <div
                  key={item.tEn}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#122333] p-4"
                >
                  <h3 className="font-bold text-sm sm:text-base text-[#122F46] dark:text-white">
                    {isNe ? item.tNe : item.tEn}
                  </h3>
                  <p className="mt-2 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {isNe ? item.dNe : item.dEn}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ROADMAP (PLANNED ONLY) + PROPOSED 90-DAY PILOT TARGETS */}
        <section aria-labelledby="roadmap-heading" className="py-12 sm:py-16">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-10">
            <div>
              <div className="flex items-center gap-2 text-sm font-bold text-[#006E64] dark:text-[#2AB3A6] mb-2">
                <CalendarClock className="w-5 h-5" aria-hidden="true" />
                {isNe ? 'भविष्यको कार्ययोजना (योजनाबद्ध मात्र)' : 'Future Roadmap (Planned Only)'}
              </div>
              <h2
                id="roadmap-heading"
                className="text-2xl sm:text-3xl font-extrabold text-[#122F46] dark:text-white tracking-tight"
              >
                {isNe ? 'अर्को चरणका योजनाबद्ध सुविधाहरू' : 'Planned future capabilities'}
              </h2>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 max-w-3xl">
                {isNe
                  ? 'तलका सुविधाहरू हाल योजनाबद्ध चरणमा छन् र अहिले सक्रिय छैनन्।'
                  : 'The items below are planned future work. None are active yet and no artificial progress percentages are shown.'}
              </p>

              <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {PLANNED_ITEMS.map((item) => (
                  <div
                    key={item.en}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#122333] p-4 flex flex-col justify-between gap-3"
                  >
                    <p className="text-sm font-semibold text-[#122F46] dark:text-slate-100">
                      {isNe ? item.ne : item.en}
                    </p>
                    <div>
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-600">
                        {isNe ? 'योजनाबद्ध (Planned)' : 'Planned'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Proposed 90-day pilot */}
            <div className="rounded-2xl border-2 border-[#006E64]/30 dark:border-[#2AB3A6]/40 bg-white dark:bg-[#122333] p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div className="inline-flex items-center gap-2 text-sm font-bold text-[#006E64] dark:text-[#2AB3A6]">
                  <Target className="w-5 h-5" aria-hidden="true" />
                  {isNe ? 'प्रस्तावित ९०-दिने पाइलट योजना' : 'Proposed 90-Day Pilot'}
                </div>
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-amber-100 dark:bg-amber-900/40 text-amber-950 dark:text-amber-200 border border-amber-300 dark:border-amber-700/60">
                  {isNe ? 'लक्ष्यहरू (मापन गरिएको नतिजा होइन)' : 'Targets — Not Measured Results'}
                </span>
              </div>

              <p className="text-sm sm:text-base text-slate-700 dark:text-slate-200 mb-5">
                {isNe
                  ? 'वास्तविक कक्षाकोठामा उपकरणको व्यावहारिकता जाँच गर्न ३ विद्यालय र ६ शिक्षकहरूसँग ९०-दिने पाइलट प्रस्ताव गरिएको छ।'
                  : 'We propose a 90-day field pilot with 3 schools and 6 teachers to measure classroom reliability, speed, and follow-through under real lighting and connectivity conditions.'}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="rounded-xl p-4 bg-slate-50 dark:bg-[#183044] border border-slate-200 dark:border-slate-700">
                  <div className="text-xs font-bold uppercase text-slate-500 dark:text-slate-400">
                    {isNe ? 'लक्ष्य १ · स्क्यान शुद्धता' : 'Target 1 · Capture reliability'}
                  </div>
                  <div className="mt-1 text-2xl font-extrabold text-[#122F46] dark:text-white">≥ 95%</div>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                    {isNe ? 'देखाइएका कार्डहरू सही रूपमा अभिलेख हुने लक्ष्य' : 'Displayed paper cards recorded accurately'}
                  </p>
                </div>

                <div className="rounded-xl p-4 bg-slate-50 dark:bg-[#183044] border border-slate-200 dark:border-slate-700">
                  <div className="text-xs font-bold uppercase text-slate-500 dark:text-slate-400">
                    {isNe ? 'लक्ष्य २ · कक्षा समय' : 'Target 2 · Classroom speed'}
                  </div>
                  <div className="mt-1 text-2xl font-extrabold text-[#122F46] dark:text-white">
                    {isNe ? '< २ मिनेट' : '< 2 minutes'}
                  </div>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                    {isNe ? 'मध्यक (median) कक्षा जाँच समय' : 'Median whole-class check turnaround'}
                  </p>
                </div>

                <div className="rounded-xl p-4 bg-slate-50 dark:bg-[#183044] border border-slate-200 dark:border-slate-700">
                  <div className="text-xs font-bold uppercase text-slate-500 dark:text-slate-400">
                    {isNe ? 'लक्ष्य ३ · निरन्तरता' : 'Target 3 · Follow-up check'}
                  </div>
                  <div className="mt-1 text-2xl font-extrabold text-[#122F46] dark:text-white">
                    {isNe ? '१ हप्तापछि' : 'After 1 week'}
                  </div>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                    {isNe ? 'स्वतन्त्र पुनः जाँच पूरा गर्ने लक्ष्य' : 'Independent follow-up verification completed'}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* FAQS */}
        <section
          aria-labelledby="faq-heading"
          className="py-12 sm:py-16 bg-slate-50/80 dark:bg-[#0F1E2B] border-t border-slate-200 dark:border-slate-800"
        >
          <div className="max-w-4xl mx-auto px-4 sm:px-6">
            <div className="flex items-center gap-2 text-sm font-bold text-[#006E64] dark:text-[#2AB3A6] mb-2">
              <HelpCircle className="w-5 h-5" aria-hidden="true" />
              {isNe ? 'बारम्बार सोधिने प्रश्नहरू' : 'Frequently Asked Questions'}
            </div>
            <h2
              id="faq-heading"
              className="text-2xl sm:text-3xl font-extrabold text-[#122F46] dark:text-white tracking-tight mb-6"
            >
              {isNe ? 'व्यावहारिक प्रश्न र स्पष्ट उत्तर' : 'Practical answers for schools & teachers'}
            </h2>

            <div className="space-y-3">
              {FAQS.map((faq) => (
                <details
                  key={faq.qEn}
                  className="group rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#122333] overflow-hidden"
                >
                  <summary className="list-none cursor-pointer px-5 py-4 min-h-[52px] flex items-center justify-between gap-4 font-bold text-sm sm:text-base text-[#122F46] dark:text-white hover:bg-slate-50 dark:hover:bg-[#183044]">
                    <span>{isNe ? faq.qNe : faq.qEn}</span>
                    <ChevronDown
                      className="w-4 h-4 shrink-0 text-slate-500 transition-transform group-open:rotate-180 motion-reduce:transition-none"
                      aria-hidden="true"
                    />
                  </summary>
                  <div className="px-5 pb-4 pt-1 text-sm text-slate-600 dark:text-slate-300 leading-relaxed border-t border-slate-100 dark:border-slate-800">
                    {isNe ? faq.aNe : faq.aEn}
                  </div>
                </details>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* FOOTER */}
      <footer className="bg-[#122F46] dark:bg-[#081018] text-slate-200 border-t border-slate-800">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <div className="font-extrabold text-white text-base">
              {isNe ? 'सिकाऔँ नेपाल (Sikau Nepal)' : 'Sikau Nepal (सिकाऔँ नेपाल)'}
            </div>
            <p className="text-xs text-slate-300 mt-1 max-w-md">
              {isNe
                ? 'प्रस्तावित विद्यालय सिकाइ र निरन्तरता मञ्च। आधिकारिक सरकारी वा NEB प्रणाली होइन।'
                : 'Proposed classroom check and learning continuity platform. Not an official government or NEB document system.'}
            </p>
          </div>
          <nav aria-label={isNe ? 'फुटर लिङ्कहरू' : 'Footer links'} className="flex flex-wrap gap-4 text-xs sm:text-sm font-medium">
            <Link href="/login" className="hover:text-[#FFB460] underline-offset-4 hover:underline">
              {isNe ? 'साइन इन' : 'Sign in'}
            </Link>
            <Link href="/partner-demo" className="hover:text-[#FFB460] underline-offset-4 hover:underline">
              {isNe ? 'साझेदार डेमो' : 'Partner demo'}
            </Link>
            <Link href="/passport" className="hover:text-[#FFB460] underline-offset-4 hover:underline">
              {isNe ? 'पासपोर्ट QR' : 'Passport QR'}
            </Link>
            <Link href="/print/cards" className="hover:text-[#FFB460] underline-offset-4 hover:underline">
              {isNe ? 'कार्ड छाप्नुहोस्' : 'Print cards'}
            </Link>
            <Link href="/help" className="hover:text-[#FFB460] underline-offset-4 hover:underline">
              {isNe ? 'सहायता र गाइड' : 'Help & Guide'}
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
