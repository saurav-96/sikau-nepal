'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import AppHeader from '@/components/layout/AppHeader';
import { useI18n } from '@/lib/i18n';
import {
  Building2,
  CalendarDays,
  CreditCard,
  ClipboardCheck,
  Sparkles,
  ExternalLink,
  RefreshCw,
  ShieldCheck,
  Info,
} from 'lucide-react';

const PARTNER_SCHOOLS = [
  {
    id: 'himalaya',
    nameEn: 'Himalaya Model School ERP (Partner Demo)',
    nameNe: 'हिमालय मोडेल स्कूल ERP (साझेदार डेमो)',
    code: 'IEMIS 35020002 · Pokhara',
    accent: 'bg-[#122F46]',
  },
  {
    id: 'janata',
    nameEn: 'Janata Secondary School ERP (Partner Demo)',
    nameNe: 'जनता माध्यमिक विद्यालय ERP (साझेदार डेमो)',
    code: 'IEMIS 27010001 · Lalitpur',
    accent: 'bg-[#0F3D3E]',
  },
];

export default function PartnerPortalDemo() {
  const { lang } = useI18n();
  const isNe = lang === 'ne';

  const [partnerId, setPartnerId] = useState('himalaya');
  const [erpSection, setErpSection] = useState('sikau'); // 'sikau' | 'attendance' | 'fees' | 'timetable'
  const [embedPortal, setEmbedPortal] = useState('teacher'); // 'teacher' | 'school'
  const [iframeHeight, setIframeHeight] = useState(820);
  const [iframeKey, setIframeKey] = useState(0);
  const [lastEventNote, setLastEventNote] = useState('');
  const iframeRef = useRef(null);

  const basePath = (process.env.NEXT_PUBLIC_BASE_PATH || '').replace(/\/+$/, '');
  const activePartner = PARTNER_SCHOOLS.find((p) => p.id === partnerId) || PARTNER_SCHOOLS[0];
  const embedSrc = `${basePath}${embedPortal === 'school' ? '/embed/school' : '/embed/teacher'}`;
  const standaloneHref = embedPortal === 'school' ? '/school' : '/teacher';

  useEffect(() => {
    const handleMessage = (event) => {
      // Strictly validate origin — ignore messages from untrusted origins
      if (typeof window === 'undefined' || event.origin !== window.location.origin) {
        return;
      }
      const data = event.data;
      if (!data || typeof data !== 'object' || typeof data.type !== 'string') {
        return;
      }

      if (data.type === 'sikau:resize' && Number.isFinite(Number(data.height))) {
        const clamped = Math.max(640, Math.min(2200, Math.round(Number(data.height)) + 24));
        setIframeHeight(clamped);
        setLastEventNote(`postMessage sikau:resize -> ${clamped}px`);
      } else if (data.type === 'sikau:open-standalone') {
        const safePath =
          typeof data.path === 'string' && data.path.startsWith('/') && !data.path.startsWith('//')
            ? data.path
            : standaloneHref;
        setLastEventNote(`postMessage sikau:open-standalone -> ${safePath}`);
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [standaloneHref]);

  const sidebarItems = [
    {
      id: 'sikau',
      icon: Sparkles,
      labelEn: 'Sikau Nepal',
      labelNe: 'सिकाऔँ नेपाल',
      badgeEn: 'Live Embed',
      badgeNe: 'लाइभ एम्बेड',
      isSikau: true,
    },
    {
      id: 'attendance',
      icon: ClipboardCheck,
      labelEn: 'Attendance',
      labelNe: 'हाजिरी',
      badgeEn: 'Partner ERP',
      badgeNe: 'ERP मोड्युल',
    },
    {
      id: 'fees',
      icon: CreditCard,
      labelEn: 'Fees & Billing',
      labelNe: 'शुल्क विवरण',
      badgeEn: 'Partner ERP',
      badgeNe: 'ERP मोड्युल',
    },
    {
      id: 'timetable',
      icon: CalendarDays,
      labelEn: 'Timetable',
      labelNe: 'समय तालिका',
      badgeEn: 'Partner ERP',
      badgeNe: 'ERP मोड्युल',
    },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F8FA] dark:bg-[#0B1620] text-slate-900 dark:text-slate-100">
      <AppHeader />

      <main id="main-content" className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 py-5 sm:py-6 space-y-4">
        {/* Top explanatory bar for judges */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#122333] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 dark:bg-amber-900/40 text-amber-950 dark:text-[#FFC47A] border border-amber-300 dark:border-amber-700/60">
                <Building2 className="w-3.5 h-3.5" aria-hidden="true" />
                {isNe ? 'नमुना साझेदार विद्यालय ERP खोल' : 'Sample Partner School ERP Shell'}
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-teal-50 dark:bg-teal-950/60 text-[#006E64] dark:text-[#2AB3A6] border border-teal-200 dark:border-teal-800">
                <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                CSP frame-ancestors + allow=&quot;camera&quot;
              </span>
            </div>
            <h1 className="text-lg sm:text-xl font-extrabold text-[#122F46] dark:text-white">
              {isNe ? activePartner.nameNe : activePartner.nameEn}
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              {isNe
                ? 'विद्यमान विद्यालय सफ्टवेयरभित्र सिकाऔँ नेपालको पूरा कार्यक्षेत्र iframe बाट चल्छ। स्ट्यान्डअलोन एपमा सुरक्षित गरिएको समीक्षा यहाँ तुरुन्त देखिन्छ।'
                : 'Hosts the full interactive Sikau Nepal workspace inside an existing school ERP iframe (no secrets or PII in URL). Any review saved here appears immediately in the standalone app.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <label className="sr-only" htmlFor="partner-erp-switcher">
              {isNe ? 'साझेदार विद्यालय छान्नुहोस्' : 'Switch partner ERP school'}
            </label>
            <select
              id="partner-erp-switcher"
              value={partnerId}
              onChange={(e) => setPartnerId(e.target.value)}
              className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0F2130] text-xs sm:text-sm font-semibold"
            >
              {PARTNER_SCHOOLS.map((p) => (
                <option key={p.id} value={p.id}>
                  {isNe ? p.nameNe : p.nameEn}
                </option>
              ))}
            </select>

            <Link
              href={standaloneHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-[#006E64] hover:bg-[#005850] text-white text-xs sm:text-sm font-bold no-underline"
            >
              <ExternalLink className="w-4 h-4" aria-hidden="true" />
              <span>{isNe ? 'स्ट्यान्डअलोन एप खोल्नुहोस्' : 'Open Standalone App'}</span>
            </Link>
          </div>
        </div>

        {/* Mock Partner ERP Shell */}
        <div className="rounded-2xl border-2 border-slate-300 dark:border-slate-700 bg-white dark:bg-[#122333] overflow-hidden shadow-sm">
          {/* Mock ERP Chrome Header */}
          <div className={`${activePartner.accent} text-white px-4 py-3 flex flex-wrap items-center justify-between gap-2`}>
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-white/15 flex items-center justify-center font-extrabold text-sm text-[#FFB460] shrink-0">
                ERP
              </div>
              <div className="min-w-0">
                <div className="font-bold text-sm truncate">
                  {isNe ? activePartner.nameNe : activePartner.nameEn}
                </div>
                <div className="text-[11px] text-white/75 truncate">{activePartner.code}</div>
              </div>
            </div>

            {erpSection === 'sikau' && (
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-lg bg-white/10 p-0.5 border border-white/15">
                  <button
                    type="button"
                    onClick={() => setEmbedPortal('teacher')}
                    className={`min-h-[36px] px-3 rounded-md text-xs font-bold cursor-pointer ${
                      embedPortal === 'teacher' ? 'bg-[#FFB460] text-[#122F46]' : 'text-white hover:bg-white/10'
                    }`}
                  >
                    {isNe ? 'शिक्षक कार्यक्षेत्र (/embed/teacher)' : 'Teacher (/embed/teacher)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEmbedPortal('school')}
                    className={`min-h-[36px] px-3 rounded-md text-xs font-bold cursor-pointer ${
                      embedPortal === 'school' ? 'bg-[#FFB460] text-[#122F46]' : 'text-white hover:bg-white/10'
                    }`}
                  >
                    {isNe ? 'विद्यालय प्रशासक (/embed/school)' : 'School Admin (/embed/school)'}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setIframeKey((k) => k + 1)}
                  aria-label={isNe ? 'एम्बेड रिफ्रेस गर्नुहोस्' : 'Reload embedded frame'}
                  className="inline-flex items-center gap-1 min-h-[36px] px-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">{isNe ? 'रिफ्रेस' : 'Reload'}</span>
                </button>
              </div>
            )}
          </div>

          {/* ERP Body: Sidebar + Main Panel */}
          <div className="grid grid-cols-1 md:grid-cols-12">
            {/* Mock Partner Sidebar */}
            <aside
              aria-label={isNe ? 'साझेदार ERP मेनु' : 'Partner ERP navigation'}
              className="md:col-span-3 lg:col-span-2 border-b md:border-b-0 md:border-r border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F2130] p-3"
            >
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 px-2 mb-2">
                {isNe ? 'विद्यालय ERP मेनु' : 'School ERP Menu'}
              </div>
              <div className="flex md:flex-col gap-1.5 overflow-x-auto pb-1 md:pb-0">
                {sidebarItems.map((item) => {
                  const Icon = item.icon;
                  const active = erpSection === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setErpSection(item.id)}
                      className={`shrink-0 md:shrink flex items-center justify-between gap-2 min-h-[44px] px-3 py-2 rounded-xl text-left text-xs sm:text-sm font-bold border transition-colors cursor-pointer ${
                        active
                          ? item.isSikau
                            ? 'bg-[#006E64] text-white border-[#006E64]'
                            : 'bg-[#122F46] text-white border-[#122F46]'
                          : 'bg-white dark:bg-[#122333] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-[#006E64]'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span className="truncate">{isNe ? item.labelNe : item.labelEn}</span>
                      </span>
                      <span
                        className={`hidden lg:inline-block text-[10px] px-1.5 py-0.5 rounded font-bold ${
                          active
                            ? 'bg-white/20 text-white'
                            : item.isSikau
                              ? 'bg-teal-100 dark:bg-teal-900/50 text-[#006E64] dark:text-[#2AB3A6]'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {isNe ? item.badgeNe : item.badgeEn}
                      </span>
                    </button>
                  );
                })}
              </div>

              {lastEventNote && (
                <div className="mt-4 hidden md:block rounded-lg bg-white dark:bg-[#122333] border border-slate-200 dark:border-slate-700 p-2.5 text-[11px] text-slate-600 dark:text-slate-300">
                  <div className="font-bold text-[#006E64] dark:text-[#2AB3A6] mb-0.5">postMessage</div>
                  <div className="font-mono break-all">{lastEventNote}</div>
                </div>
              )}
            </aside>

            {/* ERP Main Area */}
            <div className="md:col-span-9 lg:col-span-10 bg-slate-100/60 dark:bg-[#0B1620]">
              {erpSection === 'sikau' ? (
                <div className="p-2 sm:p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 px-2 py-1.5 rounded-lg bg-white dark:bg-[#122333] border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300">
                    <span className="flex items-center gap-1.5">
                      <Info className="w-3.5 h-3.5 text-[#006E64] dark:text-[#2AB3A6]" aria-hidden="true" />
                      <span>
                        {isNe ? 'एम्बेड स्रोत:' : 'Embedded iframe src:'}{' '}
                        <code className="font-mono font-bold text-[#122F46] dark:text-white">{embedSrc}</code>{' '}
                        ({isNe ? 'URL मा कुनै टोकन छैन' : 'no tokens in URL'})
                      </span>
                    </span>
                    <Link
                      href="/login"
                      className="font-bold text-[#006E64] dark:text-[#2AB3A6] hover:underline"
                    >
                      {isNe ? 'साइन इन / खाता बदल्नुहोस्' : 'Sign in / switch demo user'}
                    </Link>
                  </div>

                  <iframe
                    key={`${embedSrc}-${iframeKey}`}
                    ref={iframeRef}
                    src={embedSrc}
                    title={
                      embedPortal === 'school'
                        ? 'Sikau Nepal Embedded School Admin Workspace'
                        : 'Sikau Nepal Embedded Teacher Workspace'
                    }
                    allow="camera"
                    style={{ height: `${iframeHeight}px` }}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1620]"
                  />
                </div>
              ) : (
                <div className="p-6 sm:p-8 space-y-4">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                    {isNe ? 'साझेदार ERP नमुना पृष्ठ (सिकाऔँ नेपाल बाहिर)' : 'Partner ERP Placeholder Module (Non-Sikau)'}
                  </div>
                  <h2 className="text-xl font-extrabold text-[#122F46] dark:text-white">
                    {erpSection === 'attendance' && (isNe ? 'विद्यालय हाजिरी (साझेदार ERP)' : 'School Attendance Register (Partner ERP)')}
                    {erpSection === 'fees' && (isNe ? 'शुल्क र बिलिङ (साझेदार ERP)' : 'Fees & Billing Ledger (Partner ERP)')}
                    {erpSection === 'timetable' && (isNe ? 'कक्षा समय तालिका (साझेदार ERP)' : 'Weekly Timetable (Partner ERP)')}
                  </h2>
                  <p className="text-sm text-slate-600 dark:text-slate-300 max-w-2xl">
                    {isNe
                      ? 'यो खण्डले विद्यालयको आफ्नै विद्यमान सफ्टवेयरको प्रतिनिधित्व गर्छ। बायाँ मेनुमा रहेको "सिकाऔँ नेपाल" ट्याब थिचेर पूरा अन्तरक्रियात्मक ClassPulse, Sikau Sathi र Shiksha Passport कार्यक्षेत्र खोल्नुहोस्।'
                      : 'This screen represents an existing school ERP module outside Sikau Nepal. Click the "Sikau Nepal" tab in the left sidebar to launch the live embedded workspace.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => setErpSection('sikau')}
                    className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl bg-[#006E64] hover:bg-[#005850] text-white text-sm font-bold cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4" aria-hidden="true" />
                    <span>{isNe ? 'सिकाऔँ नेपाल कार्यक्षेत्रमा फर्कनुहोस्' : 'Return to Sikau Nepal tab'}</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
